// 받아온 공고를 AI에 보내기 전에 추리는 규칙 (PLAN 2번 작업)
// - 마감이 지난 공고는 뺀다
// - 신청기간이 날짜가 아니면("예산 소진시까지" 등) "상시 모집 (공고문 확인)"으로 표시한다
// - 고른 지역 공고와 전국 대상 공고만 남긴다
// - 질문과 관련 있는 순서로 최대 20개만 남긴다

import { REGIONS, type CompanyType, type Region } from "./conditions";
import type { Notice } from "./bizinfo";
import { findRegions } from "./regions";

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

// 신청기간 속 날짜: 2026-12-31, 2026.12.31, 2026/12/31, 2026년 12월 31일 모양을 모두 읽는다
const DATE = /(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/g;

// 신청기간 글자를 읽어 마감 정보를 만든다 (검토 4번)
// 날짜가 하나라도 있으면 가장 이른 날짜를 시작, 가장 늦은 날짜를 마감으로 본다.
// (예: "~ 2026-12-31"처럼 날짜가 하나뿐이어도 마감일로 본다)
export function parseDeadline(period: string): Deadline {
  const dates: string[] = [];
  for (const [, y, m, d] of period.matchAll(DATE)) {
    const month = Number(m);
    const day = Number(d);
    if (month < 1 || month > 12 || day < 1 || day > 31) continue;
    dates.push(`${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
  }
  if (dates.length === 0) return { kind: "open" };
  dates.sort();
  return { kind: "date", start: dates[0], end: dates[dates.length - 1] };
}

// 사업개요 본문에서 마감일을 찾는다 (검토 후 성공 기준 5번 점검에서 발견)
// 신청기간 칸이 "예산 소진시까지"여도 본문에 "접수 마감일 변경 : 2026년 12월 31일"처럼 실제 마감이 적힌 공고가 있다.
// "마감·접수기간·신청기간·모집기간"이라는 말 바로 뒤(40자 안)에 적힌 날짜만 본다.
// (예: "바우처 사용 기한 2027년 2월 26일"처럼 마감이 아닌 날짜는 읽지 않는다)
const DEADLINE_HINT = /(?:접수|신청|모집)?\s*마감일?|(?:접수|신청|모집)\s*기간/g;

export function deadlineFromText(text: string): Deadline {
  const ends: string[] = [];
  const starts: string[] = [];
  for (const match of text.matchAll(DEADLINE_HINT)) {
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 40);
    const found = parseDeadline(after.split(/[☞※]/)[0]);
    if (found.kind === "date") {
      starts.push(found.start);
      ends.push(found.end);
    }
  }
  if (ends.length === 0) return { kind: "open" };
  // 변경 공고는 예전·바뀐 마감일이 함께 적힐 수 있어 가장 늦은 날짜를 마감으로 본다
  return { kind: "date", start: starts.sort()[0], end: ends.sort()[ends.length - 1] };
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
// 낱말 단위로 찾으므로 "디지털 대전환", "경기 침체"는 지역으로 보지 않는다 (검토 2번)
function titleRegions(notice: Notice): Set<Region> {
  return new Set(findRegions(notice.title));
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

// 기호가 들어간 말은 따로 챙긴다 (예: "R&D"는 기호를 지우면 사라진다, 검토 13번)
const SPECIAL_WORDS: { pattern: RegExp; words: string[] }[] = [
  { pattern: /R\s*&\s*D|알앤디/i, words: ["R&D", "연구개발"] },
];

export function keywords(question: string): string[] {
  const special = SPECIAL_WORDS.filter((s) => s.pattern.test(question)).flatMap((s) => s.words);
  const words = question
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .map((word) => (word.length >= 3 ? word.replace(PARTICLE, "") : word))
    .filter((word) => word.length >= 2 && !STOP_WORDS.has(word));
  return [...new Set([...special, ...words])];
}

// 질문 낱말이 공고에 몇 번 나오는지로 관련도를 센다
function noticeText(notice: Notice): string {
  return `${notice.title} ${notice.summary} ${notice.target} ${notice.hashtags.join(" ")}`.toLowerCase();
}

function relevance(notice: Notice, words: string[]): number {
  const text = noticeText(notice);
  return words.reduce((score, word) => score + (text.includes(word.toLowerCase()) ? 1 : 0), 0);
}

// 고른 기업 형태와 맞아 보이는 정도 (API 지원대상·해시태그·공고 글로 본다, 검토 7번)
// 공고를 빼지는 않고, 관련도가 같을 때 맞아 보이는 공고를 먼저 둔다.
export function companyTypeScore(notice: Notice, companyType: CompanyType): number {
  const text = noticeText(notice);
  switch (companyType) {
    case "예비창업자":
      return (text.includes("예비창업") ? 2 : 0) + (notice.target.includes("창업") ? 1 : 0);
    case "창업기업":
      return (text.includes("창업기업") ? 1 : 0) + (notice.target.includes("창업") ? 1 : 0);
    case "중소기업":
      return notice.target.includes("중소기업") ? 1 : 0;
    case "소상공인":
      return (text.includes("소상공인") ? 1 : 0) + (notice.target.includes("소상공인") ? 1 : 0);
  }
}

// 오늘 날짜(한국 시간)를 YYYY-MM-DD로
export function todayInKorea(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(now);
}

// 공고 한 건을 후보 모양으로 바꾼다 (마감 정보·전국 여부를 붙인다)
export function toCandidate(notice: Notice): Candidate {
  // 신청기간 칸에 날짜가 없으면 본문에 적힌 마감일을 쓴다
  const fromPeriod = parseDeadline(notice.period);
  const deadline = fromPeriod.kind === "date" ? fromPeriod : deadlineFromText(notice.summary);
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
  options: { region: Region; question: string; today: string; companyType?: CompanyType; limit?: number },
): Candidate[] {
  const words = keywords(options.question);

  const candidates = notices
    .map((notice) => ({
      ...toCandidate(notice),
      score: relevance(notice, words),
      typeScore: options.companyType ? companyTypeScore(notice, options.companyType) : 0,
    }))
    .filter((c) => isOpen(c, options.today))
    .filter((c) => matchesRegion(c, options.region));

  // 관련도가 높은 순서, 같으면 기업 형태가 맞아 보이는 공고, 지역 공고(전국보다 먼저), 마감이 가까운 순서
  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.typeScore !== a.typeScore) return b.typeScore - a.typeScore;
    if (a.nationwide !== b.nationwide) return a.nationwide ? 1 : -1;
    const aEnd = a.deadline.kind === "date" ? a.deadline.end : "9999-12-31";
    const bEnd = b.deadline.kind === "date" ? b.deadline.end : "9999-12-31";
    return aEnd.localeCompare(bEnd);
  });

  return candidates
    .slice(0, options.limit ?? MAX_CANDIDATES)
    .map((c) => {
      const { score, typeScore, ...candidate } = c;
      void score;
      void typeScore;
      return candidate;
    });
}
