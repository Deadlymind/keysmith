/** A text like "10^36 years" with a raised exponent. */
export function Powers({ text }: { text: string }) {
  const [before, power, after] = text.split(/\^(\d+)/);
  if (!power) return text;
  return (
    <>
      {before}
      <sup>{power}</sup>
      {after}
    </>
  );
}
