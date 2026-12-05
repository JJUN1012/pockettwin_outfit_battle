import type { Metadata, Viewport } from "next";
import { Fraunces, Gowun_Batang, Gowun_Dodum } from "next/font/google";
import "./globals.css";

// 본문: 둥글고 부드러운 고운돋움. 제목: 단정한 명조 고운바탕. 숫자·영문 표기: 끝이 둥근 세리프 Fraunces.
// 한글 글꼴은 subset 지정이 없어 미리 불러오기(preload)를 끈다.
const dodum = Gowun_Dodum({
  weight: "400",
  preload: false,
  display: "swap",
  variable: "--font-dodum",
});

const batang = Gowun_Batang({
  weight: ["400", "700"],
  preload: false,
  display: "swap",
  variable: "--font-batang",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["SOFT", "opsz"],
  display: "swap",
  variable: "--font-fraunces",
});

export const metadata: Metadata = {
  title: "포켓트윈 AI 코디 배틀",
  description: "주제에 맞는 코디를 골라 AI 심사위원 5명에게 평가받는 8인 3라운드 코디 배틀",
};

export const viewport: Viewport = {
  themeColor: "#16132a",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${dodum.variable} ${batang.variable} ${fraunces.variable} h-full antialiased`}>
      <body className="min-h-full">
        <div className="phone-frame">{children}</div>
      </body>
    </html>
  );
}
