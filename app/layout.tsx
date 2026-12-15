import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "지원사업 길잡이",
  description: "회사 조건에 맞는 기업마당 정부지원사업 공고를 AI가 찾아 자격을 판정해 드립니다.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
