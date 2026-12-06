import type { Metadata, Viewport } from "next";
import { Gowun_Dodum, Jua, Nunito } from "next/font/google";
import { SoundUnlocker } from "./game/_components/sound";
import "./globals.css";

// 포켓트윈처럼 둥글고 두툼한 글꼴을 쓴다.
// 본문: 고운돋움. 제목·버튼: 주아(Jua). 숫자·영문 표기: 끝이 둥근 Nunito.
// 한글 글꼴은 subset 지정이 없어 미리 불러오기(preload)를 끈다.
const dodum = Gowun_Dodum({
  weight: "400",
  preload: false,
  display: "swap",
  variable: "--font-dodum",
});

const jua = Jua({
  weight: "400",
  preload: false,
  display: "swap",
  variable: "--font-jua",
});

const nunito = Nunito({
  subsets: ["latin"],
  weight: "variable",
  display: "swap",
  variable: "--font-nunito",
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
    <html lang="ko" className={`${dodum.variable} ${jua.variable} ${nunito.variable} h-full antialiased`}>
      <body className="min-h-full">
        <div className="phone-frame">
          <SoundUnlocker />
          {children}
        </div>
      </body>
    </html>
  );
}
