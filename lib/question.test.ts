// 질문 속 지역·분야 찾기 점검 (검토 3번: 글자가 섞여 들어간 경우를 잘못 읽지 않기)
import { describe, expect, it } from "vitest";
import type { Conditions } from "./conditions";
import { fieldsIn, regionsIn, resolveConditions } from "./question";

const base: Conditions = { region: "강원", fields: ["금융"], companyType: "예비창업자", businessAge: "창업 전" };

describe("질문 속 지역 찾기", () => {
  it("지역 이름과 흔한 꼬리말은 지역으로 본다", () => {
    expect(regionsIn("부산 지원사업 알려줘")).toEqual(["부산"]);
    expect(regionsIn("서울시에서 받을 수 있는 사업")).toEqual(["서울"]);
    expect(regionsIn("광주 소재 기업 지원")).toEqual(["전남광주"]);
  });

  it("다른 낱말 속에 지역 글자가 섞여 있으면 지역으로 보지 않는다", () => {
    expect(regionsIn("디지털 대전환 지원 알려줘")).toEqual([]);
    expect(regionsIn("경기 침체로 힘든 소상공인 지원")).toEqual([]);
  });
});

describe("질문 속 분야 찾기", () => {
  it("기업 형태 이름 속의 '창업'은 분야로 보지 않는다", () => {
    expect(fieldsIn("예비창업자인데 받을 수 있는 거 알려줘")).toEqual([]);
    expect(fieldsIn("창업기업 대상 사업")).toEqual([]);
  });

  it("분야 이름과 흔한 꼬리말은 분야로 본다", () => {
    expect(fieldsIn("창업 지원 알려줘")).toEqual(["창업"]);
    expect(fieldsIn("수출분야 지원사업")).toEqual(["수출"]);
  });
});

describe("조건 정하기", () => {
  it("'예비창업자인데…' 질문은 입력한 관심 분야를 바꾸지 않는다", () => {
    const { effective, notice } = resolveConditions(base, "예비창업자인데 받을 수 있는 자금 알려줘");
    expect(effective.fields).toEqual(["금융"]);
    expect(notice).toBeNull();
  });

  it("질문에 다른 지역이 하나 나오면 그 지역으로 찾고 알린다", () => {
    const { effective, notice } = resolveConditions(base, "부산 지원사업 알려줘");
    expect(effective.region).toBe("부산");
    expect(notice).toBe("입력한 조건(강원)과 다르게 부산 기준으로 찾았습니다.");
  });
});

describe("지역이 여러 개인 질문 (검토 12번)", () => {
  it("입력 조건 지역으로 찾고, 그렇게 했다고 알린다", () => {
    const { effective, notice } = resolveConditions(base, "서울이나 부산 지원사업 알려줘");
    expect(effective.region).toBe("강원");
    expect(notice).toBe("질문에 지역이 여러 개(서울·부산) 있어 입력한 조건(강원) 기준으로 찾았습니다. 다른 지역은 하나씩 물어봐 주세요.");
  });
});
