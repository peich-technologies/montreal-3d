/**
 * Lays things of `w` by `h` pixels on a square sheet. The tall ones go first and of those the wide ones,
 * each to the free place nearest to the top, so that small ones settle under and beside large ones.
 */
export function layout(things, sheet) {
  const placed = [],
    // A place starts at an edge of the sheet or of something that lies there.
    [columns, rows] = [new Set([0]), new Set([0])];
  const inOrder = (set) => [...set].sort((a, b) => a - b);
  for (const thing of [...things].sort((a, b) => b.h - a.h || b.w - a.w || a.name.localeCompare(b.name))) {
    const free = (x, y) => placed.every((p) => x + thing.w <= p.x || p.x + p.w <= x || y + thing.h <= p.y || p.y + p.h <= y);
    let at;
    for (const y of inOrder(rows)) {
      if (y + thing.h > sheet) break;
      const x = inOrder(columns).find((x) => x + thing.w <= sheet && free(x, y));
      if (x === undefined) continue;
      at = { x, y };
      break;
    }
    if (!at) throw new Error(`${thing.name} finds no room on the sheet`);
    placed.push({ ...thing, ...at });
    columns.add(at.x + thing.w);
    rows.add(at.y + thing.h);
  }
  return placed;
}
