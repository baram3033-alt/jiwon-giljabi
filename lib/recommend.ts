// AI 판정 결과를 화면에 보여 줄 카드로 정리하는 규칙 (PLAN 4번 작업, PRD must 1·2)
// - AI가 고른 공고가 실제 후보에 없으면 버린다 (공고를 지어내지 못하게)
// - 판정은 충족 / 미충족 / 확인 필요 3단계, 미충족 공고는 뺀다
// - "충족"이 많은 순서, 같으면 마감이 가까운 순서로 최대 3개
// - 지원 금액·신청 자격이 비어 있으면 "공고문 확인 필요"
// 화면과 서버가 함께 쓰므로 비밀 값을 넣지 않는다.

import type { Candidate } from "./notices";

export const MAX_RECOMMENDATIONS = 3;
export const CHECK_IN_NOTICE = "공고문 확인 필요";
export const DISCLAIMER = "최종 신청 자격은 공고문과 담당 기관에서 확인하세요.";

export type Verdict = "충족" | "미충족" | "확인 필요";

export type Check = {
  condition: "지역" | "관심 분야" | "기업 형태" | "업력";
  result: Verdict;
  reason: string; // "확인 필요"·"미충족"일 때 이유 1문장
};

// AI가 공고 하나에 대해 돌려주는 판정
export type AiPick = {
  id: string;
  title: string; // AI가 적은 공고명. 후보의 공고명과 다르면 다른 공고와 섞인 것으로 보고 버린다

  amount: string;
  eligibility: string;
  region: { result: Verdict; reason: string }; // 전국 공고일 때만 쓴다
  companyType: { result: Verdict; reason: string };
  businessAge: { result: Verdict; reason: string };
};

// 화면에 보여 줄 카드 한 장
export type Card = {
  id: string;
  title: string;
  url: string;
  agency: string;
  nationwide: boolean;
  deadline: string;
  amount: string;
  eligibility: string;
  verdict: Verdict;
  checks: Check[];
};

// AI가 이어 묻기(특정 공고에 대한 질문)에 쓴 답: 공고 한 건에 대해서만
export type AiAnswer = { id: string; title: string; text: string };

// 화면에 보여 줄 이어 묻기 답
export type Answer = { id: string; title: string; url: string; text: string };

// 서버가 화면에 돌려주는 답
// - summary: 카드가 있을 때 앱이 만드는 한 줄 (AI가 쓰지 않으므로 카드에 없는 공고를 말하지 않는다)
// - answer: 이어 묻기 답 (후보 공고 한 건과 맞을 때만)
export type AskResponse =
  | {
      status: "ok";
      notice: string | null;
      summary: string | null;
      answer: Answer | null;
      cards: Card[];
      disclaimer: string;
    }
  | { status: "empty"; notice: string | null; message: string }
  | { status: "error"; message: string };

export const EMPTY_MESSAGE = "현재 조건에 맞는 공고를 찾지 못했습니다.";
export const BIZINFO_ERROR_MESSAGE = "공고 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";
export const AI_ERROR_MESSAGE = "답변을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.";

function overallVerdict(checks: Check[]): Verdict {
  if (checks.some((c) => c.result === "미충족")) return "미충족";
  if (checks.some((c) => c.result === "확인 필요")) return "확인 필요";
  return "충족";
}

// 띄어쓰기·기호 차이는 무시하고 공고명이 같은지 본다
function sameTitle(a: string, b: string): boolean {
  const normalize = (s: string) => s.replace(/[\s\p{P}\p{S}]/gu, "");
  const x = normalize(a);
  const y = normalize(b);
  return x.length > 0 && (x === y || x.includes(y) || y.includes(x)) && Math.min(x.length, y.length) >= x.length * 0.6;
}

function orNotice(value: string): string {
  const trimmed = value.trim();
  return trimmed === "" ? CHECK_IN_NOTICE : trimmed;
}

// 이어 묻기 답의 숫자가 공고에 없을 때 대신 보여 줄 글
export const UNGROUNDED_ANSWER = "이 내용은 공고 원문에서 직접 확인해 주세요.";

// 글 속 숫자를 모은다 (1,000 → 1000, 01 → 1)
function numbersIn(text: string): string[] {
  return (text.replace(/(\d),(?=\d{3})/g, "$1").match(/\d+/g) ?? []).map((n) => String(Number(n)));
}

// AI가 쓴 글의 숫자(금액·나이·날짜·전화번호 등)가 모두 그 공고 원문에 있으면 true (검토 8번)
// 원문에 없는 숫자가 하나라도 있으면 지어냈거나 다른 공고와 섞인 것으로 본다.
export function isGrounded(value: string, candidate: Candidate): boolean {
  const source = new Set(
    numbersIn(
      [
        candidate.title,
        candidate.summary,
        candidate.target,
        candidate.period,
        candidate.howToApply,
        candidate.contact,
        candidate.hashtags.join(" "),
      ].join(" "),
    ),
  );
  return numbersIn(value).every((n) => source.has(n));
}

// 원문에 없는 숫자가 있으면 "공고문 확인 필요"로 바꾼다
function grounded(value: string, candidate: Candidate): string {
  const text = orNotice(value);
  return text === CHECK_IN_NOTICE || isGrounded(text, candidate) ? text : CHECK_IN_NOTICE;
}

// 카드 위에 보여 줄 한 줄 요약을 앱이 만든다
export function buildSummary(cards: Card[]): string {
  const base = `조건에 맞는 공고 ${cards.length}건을 골랐습니다.`;
  return cards.some((card) => card.verdict === "확인 필요")
    ? `${base} ❓ 표시는 공고문에서 직접 확인해야 하는 조건입니다.`
    : base;
}

// AI의 이어 묻기 답이 실제 후보 공고 한 건과 맞을 때만 쓴다
export function buildAnswer(candidates: Candidate[], answer: AiAnswer | null): Answer | null {
  if (!answer || answer.text.trim() === "") return null;
  const candidate = candidates.find((c) => c.id === answer.id);
  if (!candidate || !sameTitle(candidate.title, answer.title)) return null;
  const text = answer.text.trim();
  return {
    id: candidate.id,
    title: candidate.title,
    url: candidate.url,
    text: isGrounded(text, candidate) ? text : UNGROUNDED_ANSWER,
  };
}

export function buildCards(candidates: Candidate[], picks: AiPick[]): Card[] {
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const cards: Card[] = [];

  for (const pick of picks) {
    const candidate = byId.get(pick.id);
    if (!candidate || seen.has(pick.id)) continue; // 후보에 없는 공고(지어낸 공고)나 중복은 버린다
    if (!sameTitle(candidate.title, pick.title)) continue; // id와 공고명이 어긋나면 다른 공고와 섞인 답이므로 버린다
    seen.add(pick.id);

    // 분야와 (지역 해시태그·공고명으로 고른) 지역 공고는 앱이 이미 맞는 것만 골랐으므로 충족.
    // 전국 공고는 특정 시·군 조건이 숨어 있을 수 있어 AI의 지역 판정을 쓴다.
    const regionCheck: Check = candidate.nationwide
      ? {
          condition: "지역",
          result: pick.region.result,
          reason: pick.region.reason || "전국 대상 공고",
        }
      : { condition: "지역", result: "충족", reason: "" };

    const checks: Check[] = [
      regionCheck,
      { condition: "관심 분야", result: "충족", reason: "" },
      { condition: "기업 형태", ...pick.companyType },
      { condition: "업력", ...pick.businessAge },
    ];

    cards.push({
      id: candidate.id,
      title: candidate.title,
      url: candidate.url,
      agency: candidate.agency,
      nationwide: candidate.nationwide,
      deadline: candidate.deadlineLabel,
      amount: grounded(pick.amount, candidate),
      eligibility: grounded(pick.eligibility, candidate),
      verdict: overallVerdict(checks),
      checks,
    });
  }

  const deadlineOf = (card: Card) => byId.get(card.id)!.deadline;
  const endOf = (card: Card) => {
    const d = deadlineOf(card);
    return d.kind === "date" ? d.end : "9999-12-31";
  };
  const metCount = (card: Card) => card.checks.filter((c) => c.result === "충족").length;

  return cards
    .filter((card) => card.verdict !== "미충족")
    .sort((a, b) => metCount(b) - metCount(a) || endOf(a).localeCompare(endOf(b)))
    .slice(0, MAX_RECOMMENDATIONS);
}
