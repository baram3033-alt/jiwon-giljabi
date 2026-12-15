// 개인정보 가리기 점검 (PLAN 3번 작업)
import { describe, expect, it } from "vitest";
import { maskPersonalInfo } from "./privacy";

describe("개인정보 가리기", () => {
  it("휴대전화 번호를 가린다 (하이픈이 있어도 없어도)", () => {
    expect(maskPersonalInfo("연락처는 010-1234-5678 입니다")).toBe("연락처는 010-****-**** 입니다");
    expect(maskPersonalInfo("01012345678로 연락")).toBe("010-****-****로 연락");
  });

  it("지역번호가 있는 전화번호를 가린다", () => {
    expect(maskPersonalInfo("02-123-4567")).toBe("02-****-****");
  });

  it("이메일을 가린다", () => {
    expect(maskPersonalInfo("메일은 ceo@example.co.kr 로")).toBe("메일은 ****@**** 로");
  });

  it("사업자등록번호를 가린다", () => {
    expect(maskPersonalInfo("사업자번호 123-45-67890")).toBe("사업자번호 ***-**-*****");
    expect(maskPersonalInfo("1234567890")).toBe("***-**-*****");
  });

  it("업력·직원 수 같은 평범한 숫자는 그대로 둔다", () => {
    const text = "업력 3년, 직원 10명, 매출 5000만원, 2027년 사업";
    expect(maskPersonalInfo(text)).toBe(text);
  });
});

describe("주민등록번호 (검토 14번)", () => {
  it("주민등록번호를 가린다", () => {
    expect(maskPersonalInfo("주민번호 900101-1234567 입니다")).toBe("주민번호 ******-******* 입니다");
    expect(maskPersonalInfo("9001012234567")).toBe("******-*******");
  });
});
