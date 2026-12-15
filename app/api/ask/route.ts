// 화면에서 보낸 회사 조건과 질문을 받아 추천 카드를 돌려주는 서버 창구 (PLAN 5번 작업)
// 순서: 조건 검사 → 개인정보 가리기 → 기업마당 공고 받기 → 후보 추리기 → AI 판정 → 카드 정리
// 회사 조건과 대화 내용은 서버에 저장하지 않는다.

import { z } from "zod";
import { AiError, judgeCandidates } from "@/lib/ai";
import { BizinfoError, fetchNotices } from "@/lib/bizinfo";
import { conditionsSchema } from "@/lib/conditions";
import { selectCandidates, todayInKorea } from "@/lib/notices";
import { maskPersonalInfo } from "@/lib/privacy";
import { resolveConditions } from "@/lib/question";
import {
  AI_ERROR_MESSAGE,
  BIZINFO_ERROR_MESSAGE,
  DISCLAIMER,
  EMPTY_MESSAGE,
  buildCards,
  type AskResponse,
} from "@/lib/recommend";

const requestSchema = z.object({
  conditions: conditionsSchema,
  question: z.string().trim().min(1).max(500),
  // 같은 화면에서 이어 묻기 위한 직전 대화 (최근 6개까지만)
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(2000) }))
    .max(6)
    .default([]),
});

function reply(body: AskResponse, status = 200) {
  return Response.json(body, { status });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return reply({ status: "error", message: "요청을 읽을 수 없습니다." }, 400);
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return reply(
      { status: "error", message: "회사 조건 4가지를 모두 고르고 질문을 입력해 주세요." },
      400,
    );
  }

  // 개인정보는 AI에 보내기 전에 가린다
  const question = maskPersonalInfo(parsed.data.question);
  const history = parsed.data.history.map((turn) => ({ ...turn, text: maskPersonalInfo(turn.text) }));

  // 질문에 다른 지역·분야가 나오면 질문을 따른다
  const { effective, notice } = resolveConditions(parsed.data.conditions, question);

  try {
    const notices = await fetchNotices(effective.fields);
    const candidates = selectCandidates(notices, {
      region: effective.region,
      question,
      today: todayInKorea(),
    });
    if (candidates.length === 0) {
      return reply({ status: "empty", notice, message: EMPTY_MESSAGE });
    }

    const answer = await judgeCandidates({ conditions: effective, question, history, candidates });
    const cards = buildCards(candidates, answer.picks);
    if (cards.length === 0) {
      return reply({ status: "empty", notice, message: EMPTY_MESSAGE });
    }

    return reply({ status: "ok", notice, summary: answer.summary, cards, disclaimer: DISCLAIMER });
  } catch (error) {
    // 서버 기록에는 자세한 이유를, 화면에는 안내 문구만 보낸다. 공고를 지어내지 않는다.
    if (error instanceof BizinfoError) {
      console.error(error.message);
      return reply({ status: "error", message: BIZINFO_ERROR_MESSAGE }, 502);
    }
    if (error instanceof AiError) {
      console.error(error.message);
      return reply({ status: "error", message: AI_ERROR_MESSAGE }, 502);
    }
    throw error;
  }
}
