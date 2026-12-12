import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "퀴즈 대회",
  description: "공정한 온라인 퀴즈 대회",
};

// 공고 2.6.9항: 학번 끝 4자리와 이름
const SUBMITTER = "1936 김지호";

// 공고 2.6.9항: 커밋 번호 앞 7자리. Vercel 이 넣어 주는 값이라 로컬에서는 비어 있다.
const BUILD_SHA = (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7) || "local";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <main>{children}</main>
        {/* 로그인하지 않은 첫 화면에도 보여야 한다 */}
        <footer>
          <span data-testid="build-sha">{BUILD_SHA}</span>
          <span data-testid="submitter">{SUBMITTER}</span>
        </footer>
      </body>
    </html>
  );
}
