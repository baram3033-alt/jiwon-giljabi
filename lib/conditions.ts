// 회사 조건 4가지(지역·관심 분야·기업 형태·업력)의 선택지와 모양
// 화면(브라우저)과 서버가 함께 쓰므로 비밀 값을 넣지 않는다.

import { z } from "zod";

// 기업마당 API의 지역 해시태그 16개
export const REGIONS = [
  "서울",
  "부산",
  "대구",
  "인천",
  "전남광주",
  "대전",
  "울산",
  "세종",
  "경기",
  "강원",
  "충북",
  "충남",
  "전북",
  "경북",
  "경남",
  "제주",
] as const;

// 기업마당 API의 분야 (PRD: "기타"는 선택지에 넣지 않는다)
export const FIELDS = ["금융", "기술", "인력", "수출", "내수", "창업", "경영"] as const;

export const COMPANY_TYPES = ["예비창업자", "창업기업", "중소기업", "소상공인"] as const;

export const BUSINESS_AGES = ["창업 전", "3년 이내", "3~7년", "7년 이상"] as const;

export const MAX_FIELDS = 3; // 관심 분야는 최대 3개

export type Region = (typeof REGIONS)[number];
export type Field = (typeof FIELDS)[number];
export type CompanyType = (typeof COMPANY_TYPES)[number];
export type BusinessAge = (typeof BUSINESS_AGES)[number];

// 서버가 받은 조건이 올바른지 검사하는 규칙
export const conditionsSchema = z.object({
  region: z.enum(REGIONS),
  fields: z.array(z.enum(FIELDS)).min(1).max(MAX_FIELDS),
  companyType: z.enum(COMPANY_TYPES),
  businessAge: z.enum(BUSINESS_AGES),
});

export type Conditions = z.infer<typeof conditionsSchema>;
