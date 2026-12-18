/** Plain text and CSV versions of a bulk list. Both are built in memory and saved as local downloads. */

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

export function downloadText(filename: string, content: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoke on a later tick so the browser has started the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
