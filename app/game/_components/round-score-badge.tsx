export function RoundScoreBadge({ value }: { value: number }) {
  return (
    <div aria-hidden className="pointer-events-none absolute right-3 top-[11%] z-10 w-24 rounded-2xl bg-night/70 px-2.5 py-2 text-right backdrop-blur">
      <p className="ui-label text-[0.6rem] text-gold">This Look</p>
      <p className="ui-numeral flex items-baseline justify-end gap-1 text-2xl leading-none text-cream">
        <span>{value}</span>
        <span className="text-xs text-cream/65">/ 500</span>
      </p>
    </div>
  );
}
