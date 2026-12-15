// 추천 공고 한 장을 보여 주는 카드 (PLAN 7번 작업)
// 판정, 5가지 항목(공고명·지원 금액·신청 자격·마감일·원문 링크)을 늘 같은 자리에 보여 준다.

import type { Card, Verdict } from "@/lib/recommend";

const VERDICT_STYLE: Record<Verdict, string> = {
  충족: "bg-green-100 text-green-800",
  "확인 필요": "bg-amber-100 text-amber-800",
  미충족: "bg-red-100 text-red-800",
};

const VERDICT_ICON: Record<Verdict, string> = {
  충족: "✅",
  "확인 필요": "❓",
  미충족: "❌",
};

function Item(props: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] gap-2 text-sm">
      <dt className="text-gray-500">{props.label}</dt>
      <dd className="text-gray-800">{props.children}</dd>
    </div>
  );
}

export default function NoticeCard({ card }: { card: Card }) {
  const metCount = card.checks.filter((c) => c.result === "충족").length;
  const needCheck = card.checks.filter((c) => c.result !== "충족");

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="flex-1 font-semibold leading-snug text-gray-900">{card.title}</h3>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${VERDICT_STYLE[card.verdict]}`}>
          {card.verdict}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5 text-xs">
        {card.checks.map((check) => (
          <span key={check.condition} className={`rounded-md px-2 py-0.5 ${VERDICT_STYLE[check.result]}`}>
            {VERDICT_ICON[check.result]} {check.condition}
          </span>
        ))}
        <span className="px-1 py-0.5 text-gray-500">충족 {metCount}/4</span>
      </div>

      {needCheck.length > 0 && (
        <ul className="list-disc pl-5 text-xs text-amber-800">
          {needCheck.map((check) => (
            <li key={check.condition}>
              {check.condition}: {check.reason || "공고문 확인 필요"}
            </li>
          ))}
        </ul>
      )}

      <dl className="flex flex-col gap-1.5">
        <Item label="지원 금액">{card.amount}</Item>
        <Item label="신청 자격">{card.eligibility}</Item>
        <Item label="마감일">{card.deadline}</Item>
        <Item label="소관 기관">
          {card.agency || "-"}
          {card.nationwide && <span className="ml-1 text-gray-500">(전국 대상)</span>}
        </Item>
      </dl>

      <a
        href={card.url}
        target="_blank"
        rel="noopener noreferrer"
        className="self-start rounded-lg border border-blue-600 px-3 py-1.5 text-sm font-semibold text-blue-700 hover:bg-blue-50"
      >
        원문 보기 →
      </a>
    </article>
  );
}
