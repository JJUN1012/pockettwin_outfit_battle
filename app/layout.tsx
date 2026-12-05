import type { Metadata, Viewport } from "next";
import { Jua } from "next/font/google";
import "./globals.css";

// 둥글고 귀여운 한글 제목 글꼴. 한글 subset은 미리 불러오기(preload)를 지원하지 않는다.
const jua = Jua({
  weight: "400",
  preload: false,
  display: "swap",
  variable: "--font-jua",
});

export const metadata: Metadata = {
  title: "포켓트윈 AI 코디 배틀",
  description: "주제에 맞는 코디를 골라 AI 심사위원 5명에게 평가받는 8인 3라운드 코디 배틀",
};

export const viewport: Viewport = {
  themeColor: "#e4d7ff",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${jua.variable} h-full antialiased`}>
      <body className="min-h-full">
        <div className="phone-frame">{children}</div>
      </body>
    </html>
  );
}
