export type Outfit = {
  outfitId: string;
  title?: string;
  /** public/ 아래 이미지 경로. 화면은 `/${imageRef}`로, 서버는 디스크에서 같은 파일을 읽는다. */
  imageRef: string;
  /** 보조 정보. 이미지에 실제로 보이는 게임 아이템명만 적는다. */
  items?: string[];
  placeholder?: true;
};

export const OUTFITS: readonly Outfit[] = [
  { outfitId: "outfit-01", imageRef: "outfits/outfit-01.png" },
  { outfitId: "outfit-02", imageRef: "outfits/outfit-02.png" },
  // 실제 이미지가 오면 같은 파일 이름으로 교체하고 placeholder를 지운다.
  { outfitId: "outfit-03", imageRef: "outfits/outfit-03.png", placeholder: true },
  { outfitId: "outfit-04", imageRef: "outfits/outfit-04.png", placeholder: true },
  { outfitId: "outfit-05", imageRef: "outfits/outfit-05.png", placeholder: true },
  { outfitId: "outfit-06", imageRef: "outfits/outfit-06.png", placeholder: true },
  { outfitId: "outfit-07", imageRef: "outfits/outfit-07.png", placeholder: true },
  { outfitId: "outfit-08", imageRef: "outfits/outfit-08.png", placeholder: true },
];

export function findOutfit(id: string): Outfit | undefined {
  return OUTFITS.find((o) => o.outfitId === id);
}

export function outfitLabel(outfit: Outfit): string {
  if (outfit.title !== undefined) return outfit.title;

  const index = OUTFITS.findIndex(({ outfitId }) => outfitId === outfit.outfitId);
  if (index === -1) throw new RangeError(`Unknown outfit: ${outfit.outfitId}`);
  return `코디 ${index + 1}`;
}
