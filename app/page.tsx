import Advisor from "./advisor";

// 첫 화면: 위쪽은 회사 조건 고르기, 아래쪽은 질문·답변 (PRD 6번: 한 화면 구성)
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">지원사업 길잡이</h1>
        <p className="mt-1 text-sm text-gray-600">
          회사 조건을 고르고 질문하면, 기업마당 공고 중에서 맞는 지원사업을 골라 드립니다.
        </p>
      </header>
      <Advisor />
    </main>
  );
}
