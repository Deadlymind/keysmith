/** A text like "10^36 years" with a raised exponent. It comes translated, so its pieces are not looked up again. */
export function Powers({ text }: { text: string }) {
  const [before, power, after] = text.split(/\^(\d+)/);
  if (!power) return text;
  return (
    <span translate="no">
      {before}
      <sup>{power}</sup>
      {after}
    </span>
  );
}
