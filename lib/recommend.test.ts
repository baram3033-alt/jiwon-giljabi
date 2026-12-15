// AI 판정을 카드로 정리하는 규칙 점검 (PLAN 4번 작업)
import { describe, expect, it } from "vitest";
import type { Candidate } from "./notices";
import { CHECK_IN_NOTICE, UNGROUNDED_ANSWER, buildAnswer, buildCards, type AiPick } from "./recommend";

function candidate(id: string, end: string): Candidate {
  return {
    id,
    title: `공고 ${id}`,
    url: `https://www.bizinfo.go.kr/${id}`,
    agency: "",
    executor: "",
    field: "창업",
    target: "중소기업",
    period: `2026-12-01 ~ ${end}`,
    summary: "",
    howToApply: "",
    contact: "",
    hashtags: ["강원"],
    deadline: { kind: "date", start: "2026-12-01", end },
    deadlineLabel: end,
    nationwide: false,
  };
}

type Judgment = AiPick["companyType"];
const met: Judgment = { result: "충족", reason: "" };
const unknown: Judgment = { result: "확인 필요", reason: "업력 조건이 적혀 있지 않음" };
const unmet: Judgment = { result: "미충족", reason: "기존 기업만 대상" };

function pick(id: string, companyType: Judgment = met, businessAge: Judgment = met): AiPick {
  return { id, title: `공고 ${id}`, amount: "", eligibility: "", region: met, companyType, businessAge };
}

describe("카드 만들기", () => {
  const candidates = [
    candidate("A", "2026-12-30"),
    candidate("B", "2026-12-20"),
    candidate("C", "2026-12-25"),
    candidate("D", "2026-12-18"),
  ];

  it("후보에 없는 공고(지어낸 공고)는 버린다", () => {
    const cards = buildCards(candidates, [pick("없는공고"), pick("A")]);
    expect(cards.map((c) => c.id)).toEqual(["A"]);
  });

  it("id와 공고명이 어긋나면(다른 공고와 섞인 답) 버린다", () => {
    const mixed = { ...pick("A"), title: "공고 B" };
    expect(buildCards(candidates, [mixed])).toEqual([]);
  });

  it("미충족 공고는 빼고, 충족이 많은 순서 → 마감이 가까운 순서로 최대 3개", () => {
    const cards = buildCards(candidates, [
      pick("A"), // 충족 4, 마감 12-30
      pick("B"), // 충족 4, 마감 12-20
      pick("C", met, unknown), // 충족 3
      pick("D", unmet), // 미충족 → 제외
    ]);
    expect(cards.map((c) => c.id)).toEqual(["B", "A", "C"]);
    expect(cards[2].verdict).toBe("확인 필요");
  });

  it("지원 금액·신청 자격이 비어 있으면 '공고문 확인 필요'로 적는다", () => {
    const [card] = buildCards(candidates, [pick("A")]);
    expect(card.amount).toBe(CHECK_IN_NOTICE);
    expect(card.eligibility).toBe(CHECK_IN_NOTICE);
    expect(card.deadline).toBe("2026-12-30");
    expect(card.url).toBe("https://www.bizinfo.go.kr/A");
  });
});

describe("숫자 대조 (검토 8번)", () => {
  const source = { ...candidate("A", "2026-12-30"), summary: "1인당 최대 1,000만원 지원, 만 18세 이상" };

  it("원문에 있는 숫자로 쓴 금액·자격은 그대로 보여 준다", () => {
    const [card] = buildCards([source], [{ ...pick("A"), amount: "최대 1000만원", eligibility: "만 18세 이상" }]);
    expect(card.amount).toBe("최대 1000만원");
    expect(card.eligibility).toBe("만 18세 이상");
  });

  it("원문에 없는 숫자가 들어간 금액은 '공고문 확인 필요'로 바꾼다", () => {
    const [card] = buildCards([source], [{ ...pick("A"), amount: "최대 5,000만원" }]);
    expect(card.amount).toBe(CHECK_IN_NOTICE);
  });

  it("이어 묻기 답에 원문에 없는 숫자가 있으면 원문 확인 안내로 바꾼다", () => {
    const answer = buildAnswer([source], { id: "A", title: "공고 A", text: "문의는 02-999-9999로 하세요." });
    expect(answer?.text).toBe(UNGROUNDED_ANSWER);
  });
});
