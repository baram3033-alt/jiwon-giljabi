// 질문에 들어온 개인정보를 AI에 보내기 전에 가린다 (PLAN 3번 작업, PRD 7번)
// 가리는 것: 주민등록번호, 사업자등록번호, 전화번호, 이메일

// 주민등록번호: 900101-1234567 또는 9001011234567 (앞 6자리 + 뒤 7자리, 뒤 첫 자리는 1~8)
const RESIDENT_NUMBER = /(?<!\d)\d{6}\s?-?\s?[1-8]\d{6}(?!\d)/g;

// 사업자등록번호: 123-45-67890 또는 1234567890 (숫자 10자리)
const BUSINESS_NUMBER = /(?<!\d)\d{3}-?\d{2}-?\d{5}(?!\d)/g;

// 전화번호: 010-1234-5678, 01012345678, 02-123-4567, 031 123 4567 등
const PHONE = /(?<!\d)(0\d{1,2})[-.\s]?(\d{3,4})[-.\s]?(\d{4})(?!\d)/g;

// 이메일: someone@example.com
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;

export function maskPersonalInfo(text: string): string {
  return text
    .replace(EMAIL, "****@****")
    .replace(RESIDENT_NUMBER, "******-*******")
    .replace(PHONE, (_match, area: string) => `${area}-****-****`)
    .replace(BUSINESS_NUMBER, "***-**-*****");
}
