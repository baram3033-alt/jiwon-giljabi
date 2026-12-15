// 받아온 공고를 AI에 보내기 전에 추리는 규칙 (PLAN 2번 작업)
// - 마감이 지난 공고는 뺀다
// - 신청기간이 날짜가 아니면("예산 소진시까지" 등) "상시 모집 (공고문 확인)"으로 표시한다
// - 고른 지역 공고와 전국 대상 공고만 남긴다
// - 질문과 관련 있는 순서로 최대 20개만 남긴다

import { REGIONS, type Region } from "./conditions";
import type { Notice } from "./bizinfo";

export const MAX_CANDIDATES = 20;

// 기업마당은 전국 대상 공고에 지역 해시태그를 모두(16~17개) 붙인다. 이만큼 붙어 있으면 전국 공고로 본다.
const NATIONWIDE_TAG_COUNT = 10;

// 예전 이름의 지역 해시태그도 같은 지역으로 본다
const REGION_ALIASES: Record<string, Region> = {
  광주: "전남광주",
  전남: "전남광주",
};

const ALL_REGION_TAGS = new Set<string>([...REGIONS, ...Object.keys(REGION_ALIASES)]);

export const OPEN_PERIOD_LABEL = "상시 모집 (공고문 확인)";

export type Deadline =
  | { kind: "date"; start: string; end: string } // 날짜가 정해진 공고 (YYYY-MM-DD)
  | { kind: "open" }; // 상시 접수, 예산 소진시까지 등

// AI에 보낼 후보 공고 (공고 + 마감 정보 + 전국 여부)
export type Candidate = Notice & {
  deadline: Deadline;
  deadlineLabel: string; // 화면에 보여 줄 마감일 글자
  nationwide: boolean;
};

// 신청기간 글자를 읽어 마감 정보를 만든다
export function parseDeadline(period: string): Deadline {
  const match = period.match(/(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/);
  if (!match) return { kind: "open" };
  return { kind: "date", start: match[1], end: match[2] };
}

export function deadlineLabel(deadline: Deadline): string {
  return deadline.kind === "date" ? deadline.end : OPEN_PERIOD_LABEL;
}

// 공고에 붙은 지역 해시태그 (예전 이름은 지금 이름으로 바꿔서)
function regionTags(notice: Notice): Set<string> {
  const tags = new Set<string>();
  for (const tag of notice.hashtags) {
    if (ALL_REGION_TAGS.has(tag)) tags.add(REGION_ALIASES[tag] ?? tag);
  }
  return tags;
}

// 공고명에 적힌 지역 (예: "[강원] 삼척시 …", "울산 남구 청년창업점포 …")
// 기업마당이 지역 공고에도 지역 해시태그를 모두 붙이는 경우가 있어서, 공고명을 먼저 본다.
function titleRegions(notice: Notice): Set<Region> {
  const regions = new Set<Region>();
  for (const word of ALL_REGION_TAGS) {
    if (notice.title.includes(word)) regions.add(REGION_ALIASES[word] ?? (word as Region));
  }
  return regions;
}

export function isNationwide(notice: Notice): boolean {
  return titleRegions(notice).size === 0 && regionTags(notice).size >= NATIONWIDE_TAG_COUNT;
}

// 고른 지역 공고이거나 전국 공고이면 true
export function matchesRegion(notice: Notice, region: Region): boolean {
  const inTitle = titleRegions(notice);
  if (inTitle.size > 0) return inTitle.has(region);
  return isNationwide(notice) || regionTags(notice).has(region);
}

// 질문에서 의미 있는 낱말만 뽑는다 (조사·흔한 말은 뺀다)
const STOP_WORDS = new Set([
  "지원", "지원사업", "사업", "공고", "알려줘", "알려", "주세요", "줘", "찾아줘", "찾아",
  "우리", "회사", "받을", "있는", "수", "뭐", "어떤", "무엇", "있어", "있나요", "좀",
  "관련", "정부", "신청", "가능한", "할", "하는", "대한",
]);
const PARTICLE = /(으로|에서|에게|하고|이랑|까지|부터|은|는|이|가|을|를|의|에|로|와|과|도|만)$/;

export function keywords(question: string): string[] {
  const words = question
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .map((word) => (word.length >= 3 ? word.replace(PARTICLE, "") : word))
    .filter((word) => word.length >= 2 && !STOP_WORDS.has(word));
  return [...new Set(words)];
}

// 질문 낱말이 공고에 몇 번 나오는지로 관련도를 센다
function relevance(notice: Notice, words: string[]): number {
  const text = `${notice.title} ${notice.summary} ${notice.target} ${notice.hashtags.join(" ")}`;
  return words.reduce((score, word) => score + (text.includes(word) ? 1 : 0), 0);
}

// 오늘 날짜(한국 시간)를 YYYY-MM-DD로
export function todayInKorea(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(now);
}

// 공고 한 건을 후보 모양으로 바꾼다 (마감 정보·전국 여부를 붙인다)
export function toCandidate(notice: Notice): Candidate {
  const deadline = parseDeadline(notice.period);
  return {
    ...notice,
    deadline,
    deadlineLabel: deadlineLabel(deadline),
    nationwide: isNationwide(notice),
  };
}

// 마감일이 오늘보다 이전이 아니면 true (날짜끼리 글자로 비교해도 순서가 같다)
export function isOpen(candidate: Candidate, today: string): boolean {
  return candidate.deadline.kind === "open" || candidate.deadline.end >= today;
}

// 공고를 추려 AI에 보낼 후보를 만든다
export function selectCandidates(
  notices: Notice[],
  options: { region: Region; question: string; today: string; limit?: number },
): Candidate[] {
  const words = keywords(options.question);

  const candidates = notices
    .map((notice) => ({ ...toCandidate(notice), score: relevance(notice, words) }))
    .filter((c) => isOpen(c, options.today))
    .filter((c) => matchesRegion(c, options.region));

  // 관련도가 높은 순서, 같으면 지역 공고를 전국 공고보다 먼저, 그다음 마감이 가까운 순서
  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.nationwide !== b.nationwide) return a.nationwide ? 1 : -1;
    const aEnd = a.deadline.kind === "date" ? a.deadline.end : "9999-12-31";
    const bEnd = b.deadline.kind === "date" ? b.deadline.end : "9999-12-31";
    return aEnd.localeCompare(bEnd);
  });

  return candidates
    .slice(0, options.limit ?? MAX_CANDIDATES)
    .map((c) => {
      const { score, ...candidate } = c;
      void score;
      return candidate;
    });
}
