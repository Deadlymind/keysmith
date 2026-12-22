/** Plain text and CSV versions of a bulk list. Both are built in memory. */

export function toTxt(passwords: readonly string[]): string {
  return passwords.join("\n") + (passwords.length > 0 ? "\n" : "");
}

function csvField(value: string): string {
  return /[",\r\n]/.test(value) || /^\s|\s$/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** RFC 4180 CSV with a header row. Fields are quoted when they contain a comma, quote or line break. */
export function toCsv(passwords: readonly string[]): string {
  const rows = ["number,password", ...passwords.map((password, i) => `${i + 1},${csvField(password)}`)];
  return rows.join("\r\n") + "\r\n";
}
