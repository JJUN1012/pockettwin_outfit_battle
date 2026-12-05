export function drawWithoutReplacement<T>(pool: readonly T[], count: number, random: () => number): T[] {
  if (!Number.isInteger(count) || count < 1 || count > pool.length) {
    throw new RangeError(`Count must be an integer between 1 and ${pool.length}.`);
  }

  const shuffled = [...pool];
  for (let index = 0; index < count; index++) {
    const swapIndex = index + Math.floor(random() * (shuffled.length - index));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled.slice(0, count);
}
