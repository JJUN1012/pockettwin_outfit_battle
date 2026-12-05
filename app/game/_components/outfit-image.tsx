import Image from "next/image";
import { outfitLabel, type Outfit } from "../../../data/outfits";

/** 비율이 제각각인 코디 이미지를 고정 비율 상자 안에 잘리지 않게 넣는다. */
export function OutfitImage({
  outfit,
  sizes,
  className = "",
  priority = false,
}: {
  outfit: Outfit;
  sizes: string;
  className?: string;
  priority?: boolean;
}) {
  return (
    <div className={`relative overflow-hidden bg-white ${className}`}>
      <Image
        src={`/${outfit.imageRef}`}
        alt={outfitLabel(outfit)}
        fill
        sizes={sizes}
        priority={priority}
        className="object-contain"
      />
    </div>
  );
}
