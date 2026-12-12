// Turns pdf.js text items into reading-order lines. Shared by the page (browser pdf.js)
// and the recording harness (Node pdf.js), so both read a file the same way.

export type TextItemLike = { str: string; transform: number[] };

export function groupLines(items: TextItemLike[]): string[] {
  const kept = items.filter(
    // Skip rotated text (the diagonal watermark) and empty runs.
    (it) => it.str.trim() !== '' && Math.abs(it.transform[1]) < 0.01 && Math.abs(it.transform[2]) < 0.01,
  );
  const rows: { y: number; parts: { x: number; s: string }[] }[] = [];
  for (const it of kept) {
    const x = it.transform[4];
    const y = it.transform[5];
    const row = rows.find((r) => Math.abs(r.y - y) < 2.5);
    if (row) row.parts.push({ x, s: it.str });
    else rows.push({ y, parts: [{ x, s: it.str }] });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map((r) =>
    r.parts
      .sort((a, b) => a.x - b.x)
      .map((p) => p.s.trim())
      .join('  ')
      .trim(),
  );
}
