import { OUTFIT_FILES } from "./outfits.generated";

export type Outfit = {
  outfitId: string;
  title?: string;
  /** public/ 아래 이미지 경로. 화면은 `/${imageRef}`로, 서버는 디스크에서 같은 파일을 읽는다. */
  imageRef: string;
  /** 보조 정보. 이미지에 실제로 보이는 게임 아이템명만 적는다. */
  items?: string[];
  placeholder?: true;
};

// 이미지는 public/outfits/에 넣기만 하면 등록된다. 제목·아이템을 붙이려면 여기에 outfitId로 적는다.
const OUTFIT_DETAILS: Partial<Record<string, Pick<Outfit, "title" | "items" | "placeholder">>> = {};

export const OUTFITS: readonly Outfit[] = OUTFIT_FILES.map((file: Pick<Outfit, "outfitId" | "imageRef">) => ({
  ...file,
  ...OUTFIT_DETAILS[file.outfitId],
}));

export function findOutfit(id: string): Outfit | undefined {
  return OUTFITS.find((o) => o.outfitId === id);
}

export function outfitLabel(outfit: Outfit): string {
  if (outfit.title !== undefined) return outfit.title;

  const index = OUTFITS.findIndex(({ outfitId }) => outfitId === outfit.outfitId);
  if (index === -1) throw new RangeError(`Unknown outfit: ${outfit.outfitId}`);
  return `코디 ${index + 1}`;
}
