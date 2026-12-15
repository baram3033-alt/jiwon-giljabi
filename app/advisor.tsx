"use client";

// 화면 전체: 위쪽 조건 고르기 + 가운데 대화(카드 답변) + 아래쪽 질문 입력 (PLAN 6·7번 작업)
// 대화 내용은 이 브라우저 화면에만 잠시 두고 서버에 저장하지 않는다. 새로고침하면 사라진다.

import { useEffect, useRef, useState } from "react";
import type { Conditions } from "@/lib/conditions";
import { AI_ERROR_MESSAGE, type AskResponse } from "@/lib/recommend";
import ConditionPanel, { EMPTY_CONDITIONS, missingConditions, type DraftConditions } from "./condition-panel";
import NoticeCard from "./notice-card";

type Message =
  | { role: "user"; text: string }
  | { role: "assistant"; response: AskResponse };

// 서버에 함께 보낼 직전 대화 수 (질문·답 3번 분량)
const HISTORY_LIMIT = 6;

// 이어서 묻기 위해 AI에 보낼 직전 대화를 글자로 만든다 (추천 순서와 공고 id를 함께)
function toHistory(messages: Message[]) {
  return messages.slice(-HISTORY_LIMIT).map((message) => {
    if (message.role === "user") return { role: "user" as const, text: message.text };
    const r = message.response;
    let text: string;
    if (r.status !== "ok") {
      text = r.message;
    } else {
      const parts: string[] = [];
      if (r.answer) parts.push(`[${r.answer.title} (id: ${r.answer.id})에 대한 답] ${r.answer.text}`);
      if (r.cards.length > 0) {
        parts.push(
          `추천한 공고: ${r.cards.map((card, i) => `${i + 1}번째 ${card.title} (id: ${card.id})`).join(" / ")}`,
        );
      }
      text = parts.join(" ");
    }
    return { role: "assistant" as const, text: text.slice(0, 2000) };
  });
}

// 직전 답에서 보여 준 공고 id (이어 묻기 때 서버가 후보에 다시 넣는다)
function previousIds(messages: Message[]): string[] {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message.role !== "assistant" || message.response.status !== "ok") continue;
    const { answer, cards } = message.response;
    const ids = [...(answer ? [answer.id] : []), ...cards.map((card) => card.id)];
    return [...new Set(ids)].slice(0, 4);
  }
  return [];
}

function AssistantReply({ response }: { response: AskResponse }) {
  if (response.status === "error") {
    return <p className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{response.message}</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      {response.notice && (
        <p className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800">{response.notice}</p>
      )}
      {response.status === "empty" ? (
        <p className="rounded-xl bg-white p-4 text-sm text-gray-700 shadow-sm">{response.message}</p>
      ) : (
        <>
          {response.answer && (
            <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-gray-500">「{response.answer.title}」에 대한 답</p>
              <p className="text-sm leading-relaxed text-gray-800">{response.answer.text}</p>
              <a
                href={response.answer.url}
                target="_blank"
                rel="noopener noreferrer"
                className="self-start text-sm font-semibold text-blue-700 hover:underline"
              >
                원문 보기 →
              </a>
            </div>
          )}
          {response.summary && (
            <p className="text-sm leading-relaxed text-gray-800">{response.summary}</p>
          )}
          {response.cards.map((card) => (
            <NoticeCard key={card.id} card={card} />
          ))}
          <p className="text-xs text-gray-500">※ {response.disclaimer}</p>
        </>
      )}
    </div>
  );
}

export default function Advisor() {
  const [conditions, setConditions] = useState<DraftConditions>(EMPTY_CONDITIONS);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const missing = missingConditions(conditions);
  const canSend = missing.length === 0 && question.trim().length > 0 && !loading;

  // 새 메시지가 생기면 아래로 스크롤
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSend) return;

    const text = question.trim();
    const history = toHistory(messages);
    const recentIds = previousIds(messages);
    setMessages((prev) => [...prev, { role: "user", text }]);
    setQuestion("");
    setLoading(true);

    let response: AskResponse;
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conditions: conditions as Conditions,
          question: text,
          history,
          previousIds: recentIds,
        }),
      });
      response = (await res.json()) as AskResponse;
    } catch {
      response = { status: "error", message: AI_ERROR_MESSAGE };
    }

    setMessages((prev) => [...prev, { role: "assistant", response }]);
    setLoading(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <ConditionPanel value={conditions} onChange={setConditions} />

      {(messages.length > 0 || loading) && (
        <section className="flex flex-col gap-4" aria-live="polite">
          {messages.map((message, index) =>
            message.role === "user" ? (
              <p
                key={index}
                className="self-end rounded-2xl bg-blue-600 px-4 py-2 text-sm text-white"
              >
                {message.text}
              </p>
            ) : (
              <AssistantReply key={index} response={message.response} />
            ),
          )}
          {loading && (
            <p className="animate-pulse text-sm text-gray-500">
              찾는 중… 기업마당 공고를 살펴보고 있습니다 (10초 정도 걸릴 수 있어요)
            </p>
          )}
          <div ref={bottomRef} />
        </section>
      )}

      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-2 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"
      >
        <label htmlFor="question" className="text-sm font-semibold text-gray-800">
          질문
        </label>
        <div className="flex gap-2">
          <input
            id="question"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={500}
            placeholder={
              messages.length > 0
                ? "이어서 질문해 보세요. 예: 첫 번째 공고는 어떻게 신청해?"
                : "예: 우리 회사가 받을 수 있는 R&D 지원사업 알려줘"
            }
            className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={!canSend}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-gray-300"
          >
            {loading ? "찾는 중…" : "보내기"}
          </button>
        </div>

        {missing.length > 0 && (
          <p className="text-sm text-amber-700" role="status">
            질문하려면 먼저 회사 조건을 모두 골라 주세요. 아직 고르지 않은 조건: {missing.join(", ")}
          </p>
        )}

        <p className="text-xs text-gray-500">
          이름, 연락처, 사업자등록번호 등은 입력하지 마세요.
        </p>
      </form>
    </div>
  );
}
