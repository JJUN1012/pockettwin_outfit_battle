import { useId, type CSSProperties, type ReactNode } from "react";
import type { JudgeId } from "../../../lib/judge/judges";

/*
 * 심사위원 5명을 직접 그린 치비 캐릭터(큰 머리, 반짝이는 큰 눈, 작은 몸). 심사석에 어울리게 짙은 정장 색을 입었다.
 * 어떤 게임의 캐릭터도 따라 그리지 않은 이 프로젝트 고유 디자인이다.
 */

/** 심사위원 유형별 대표 색. 팻말 테두리와 이름표에도 쓴다. */
export const JUDGE_COLORS: Record<JudgeId, string> = {
  theme: "#4b5bd0",
  artist: "#d0507f",
  design: "#2a9478",
  story: "#7b58c2",
  impact: "#d9922a",
};

const SKIN = "#ffe6d6";
const SKIN_SHADE = "#ffd2bf";
const INK = "#2a2440";

type Look = {
  hair: string;
  hairShade: string;
  iris: string;
  outfit: string;
  outfitShade: string;
  /** 머리 뒤에 그리는 뒷머리 */
  back: ReactNode;
  /** 얼굴 위에 그리는 앞머리·장식 */
  front: ReactNode;
  /** 몸 위에 그리는 옷 장식·소품 */
  props: ReactNode;
  turned: { back: ReactNode; front: ReactNode; props: ReactNode };
  eyes?: "open" | "wink" | "smile";
};

function Eye({
  cx,
  iris,
  kind = "open",
  flip = false,
  look = 0,
}: {
  cx: number;
  iris: string;
  kind?: Look["eyes"];
  flip?: boolean;
  look?: number;
}) {
  const clipId = useId().replace(/:/g, "");
  if (kind === "smile" || (kind === "wink" && flip)) {
    return <path d={`M${cx - 5} 49 Q${cx} 43 ${cx + 5} 49`} fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />;
  }
  return (
    <g>
      <ellipse cx={cx} cy="48" rx="5.2" ry="6.6" fill={INK} />
      <defs>
        <clipPath id={clipId}>
          <ellipse cx={cx} cy="48" rx="4.4" ry="5.8" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <ellipse cx={cx + look * 0.6} cy="49.5" rx="4.2" ry="5" fill={iris} />
        <ellipse cx={cx + look} cy="50.5" rx="2.2" ry="2.8" fill={INK} opacity="0.55" />
        <circle cx={cx - 1.8 + look * 0.5} cy="45.6" r="2" fill="#fff" />
        <circle cx={cx + 2 + look * 0.5} cy="52" r="1" fill="#fff" />
      </g>
    </g>
  );
}

function FrontFace({ look }: { look: Look }) {
  return (
    <g>
      <ellipse cx="50" cy="42" rx="27" ry="25" fill={SKIN} />
      <ellipse cx="50" cy="63" rx="13" ry="3" fill={SKIN_SHADE} opacity="0.6" />
      <Eye cx={40} iris={look.iris} kind={look.eyes} />
      <Eye cx={60} iris={look.iris} kind={look.eyes} flip />
      <ellipse cx="32" cy="55" rx="4.5" ry="2.6" fill="#ffa6c4" opacity="0.65" />
      <ellipse cx="68" cy="55" rx="4.5" ry="2.6" fill="#ffa6c4" opacity="0.65" />
      <path d="M47 57 Q50 60 53 57" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
    </g>
  );
}

function TurnedFace({ look }: { look: Look }) {
  return (
    <g>
      <ellipse cx="50" cy="42" rx="27" ry="25" fill={SKIN} />
      <ellipse cx="64" cy="52" rx="12" ry="11" fill={SKIN} />
      <ellipse cx="25" cy="48" rx="3.6" ry="5" fill={SKIN} />
      <path d="M23.2 48 Q23.5 45.5 25.1 46.5" fill="none" stroke={SKIN_SHADE} strokeWidth="1.3" strokeLinecap="round" />
      <ellipse cx="55" cy="63" rx="12" ry="3" fill={SKIN_SHADE} opacity="0.6" />
      <Eye cx={46} iris={look.iris} kind={look.eyes} look={1.2} />
      <g transform="translate(67 0) scale(0.72 1) translate(-67 0)">
        <Eye cx={67} iris={look.iris} kind={look.eyes} look={1.2} flip />
      </g>
      <ellipse cx="38" cy="55" rx="4.5" ry="2.6" fill="#ffa6c4" opacity="0.65" />
      <ellipse cx="72" cy="55" rx="2.8" ry="2.3" fill="#ffa6c4" opacity="0.65" />
      <path d="M63 52 Q65 54 63 55.5" fill="none" stroke="#e9ad97" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M57 58 Q60 61 63 58" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
    </g>
  );
}

function FrontBody({ look }: { look: Look }) {
  return (
    <g>
      <path d="M32 100 Q31 76 50 72 Q69 76 68 100 Z" fill={look.outfit} />
      <path d="M50 72 Q60 74 64 82 L50 100 Z" fill={look.outfitShade} opacity="0.35" />
      <circle cx="31" cy="88" r="5" fill={SKIN} />
      <circle cx="69" cy="88" r="5" fill={SKIN} />
    </g>
  );
}

function TurnedBody({ look }: { look: Look }) {
  return (
    <g>
      <path d="M30 100 Q30 77 53 72 Q68 76 68 100 Z" fill={look.outfit} />
      <path d="M53 72 Q68 76 68 100 H56 Q58 85 53 72 Z" fill={look.outfitShade} opacity="0.35" />
      <circle cx="31" cy="89" r="5" fill={SKIN} />
      <circle cx="69" cy="88" r="4.4" fill={SKIN} />
    </g>
  );
}

/** 물결 앞머리. 머리 색과 그림자 색을 받는다. */
function Bangs({ hair, shade }: { hair: string; shade: string }) {
  return (
    <g>
      <path
        d="M22 44 Q20 14 50 13 Q80 14 78 44 Q74 32 66 34 Q63 26 56 31 Q50 24 44 31 Q37 26 34 34 Q26 32 22 44 Z"
        fill={hair}
      />
      <path d="M30 22 Q42 15 56 17" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity="0.55" />
      <path d="M44 31 Q47 36 46 40" fill="none" stroke={shade} strokeWidth="1.6" strokeLinecap="round" />
      <path d="M56 31 Q54 36 55 40" fill="none" stroke={shade} strokeWidth="1.6" strokeLinecap="round" />
    </g>
  );
}

function TurnedBangs({ hair, shade }: { hair: string; shade: string }) {
  return (
    <g>
      <path
        d="M17 45 Q15 29 28 21 Q39 13 59 13 Q79 14 77 41 Q74 33 70 36 Q69 29 64 33 Q61 27 55 32 Q47 28 39 36 Q32 33 29 42 Q30 48 25 51 Q26 45 23 42 Q19 42 17 45 Z"
        fill={hair}
      />
      <path d="M23 42 Q26 43 27 37 Q29 44 25 51 Q26 45 23 42 Z" fill={shade} />
      <path d="M37 22 Q49 15 63 17" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity="0.55" />
    </g>
  );
}

function Sparkle({ x, y, size = 4, color = "#fff" }: { x: number; y: number; size?: number; color?: string }) {
  const s = size;
  return (
    <path
      d={`M${x} ${y - s} Q${x + s * 0.18} ${y - s * 0.18} ${x + s} ${y} Q${x + s * 0.18} ${y + s * 0.18} ${x} ${y + s} Q${x - s * 0.18} ${y + s * 0.18} ${x - s} ${y} Q${x - s * 0.18} ${y - s * 0.18} ${x} ${y - s} Z`}
      fill={color}
    />
  );
}

const LOOKS: Record<JudgeId, Look> = {
  // 정석형: 단정한 단발, 동그란 안경, 리본 넥타이, 클립보드
  theme: {
    hair: "#5e5096",
    hairShade: "#463a78",
    iris: "#5b6fe0",
    outfit: "#33407a",
    outfitShade: "#1f2856",
    back: <path d="M20 46 Q18 70 30 74 L70 74 Q82 70 80 46 Q78 18 50 16 Q22 18 20 46 Z" fill="#5e5096" />,
    front: (
      <g>
        <Bangs hair="#5e5096" shade="#463a78" />
        <g fill="none" stroke="#b08a3e" strokeWidth="1.8">
          <circle cx="40" cy="48" r="8" />
          <circle cx="60" cy="48" r="8" />
          <path d="M48 47 Q50 45.5 52 47" />
        </g>
      </g>
    ),
    props: (
      <g>
        <path d="M42 73 L50 78 L58 73 L56 80 L50 78 L44 80 Z" fill="#fff" />
        <path d="M47 78 L53 78 L51.5 86 L50 88 L48.5 86 Z" fill="#ef86b5" />
        <rect x="60" y="78" width="17" height="21" rx="3" fill="#fff" stroke={INK} strokeWidth="1.4" />
        <rect x="64.5" y="75.5" width="8" height="5" rx="2" fill="#f5b53f" />
        <path d="M63.5 85 H73.5 M63.5 89.5 H73.5 M63.5 94 H70" stroke="#a98be8" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    ),
    turned: {
      back: <path d="M17 46 Q14 69 26 74 L65 74 Q77 69 75 46 Q73 18 55 16 Q23 16 17 46 Z" fill="#5e5096" />,
      front: (
        <g>
          <TurnedBangs hair="#5e5096" shade="#463a78" />
          <g fill="none" stroke="#b08a3e" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="46" cy="48" r="8" />
            <ellipse cx="67" cy="48" rx="5.8" ry="8" />
            <path d="M54 47 Q57.5 45.5 61 47 M38 47 L27 46" />
          </g>
        </g>
      ),
      props: (
        <g>
          <path d="M48 73 L56 78 L62 73 L61 80 L56 78 L50 80 Z" fill="#fff" />
          <path d="M53 78 H59 L57.5 86 L56 88 L54.5 86 Z" fill="#ef86b5" />
          <rect x="62" y="78" width="15" height="20.5" rx="2.6" fill="#fff" stroke={INK} strokeWidth="1.4" />
          <rect x="66" y="75.5" width="7" height="5" rx="1.8" fill="#f5b53f" />
          <path d="M65 85 H74 M65 89.5 H74 M65 94 H71" stroke="#a98be8" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      ),
    },
  },
  // 예술가형: 분홍 웨이브 머리, 베레모, 팔레트
  artist: {
    hair: "#f4a3c6",
    hairShade: "#e57fab",
    iris: "#e86aa0",
    outfit: "#2d2a3a",
    outfitShade: "#14121c",
    eyes: "wink",
    back: (
      <path
        d="M19 44 Q14 64 20 76 Q26 82 30 74 Q24 66 28 58 L72 58 Q76 66 70 74 Q74 82 80 76 Q86 64 81 44 Q78 16 50 15 Q22 16 19 44 Z"
        fill="#f4a3c6"
      />
    ),
    front: (
      <g>
        <Bangs hair="#f4a3c6" shade="#e57fab" />
        <path d="M24 26 Q30 8 56 9 Q80 10 80 22 Q70 28 50 26 Q34 25 24 26 Z" fill="#e85d8a" />
        <circle cx="58" cy="8.5" r="3.2" fill="#e85d8a" />
        <Sparkle x={74} y={30} size={3.5} />
      </g>
    ),
    props: (
      <g>
        <path d="M40 74 Q50 82 60 74" fill="none" stroke="#e85d8a" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="69" cy="90" rx="13" ry="9" fill="#ffeacc" stroke={INK} strokeWidth="1.3" />
        <circle cx="74" cy="93" r="2.6" fill="#fff" stroke={INK} strokeWidth="0.8" />
        <circle cx="63" cy="87" r="2.4" fill="#f26d8f" />
        <circle cx="69" cy="85" r="2.4" fill="#6fa8f5" />
        <circle cx="75" cy="87" r="2.4" fill="#5fd0a8" />
        <circle cx="64" cy="93" r="2.4" fill="#f5c84b" />
      </g>
    ),
    turned: {
      back: (
        <path
          d="M16 44 Q10 63 16 76 Q22 82 27 74 Q21 66 27 58 L68 58 Q72 66 67 74 Q71 81 76 75 Q81 63 76 44 Q74 17 55 15 Q25 15 16 44 Z"
          fill="#f4a3c6"
        />
      ),
      front: (
        <g>
          <TurnedBangs hair="#f4a3c6" shade="#e57fab" />
          <path d="M22 29 Q28 10 56 9 Q75 8 79 20 Q68 25 51 25 Q32 25 22 29 Z" fill="#e85d8a" />
          <circle cx="62" cy="8.5" r="3.2" fill="#e85d8a" />
          <Sparkle x={76} y={29} size={3.5} />
        </g>
      ),
      props: (
        <g>
          <path d="M45 74 Q56 82 64 74" fill="none" stroke="#e85d8a" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="70" cy="90" rx="12" ry="8.5" fill="#ffeacc" stroke={INK} strokeWidth="1.3" />
          <circle cx="75" cy="93" r="2.6" fill="#fff" stroke={INK} strokeWidth="0.8" />
          <circle cx="64" cy="87" r="2.4" fill="#f26d8f" />
          <circle cx="70" cy="85" r="2.4" fill="#6fa8f5" />
          <circle cx="76" cy="87" r="2.4" fill="#5fd0a8" />
          <circle cx="65" cy="93" r="2.4" fill="#f5c84b" />
        </g>
      ),
    },
  },
  // 디자이너형: 갈색 양쪽 동그란 머리, 목에 건 줄자
  design: {
    hair: "#8a5a44",
    hairShade: "#6d4433",
    iris: "#3fae8c",
    outfit: "#1f6b58",
    outfitShade: "#123f34",
    back: (
      <g>
        <circle cx="22" cy="20" r="11" fill="#8a5a44" />
        <circle cx="78" cy="20" r="11" fill="#8a5a44" />
        <path d="M20 46 Q19 66 28 70 L72 70 Q81 66 80 46 Q78 17 50 15 Q22 17 20 46 Z" fill="#8a5a44" />
      </g>
    ),
    front: (
      <g>
        <Bangs hair="#8a5a44" shade="#6d4433" />
        <circle cx="22" cy="20" r="3.5" fill="#ef86b5" />
        <circle cx="78" cy="20" r="3.5" fill="#ef86b5" />
      </g>
    ),
    props: (
      <g>
        <path d="M38 74 Q40 88 36 99" fill="none" stroke="#ffd86b" strokeWidth="5" strokeLinecap="round" />
        <path d="M62 74 Q60 88 64 99" fill="none" stroke="#ffd86b" strokeWidth="5" strokeLinecap="round" />
        <path d="M35.5 79 H39.5 M36.5 85 H40 M36 91 H39.5 M60.5 79 H64.5 M60 85 H63.5 M60.5 91 H64" stroke={INK} strokeWidth="0.9" />
        <circle cx="50" cy="86" r="2" fill="#fff" />
        <circle cx="50" cy="93" r="2" fill="#fff" />
      </g>
    ),
    turned: {
      back: (
        <g fill="#8a5a44">
          <circle cx="21" cy="21" r="11" />
          <circle cx="74" cy="16" r="9" />
          <path d="M16 46 Q14 65 24 70 L67 70 Q77 65 76 46 Q73 17 55 15 Q23 16 16 46 Z" />
        </g>
      ),
      front: (
        <g>
          <TurnedBangs hair="#8a5a44" shade="#6d4433" />
          <circle cx="19" cy="20" r="3.5" fill="#ef86b5" />
          <circle cx="76" cy="15" r="3" fill="#ef86b5" />
        </g>
      ),
      props: (
        <g>
          <path d="M42 75 Q43 88 39 98 M62 75 Q65 88 65 98" fill="none" stroke="#ffd86b" strokeWidth="4" strokeLinecap="round" />
          <path d="M40.5 79 H43.5 M40.5 85 H43.5 M39.5 91 H42.5 M61.5 79 H64 M62.5 85 H65 M63 91 H65.5" stroke={INK} strokeWidth="0.9" />
          <circle cx="56" cy="86" r="2" fill="#fff" />
          <circle cx="56" cy="93" r="2" fill="#fff" />
        </g>
      ),
    },
  },
  // 스토리텔러형: 은보라 긴 머리, 머리띠, 펼친 동화책
  story: {
    hair: "#cbbcef",
    hairShade: "#a998d9",
    iris: "#8d6fe0",
    outfit: "#5a3e8c",
    outfitShade: "#3a2662",
    eyes: "smile",
    back: (
      <path d="M18 46 Q12 78 22 98 L34 98 Q30 80 32 70 L68 70 Q70 80 66 98 L78 98 Q88 78 82 46 Q78 16 50 15 Q22 16 18 46 Z" fill="#cbbcef" />
    ),
    front: (
      <g>
        <Bangs hair="#cbbcef" shade="#a998d9" />
        <path d="M24 30 Q50 12 76 30" fill="none" stroke="#ffd86b" strokeWidth="4" strokeLinecap="round" />
        <Sparkle x={34} y={21} size={3.2} color="#fff7d6" />
        <Sparkle x={66} y={21} size={3.2} color="#fff7d6" />
      </g>
    ),
    props: (
      <g>
        <path d="M43 74 L50 79 L57 74 L57 81 L50 79 L43 81 Z" fill="#ffd86b" />
        <path d="M54 86 L68 82 L68 98 L54 100 Z" fill="#fff" stroke={INK} strokeWidth="1.3" />
        <path d="M82 86 L68 82 L68 98 L82 100 Z" fill="#fff" stroke={INK} strokeWidth="1.3" />
        <path d="M57 89 L65 87 M57 93 L65 91 M71 87 L79 89 M71 91 L79 93" stroke="#cbbcef" strokeWidth="1.2" />
      </g>
    ),
    turned: {
      back: (
        <path
          d="M15 46 Q8 77 18 98 H31 Q26 80 30 70 H64 Q67 80 63 98 H74 Q83 77 77 46 Q73 17 55 15 Q23 15 15 46 Z"
          fill="#cbbcef"
        />
      ),
      front: (
        <g>
          <TurnedBangs hair="#cbbcef" shade="#a998d9" />
          <path d="M23 32 Q54 11 76 27" fill="none" stroke="#ffd86b" strokeWidth="4" strokeLinecap="round" />
          <Sparkle x={36} y={21} size={3.2} color="#fff7d6" />
          <Sparkle x={65} y={17} size={3.2} color="#fff7d6" />
        </g>
      ),
      props: (
        <g>
          <path d="M48 74 L56 79 L62 74 V81 L56 79 L48 81 Z" fill="#ffd86b" />
          <g fill="#fff" stroke={INK} strokeWidth="1.3" strokeLinejoin="round">
            <path d="M57 86 L70 82 V97 L57 99 Z" />
            <path d="M82 86 L70 82 V97 L82 99 Z" />
          </g>
          <path d="M60 89 L67 87 M60 93 L67 91 M73 87 L79 89 M73 91 L79 93" stroke="#cbbcef" strokeWidth="1.2" />
        </g>
      ),
    },
  },
  // 개성형: 금발 옆 포니테일, 머리 위 별 선글라스, 번개 배지
  impact: {
    hair: "#ffcd5c",
    hairShade: "#eaa92f",
    iris: "#f08a3c",
    outfit: "#d9475f",
    outfitShade: "#9e2a42",
    back: (
      <g>
        <path d="M74 30 Q96 34 92 60 Q90 72 82 76 Q88 60 80 46 Z" fill="#ffcd5c" />
        <path d="M20 46 Q19 66 28 70 L72 70 Q81 66 80 46 Q78 16 50 15 Q22 16 20 46 Z" fill="#ffcd5c" />
      </g>
    ),
    front: (
      <g>
        <Bangs hair="#ffcd5c" shade="#eaa92f" />
        <circle cx="77" cy="31" r="3.4" fill="#ef86b5" />
        {/* 머리 위로 올린 별 선글라스 */}
        <g stroke={INK} strokeWidth="1.1">
          <path d="M33 13 L35.5 18.5 L41.5 19 L37 23 L38.5 29 L33 26 L27.5 29 L29 23 L24.5 19 L30.5 18.5 Z" fill="#ef86b5" />
          <path d="M67 13 L69.5 18.5 L75.5 19 L71 23 L72.5 29 L67 26 L61.5 29 L63 23 L58.5 19 L64.5 18.5 Z" fill="#ef86b5" />
          <path d="M41 20 Q50 16 59 20" fill="none" />
        </g>
      </g>
    ),
    props: (
      <g>
        <path d="M58 79 H66 L62 86 H68 L57 99 L60 89 H55 Z" fill="#fff" stroke={INK} strokeWidth="1.1" />
        <Sparkle x={40} y={86} size={3.5} color="#fff7d6" />
      </g>
    ),
    turned: {
      back: (
        <g fill="#ffcd5c">
          <path d="M73 41 Q87 42 87 58 Q87 72 79 77 Q83 65 78 58 L71 52 Z" />
          <path d="M16 46 Q14 65 24 70 L67 70 Q77 65 76 46 Q73 17 55 15 Q23 16 16 46 Z" />
        </g>
      ),
      front: (
        <g>
          <TurnedBangs hair="#ffcd5c" shade="#eaa92f" />
          <circle cx="77" cy="43" r="3" fill="#ef86b5" />
          <g stroke={INK} strokeWidth="1.1">
            <path d="M36 13 L38.5 18.5 L44.5 19 L40 23 L41.5 29 L36 26 L30.5 29 L32 23 L27.5 19 L33.5 18.5 Z" fill="#ef86b5" />
            <path d="M66 13 L68 18.5 L72.8 19 L69.2 23 L70.4 29 L66 26 L61.6 29 L62.8 23 L59.2 19 L64 18.5 Z" fill="#ef86b5" />
            <path d="M43 20 Q51 16 61 20" fill="none" />
          </g>
        </g>
      ),
      props: (
        <g>
          <path d="M61 79 H68 L64 86 H70 L59 98 L62 89 H57 Z" fill="#fff" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
          <Sparkle x={43} y={86} size={3.5} color="#fff7d6" />
        </g>
      ),
    },
  },
};

/**
 * 100×100 좌표의 캐릭터 그림. 다른 SVG 안에 넣을 때 쓴다(심사석).
 * facing="right"는 오른쪽을 바라보는 3/4 각도다.
 * 심사석에서는 장면 전체를 좌우 반전해 왼쪽을 보게 그린다.
 */
export function JudgeFigure({ judgeId, facing = "front" }: { judgeId: JudgeId; facing?: "front" | "right" }) {
  const look = LOOKS[judgeId];
  if (facing === "right") {
    return (
      <g>
        {look.turned.back}
        <TurnedBody look={look} />
        {look.turned.props}
        <TurnedFace look={look} />
        {look.turned.front}
      </g>
    );
  }
  return (
    <g>
      {look.back}
      <FrontBody look={look} />
      {look.props}
      <FrontFace look={look} />
      {look.front}
    </g>
  );
}

export const JUDGE_SKIN = SKIN;

export function JudgeAvatar({
  judgeId,
  className,
  style,
}: {
  judgeId: JudgeId;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} aria-hidden>
      <JudgeFigure judgeId={judgeId} />
    </svg>
  );
}
