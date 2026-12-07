export function RoundScoreBadge({ value }: { value: number }) {
  return (
    <div aria-hidden className="pointer-events-none absolute right-3 top-[11%] z-10 w-24 px-2.5 py-2 text-right [text-shadow:0_2px_6px_rgba(0,0,0,0.65)]">
      <p className="ui-label text-[0.6rem] text-gold">This Look</p>
      <p className="ui-numeral text-2xl leading-none text-cream">{value}</p>
    </div>
  );
}
