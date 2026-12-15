// 질문 창구의 예외 상황 점검 (PLAN 8번 작업)
// 실제 기업마당·OpenAI를 부르지 않고, 가짜 응답(테스트 데이터)으로 확인한다.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Notice } from "@/lib/bizinfo";
import { BIZINFO_ERROR_MESSAGE, EMPTY_MESSAGE } from "@/lib/recommend";

const fetchNotices = vi.fn();
const judgeCandidates = vi.fn();

vi.mock("@/lib/bizinfo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/bizinfo")>()),
  fetchNotices: (...args: unknown[]) => fetchNotices(...args),
}));
vi.mock("@/lib/ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai")>()),
  judgeCandidates: (...args: unknown[]) => judgeCandidates(...args),
}));

const { POST } = await import("./route");
const { BizinfoError } = await import("@/lib/bizinfo");
const { RATE_LIMITS, RATE_LIMIT_MESSAGE, resetRateLimit } = await import("@/lib/rate-limit");

function ask(question = "청년 창업 지원 알려줘", previousIds: string[] = []) {
  return POST(
    new Request("http://localhost/api/ask", {
      method: "POST",
      body: JSON.stringify({
        conditions: { region: "강원", fields: ["창업"], companyType: "예비창업자", businessAge: "창업 전" },
        question,
        previousIds,
      }),
    }),
  ).then((res) => res.json());
}

const gangwonNotice: Notice = {
  id: "PBLN_1",
  title: "[강원] 청년 창업 지원",
  url: "https://www.bizinfo.go.kr/",
  agency: "강원특별자치도",
  executor: "",
  field: "창업",
  target: "창업벤처",
  period: "상시 접수",
  summary: "기존 기업만 신청 가능",
  howToApply: "",
  contact: "",
  hashtags: ["강원"],
};

const unmet = { result: "미충족", reason: "기존 기업만 대상" };
const met = { result: "충족", reason: "" };

beforeEach(() => {
  resetRateLimit();
  fetchNotices.mockReset();
  judgeCandidates.mockReset();
});

describe("질문 창구 예외 상황", () => {
  it("맞는 공고가 0개이면 '찾지 못했습니다'만 답하고 AI를 부르지 않는다", async () => {
    fetchNotices.mockResolvedValue([]);
    const body = await ask();
    expect(body).toMatchObject({ status: "empty", message: EMPTY_MESSAGE });
    expect(judgeCandidates).not.toHaveBeenCalled();
  });

  it("AI가 고른 공고가 모두 미충족이면 '찾지 못했습니다'로 답한다", async () => {
    fetchNotices.mockResolvedValue([gangwonNotice]);
    judgeCandidates.mockResolvedValue({
      answer: null,
      picks: [{ id: "PBLN_1", title: "[강원] 청년 창업 지원", amount: "", eligibility: "", region: met, companyType: unmet, businessAge: met }],
    });
    const body = await ask();
    expect(body).toMatchObject({ status: "empty", message: EMPTY_MESSAGE });
  });

  it("AI가 후보에 없는 공고를 지어내면 카드로 보여 주지 않는다", async () => {
    fetchNotices.mockResolvedValue([gangwonNotice]);
    judgeCandidates.mockResolvedValue({
      answer: null,
      picks: [{ id: "PBLN_가짜", title: "가짜 공고", amount: "1억", eligibility: "", region: met, companyType: met, businessAge: met }],
    });
    const body = await ask();
    expect(body.status).toBe("empty");
  });

  it("기업마당 연결이 실패하면 안내 문구만 보낸다", async () => {
    fetchNotices.mockRejectedValue(new BizinfoError("연결 실패"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const body = await ask();
    expect(body).toEqual({ status: "error", message: BIZINFO_ERROR_MESSAGE });
  });

  it("질문의 전화번호는 AI에 보내기 전에 가린다", async () => {
    fetchNotices.mockResolvedValue([gangwonNotice]);
    judgeCandidates.mockResolvedValue({ answer: null, picks: [] });
    await ask("010-1234-5678로 연락 주세요. 청년 창업 지원 알려줘");
    expect(judgeCandidates.mock.calls[0][0].question).toContain("010-****-****");
  });
});

describe("요약과 이어 묻기 (검토 1·5번)", () => {
  const goodPick = {
    id: "PBLN_1",
    title: "[강원] 청년 창업 지원",
    amount: "",
    eligibility: "",
    region: met,
    companyType: met,
    businessAge: met,
  };

  it("요약 글은 AI가 아니라 앱이 카드 수로 만든다", async () => {
    fetchNotices.mockResolvedValue([gangwonNotice]);
    judgeCandidates.mockResolvedValue({ answer: null, picks: [goodPick] });
    const body = await ask();
    expect(body.status).toBe("ok");
    expect(body.summary).toBe("조건에 맞는 공고 1건을 골랐습니다.");
  });

  it("카드가 0장이어도 이어 묻기 답이 있으면 '찾지 못했습니다' 대신 답을 보여 준다", async () => {
    fetchNotices.mockResolvedValue([gangwonNotice]);
    judgeCandidates.mockResolvedValue({
      answer: { id: "PBLN_1", title: "[강원] 청년 창업 지원", text: "이메일로 신청합니다." },
      picks: [],
    });
    const body = await ask("첫 번째 공고는 어떻게 신청해?");
    expect(body).toMatchObject({
      status: "ok",
      summary: null,
      cards: [],
      answer: { id: "PBLN_1", title: "[강원] 청년 창업 지원", text: "이메일로 신청합니다." },
    });
  });

  it("이어 묻기 답이 후보에 없는 공고를 가리키면 버린다", async () => {
    fetchNotices.mockResolvedValue([gangwonNotice]);
    judgeCandidates.mockResolvedValue({
      answer: { id: "PBLN_1", title: "다른 공고", text: "지어낸 답" },
      picks: [],
    });
    const body = await ask("첫 번째 공고는 어떻게 신청해?");
    expect(body.status).toBe("empty");
  });

  it("직전에 보여 준 공고는 지역이 달라도 이어 묻기 후보에 다시 넣는다", async () => {
    const busan = { ...gangwonNotice, id: "PBLN_9", title: "[부산] 창업 지원", hashtags: ["부산"] };
    fetchNotices.mockResolvedValue([gangwonNotice, busan]);
    judgeCandidates.mockResolvedValue({ answer: null, picks: [] });
    await ask("첫 번째 공고는 어떻게 신청해?", ["PBLN_9"]);
    const ids = judgeCandidates.mock.calls[0][0].candidates.map((c: { id: string }) => c.id);
    expect(ids[0]).toBe("PBLN_9");
  });
});

describe("호출 제한 (검토 9번)", () => {
  it("1분에 정해진 횟수를 넘으면 AI를 부르지 않고 잠시 후 다시 하라고 답한다", async () => {
    fetchNotices.mockResolvedValue([]);
    for (let i = 0; i < RATE_LIMITS.perMinute; i++) await ask();
    const body = await ask();
    expect(body).toEqual({ status: "error", message: RATE_LIMIT_MESSAGE });
    expect(fetchNotices).toHaveBeenCalledTimes(RATE_LIMITS.perMinute);
  });

  it("다른 사이트 화면에서 보낸 요청은 막는다", async () => {
    const res = await POST(
      new Request("http://localhost/api/ask", {
        method: "POST",
        headers: { origin: "https://evil.example", host: "localhost" },
        body: "{}",
      }),
    );
    expect(res.status).toBe(403);
    expect(fetchNotices).not.toHaveBeenCalled();
  });
});
