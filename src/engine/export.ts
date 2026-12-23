/** Plain text and CSV versions of a bulk list. Both are built in memory. */

export function toTxt(passwords: readonly string[]): string {
  return passwords.join("\n") + (passwords.length > 0 ? "\n" : "");
}

function csvField(value: string): string {
  return /[",\r\n]/.test(value) || /^\s|\s$/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * Whether a spreadsheet would show something else than the password when it opens the file by itself:
 * a formula ("=1+1", "-abc"), a number ("007" is 7, "12e4" is 120000, long ones are rounded), a date or a time.
 */
export const spreadsheetChanges = (password: string): boolean =>
  /^[=+\-@]/.test(password) || /^0\d+$|^\d{12,}$|^\d+([.,]\d+)?e[+-]?\d+$|^\d+[.,]\d*$|^[\d.,]+%$|^\d{1,4}(?<cut>[-/.])\d{1,2}(\k<cut>\d{1,4})?$|^\d{1,2}[-/]\d{4}$|^\d{1,2}(:\d{2}){1,2}$/i.test(password);

/** RFC 4180 CSV with a header row. Fields are quoted when they contain a comma, quote or line break. */
export function toCsv(passwords: readonly string[]): string {
  const rows = ["number,password", ...passwords.map((password, i) => `${i + 1},${csvField(password)}`)];
  return rows.join("\r\n") + "\r\n";
}
