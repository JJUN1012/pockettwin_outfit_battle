export type Outfit = {
  outfitId: string;
  /** public/ 아래 이미지 경로. 화면은 `/${imageRef}`로, 서버는 디스크에서 같은 파일을 읽는다. */
  imageRef: string;
  /** 보조 정보. 이미지에 실제로 보이는 게임 아이템명만 적는다. */
  items?: string[];
};

// 이미지가 준비된 코디만 등록한다. outfit-03 ~ outfit-08은 이미지가 들어오면 추가한다.
export const OUTFITS: readonly Outfit[] = [
  { outfitId: "outfit-01", imageRef: "outfits/outfit-01.png" },
  { outfitId: "outfit-02", imageRef: "outfits/outfit-02.png" },
];

export function findOutfit(id: string): Outfit | undefined {
  return OUTFITS.find((o) => o.outfitId === id);
}
