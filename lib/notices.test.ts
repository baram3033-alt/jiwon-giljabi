// 공고 추리기 규칙 점검 (PLAN 2번 작업)
import { describe, expect, it } from "vitest";
import type { Notice } from "./bizinfo";
import { REGIONS } from "./conditions";
import { OPEN_PERIOD_LABEL, keywords, parseDeadline, selectCandidates } from "./notices";

// 시험용 공고를 간단히 만드는 도우미
function notice(overrides: Partial<Notice>): Notice {
  return {
    id: overrides.id ?? "PBLN_TEST",
    title: "시험 공고",
    url: "https://www.bizinfo.go.kr/",
    agency: "",
    executor: "",
    field: "창업",
    target: "중소기업",
    period: "2026-12-01 ~ 2026-12-31",
    summary: "",
    howToApply: "",
    contact: "",
    hashtags: ["강원"],
    ...overrides,
  };
}

const TODAY = "2026-12-15";

describe("마감일 읽기", () => {
  it("날짜 두 개가 있으면 끝 날짜를 마감일로 본다", () => {
    expect(parseDeadline("2026-12-12 ~ 2026-12-21")).toEqual({
      kind: "date",
      start: "2026-12-12",
      end: "2026-12-21",
    });
  });

  it("'예산 소진시까지'처럼 날짜가 아니면 상시 모집으로 본다", () => {
    expect(parseDeadline("예산 소진시까지")).toEqual({ kind: "open" });
    expect(parseDeadline("")).toEqual({ kind: "open" });
  });
});

describe("후보 공고 추리기", () => {
  it("마감일이 오늘보다 이전인 공고는 뺀다 (오늘 마감은 남긴다)", () => {
    const result = selectCandidates(
      [
        notice({ id: "지난것", period: "2026-12-01 ~ 2026-12-14" }),
        notice({ id: "오늘마감", period: "2026-12-01 ~ 2026-12-15" }),
      ],
      { region: "강원", question: "", today: TODAY },
    );
    expect(result.map((c) => c.id)).toEqual(["오늘마감"]);
  });

  it("상시 모집 공고는 남기고 마감일 칸에 안내 글을 단다", () => {
    const [candidate] = selectCandidates([notice({ period: "상시 접수" })], {
      region: "강원",
      question: "",
      today: TODAY,
    });
    expect(candidate.deadlineLabel).toBe(OPEN_PERIOD_LABEL);
  });

  it("고른 지역 공고와 전국 공고만 남긴다", () => {
    const result = selectCandidates(
      [
        notice({ id: "강원", hashtags: ["강원"] }),
        notice({ id: "부산", hashtags: ["부산"] }),
        notice({ id: "전국", hashtags: [...REGIONS] }),
      ],
      { region: "강원", question: "", today: TODAY },
    );
    expect(result.map((c) => c.id).sort()).toEqual(["강원", "전국"]);
    expect(result.find((c) => c.id === "전국")?.nationwide).toBe(true);
  });

  it("지역 해시태그가 모두 붙어 있어도 공고명에 다른 지역이 있으면 그 지역 공고로 본다", () => {
    const result = selectCandidates(
      [
        notice({ id: "울산", title: "2026년 울산 남구 청년창업점포 지원사업", hashtags: [...REGIONS] }),
        notice({ id: "강원", title: "[강원] 삼척시 창업 지원사업", hashtags: [...REGIONS] }),
      ],
      { region: "강원", question: "", today: TODAY },
    );
    expect(result.map((c) => c.id)).toEqual(["강원"]);
    expect(result[0].nationwide).toBe(false);
  });

  it("예전 지역 이름(광주)도 전남광주로 본다", () => {
    const result = selectCandidates([notice({ hashtags: ["광주"] })], {
      region: "전남광주",
      question: "",
      today: TODAY,
    });
    expect(result).toHaveLength(1);
  });

  it("질문과 관련 있는 공고를 앞에 두고, 최대 개수까지만 남긴다", () => {
    const notices = Array.from({ length: 25 }, (_, i) =>
      notice({ id: `일반${i}`, title: "수출 바우처" }),
    );
    notices.push(notice({ id: "청년창업", title: "청년 창업 지원" }));
    const result = selectCandidates(notices, {
      region: "강원",
      question: "청년 창업 지원 알려줘",
      today: TODAY,
    });
    expect(result).toHaveLength(20);
    expect(result[0].id).toBe("청년창업");
  });
});

describe("질문 낱말 뽑기", () => {
  it("조사와 흔한 말을 빼고 의미 있는 낱말만 남긴다", () => {
    expect(keywords("청년 창업을 위한 지원사업 알려줘")).toEqual(["청년", "창업", "위한"]);
  });
});
