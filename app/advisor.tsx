"use client";

// 화면 전체의 상태를 묶는 부분: 위쪽 조건 고르기 + 아래쪽 질문 입력
// (PLAN 6번 작업. 질문을 보내 카드로 답을 받는 부분은 7번 작업에서 연결한다)

import { useState } from "react";
import ConditionPanel, { EMPTY_CONDITIONS, missingConditions, type DraftConditions } from "./condition-panel";

export default function Advisor() {
  const [conditions, setConditions] = useState<DraftConditions>(EMPTY_CONDITIONS);
  const [question, setQuestion] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const missing = missingConditions(conditions);
  const canSend = missing.length === 0 && question.trim().length > 0;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSend) return;
    // 7번 작업에서 서버 창구(/api/ask)로 보내도록 연결한다
    setNotice("질문 보내기는 다음 단계에서 연결됩니다.");
  }

  return (
    <div className="flex flex-col gap-6">
      <ConditionPanel value={conditions} onChange={setConditions} />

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
            placeholder="예: 우리 회사가 받을 수 있는 R&D 지원사업 알려줘"
            className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={!canSend}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-gray-300"
          >
            보내기
          </button>
        </div>

        {missing.length > 0 && (
          <p className="text-sm text-amber-700" role="status">
            질문하려면 먼저 회사 조건을 모두 골라 주세요. 아직 고르지 않은 조건: {missing.join(", ")}
          </p>
        )}
        {missing.length === 0 && question.trim().length === 0 && (
          <p className="text-sm text-gray-500">조건을 모두 골랐습니다. 질문을 입력해 주세요.</p>
        )}
        {notice && <p className="text-sm text-gray-500">{notice}</p>}

        <p className="text-xs text-gray-500">
          이름, 연락처, 사업자등록번호 등은 입력하지 마세요.
        </p>
      </form>
    </div>
  );
}
