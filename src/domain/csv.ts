const FORMULA_PREFIX = /^(?:[\s\uFEFF]*[=+\-@]|[\t\r])/;

export function csvCell(value: unknown): string {
  const text = String(value ?? '');
  const safeText = FORMULA_PREFIX.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

export function csvRow(values: readonly unknown[]): string {
  return values.map(csvCell).join(',');
}
