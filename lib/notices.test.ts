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

describe("검토 후 보완 (2·4·7·13번)", () => {
  const ALL_TAGS = [...REGIONS];

  it("날짜가 하나뿐이거나 점·'년월일' 모양이어도 마감일로 읽는다", () => {
    expect(parseDeadline("~ 2026-12-31")).toEqual({ kind: "date", start: "2026-12-31", end: "2026-12-31" });
    expect(parseDeadline("2026.12.01 ~ 2026.12.10")).toEqual({ kind: "date", start: "2026-12-01", end: "2026-12-10" });
    expect(parseDeadline("2026년 12월 1일 ~ 2026년 12월 9일")).toEqual({ kind: "date", start: "2026-12-01", end: "2026-12-09" });
  });

  it("마감일이 하나만 적힌 공고도 지났으면 뺀다", () => {
    const old = notice({ id: "OLD", period: "~ 2026.12.01" });
    expect(selectCandidates([old], { region: "강원", question: "", today: TODAY })).toEqual([]);
  });

  it("'디지털 대전환'·'경기 침체'가 들어간 전국 공고를 대전·경기 공고로 보지 않는다", () => {
    const dx = notice({ id: "DX", title: "디지털 대전환 지원사업", hashtags: ALL_TAGS });
    const eco = notice({ id: "ECO", title: "경기 침체 극복 긴급 자금", hashtags: ALL_TAGS });
    const result = selectCandidates([dx, eco], { region: "강원", question: "", today: TODAY });
    expect(result.map((c) => [c.id, c.nationwide])).toEqual([["DX", true], ["ECO", true]]);
  });

  it("공고명에 붙여 쓴 지역(경남창조경제혁신센터)은 그 지역 공고로 본다", () => {
    const gn = notice({ id: "GN", title: "경남창조경제혁신센터 입주기업 모집", hashtags: ALL_TAGS });
    expect(selectCandidates([gn], { region: "강원", question: "", today: TODAY })).toEqual([]);
    expect(selectCandidates([gn], { region: "경남", question: "", today: TODAY })).toHaveLength(1);
  });

  it("'R&D' 질문은 낱말로 남기고 '연구개발'도 함께 찾는다", () => {
    expect(keywords("R&D 지원사업 알려줘")).toEqual(["R&D", "연구개발"]);
    const rnd = notice({ id: "RND", title: "중소기업 연구개발 과제 모집", period: "2026-12-01 ~ 2026-12-31" });
    const other = notice({ id: "ETC", title: "판로 지원", period: "2026-12-01 ~ 2026-12-20" });
    const result = selectCandidates([other, rnd], { region: "강원", question: "R&D 지원사업 알려줘", today: TODAY });
    expect(result[0].id).toBe("RND");
  });

  it("관련도가 같으면 고른 기업 형태에 맞아 보이는 공고를 먼저 둔다", () => {
    const existing = notice({ id: "OLD_CO", target: "중소기업", period: "2026-12-01 ~ 2026-12-20" });
    const preStartup = notice({ id: "PRE", target: "창업벤처", summary: "예비창업자 대상", period: "2026-12-01 ~ 2026-12-30" });
    const result = selectCandidates([existing, preStartup], {
      region: "강원",
      question: "",
      today: TODAY,
      companyType: "예비창업자",
    });
    expect(result[0].id).toBe("PRE");
  });
});

describe("본문 속 마감일 (성공 기준 5번 점검)", () => {
  const voucher =
    "☞ 소상공인 1개사당 25만원 한도로 바우처 사용 지원 <주요 변경사항> ㅇ 접수 마감일 변경 : 2026년 12월 31일(목) 18시까지 ㅇ 바우처 사용 기한 변경 : 2027년 2월 26일(금)까지";

  it("신청기간이 '예산 소진시까지'여도 본문의 접수 마감일을 마감일로 쓴다", () => {
    const n = notice({ id: "VOUCHER", period: "예산 소진시까지", summary: voucher });
    const [c] = selectCandidates([n], { region: "강원", question: "", today: TODAY });
    expect(c.deadline).toEqual({ kind: "date", start: "2026-12-31", end: "2026-12-31" });
    expect(c.deadlineLabel).toBe("2026-12-31");
  });

  it("마감과 상관없는 날짜(사용 기한, 행사 날짜)는 마감일로 보지 않는다", () => {
    const n = notice({ period: "예산 소진시까지", summary: "바우처 사용 기한 2027년 2월 26일까지, 박람회는 2027년 05월 12일 개최" });
    const [c] = selectCandidates([n], { region: "강원", question: "", today: TODAY });
    expect(c.deadlineLabel).toBe(OPEN_PERIOD_LABEL);
  });

  it("본문의 마감일이 지났으면 뺀다", () => {
    const n = notice({ period: "상시 접수", summary: "신청기간: 2026.11.01 ~ 2026.11.30" });
    expect(selectCandidates([n], { region: "강원", question: "", today: TODAY })).toEqual([]);
  });
});
