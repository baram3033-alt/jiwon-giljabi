// OpenAI에 후보 공고를 보내 자격을 판정하고 설명하게 하는 서버 전용 코드 (PLAN 4번 작업)
// 주의: OPENAI_API_KEY를 읽으므로 서버 쪽 코드에서만 불러 써야 한다.

import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import type { Conditions } from "./conditions";
import type { Candidate } from "./notices";
import type { AiPick } from "./recommend";

// 사용할 OpenAI 모델: 빠르고 비용이 적은 소형 모델
export const OPENAI_MODEL = "gpt-5.4-mini";

// AI에 보낼 공고 한 건의 사업개요 최대 길이 (너무 길면 비용이 커진다)
const MAX_SUMMARY_LENGTH = 700;

// AI가 고를 수 있는 최대 공고 수 (앱이 이 중 미충족을 빼고 3개를 고른다)
const MAX_PICKS = 6;

export class AiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiError";
  }
}

const verdictSchema = z.object({
  result: z.enum(["충족", "미충족", "확인 필요"]),
  reason: z.string().describe("미충족·확인 필요일 때 이유 1문장, 충족이면 빈 글자"),
});

// AI 답의 모양: 이 모양이 아니면 받지 않는다
const answerSchema = z.object({
  summary: z.string().describe("질문에 대한 한두 줄 요약"),
  picks: z
    .array(
      z.object({
        id: z.string().describe("후보 공고의 id를 그대로"),
        title: z.string().describe("그 id 공고의 공고명을 그대로"),
        amount: z.string().describe("사업개요에 적힌 지원 금액, 없으면 빈 글자"),
        eligibility: z.string().describe("사업개요·지원대상에 적힌 신청 자격 1~2문장, 없으면 빈 글자"),
        region: verdictSchema.describe("전국공고가 true인 공고에서만 의미 있음"),
        companyType: verdictSchema,
        businessAge: verdictSchema,
      }),
    )
    .max(MAX_PICKS),
});

const INSTRUCTIONS = `너는 한국 정부지원사업 안내 도우미다. 사용자의 회사 조건과 질문을 보고, 함께 주는 "후보 공고" 안에서만 알맞은 공고를 골라 자격을 판정한다.

반드시 지킬 규칙:
1. 후보 공고에 있는 내용만 근거로 한다. 후보에 없는 공고를 만들거나, 공고에 없는 금액·자격·날짜를 추측해서 쓰지 않는다.
2. 질문과 관련 있는 공고를 최대 ${MAX_PICKS}개 고르고, id와 title은 후보의 id·공고명을 그대로 쓴다. 관련 있는 공고가 없으면 picks를 빈 배열로 둔다.
   - 각 pick의 amount·eligibility·판정은 반드시 그 id 공고 한 건의 내용에서만 가져온다. 다른 후보 공고의 내용과 섞지 않는다.
3. amount: 사업개요에 지원 금액(예: "최대 5천만원")이 적혀 있을 때만 쓴다. 없으면 빈 글자로 둔다.
4. eligibility: 사업개요와 지원대상에 적힌 신청 자격을 1~2문장으로 쉽게 쓴다. 적힌 것이 없으면 빈 글자로 둔다.
5. companyType(기업 형태)과 businessAge(업력)를 "충족", "미충족", "확인 필요" 중 하나로 판정한다.
   - 공고에 그 조건이 분명히 적혀 있고 사용자 조건과 맞으면 "충족", 분명히 어긋나면 "미충족".
   - 공고에 조건이 적혀 있지 않거나 주어진 정보만으로 판단할 수 없으면 반드시 "확인 필요"로 하고, 이유를 1문장으로 쓴다.
   - 예비창업자는 아직 사업자가 없는 사람이다. "예비창업자" 대상 공고는 예비창업자에게 충족이고, 기존 기업만 대상인 공고는 미충족이다.
   - region(지역): "전국공고"가 true인 공고만 판정한다. 공고명·사업개요에 특정 시·군·구(예: 서천군, 울산 남구) 거주·소재 조건이 있으면 사용자 지역과 비교해 판정하고, 그런 조건이 없으면 "충족"으로 한다. "전국공고"가 false인 공고는 "충족"으로 둔다.
6. summary: 질문에 대한 답을 한두 줄로 쓴다. 공고 이름을 지어내지 않는다. 신청 방법·문의처를 물으면 후보의 "신청방법"·"문의처"에 적힌 내용으로 답하고, 없으면 원문에서 확인하라고 쓴다.
7. 모든 글은 쉬운 한국어로 쓴다.`;

export type HistoryTurn = { role: "user" | "assistant"; text: string };

export async function judgeCandidates(input: {
  conditions: Conditions;
  question: string;
  history: HistoryTurn[];
  candidates: Candidate[];
}): Promise<{ summary: string; picks: AiPick[] }> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new AiError("OPENAI_API_KEY가 .env에 없음");

  const client = new OpenAI({ apiKey, timeout: 60_000 });

  const candidates = input.candidates.map((c) => ({
    id: c.id,
    공고명: c.title,
    소관기관: c.agency,
    지원대상: c.target,
    분야: c.field,
    마감일: c.deadlineLabel,
    전국공고: c.nationwide,
    사업개요: c.summary.slice(0, MAX_SUMMARY_LENGTH),
    신청방법: c.howToApply.slice(0, 200),
    문의처: c.contact.slice(0, 100),
  }));

  const previous = input.history.length
    ? `이전 대화 (이어지는 질문이면 참고):\n${input.history
        .map((turn) => `${turn.role === "user" ? "사용자" : "도우미"}: ${turn.text}`)
        .join("\n")}\n\n`
    : "";

  const userMessage =
    `회사 조건: 지역 ${input.conditions.region}, 관심 분야 ${input.conditions.fields.join("·")}, ` +
    `기업 형태 ${input.conditions.companyType}, 업력 ${input.conditions.businessAge}\n\n` +
    previous +
    `질문: ${input.question}\n\n` +
    `후보 공고 (JSON):\n${JSON.stringify(candidates)}`;

  try {
    const response = await client.responses.parse({
      model: OPENAI_MODEL,
      instructions: INSTRUCTIONS,
      input: userMessage,
      text: { format: zodTextFormat(answerSchema, "recommendation") },
    });
    const parsed = response.output_parsed;
    if (!parsed) throw new AiError("AI 답을 읽을 수 없음");
    return parsed;
  } catch (error) {
    if (error instanceof AiError) throw error;
    throw new AiError(`OpenAI 호출 실패: ${error instanceof Error ? error.message : String(error)}`);
  }
}
