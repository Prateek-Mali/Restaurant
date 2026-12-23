// The floor plan: a room 700 wide and 880 high. x, y is the middle of a table.
const W = 700;
const H = 880;
const PARTS = ['wash', 'counter', 'kitchen'];

// Space a table takes with its chairs, by seats. turn = a quarter turn.
const SIZE = { 2: [108, 64], 4: [108, 108], 6: [122, 108] };
function box(t) {
  const [a, b] = SIZE[t.seats] || SIZE[4];
  const [w, h] = t.turn ? [b, a] : [a, b];
  return [t.x - w / 2, t.y - h / 2, w, h];
}
const hit = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

// Places where no table can stand: the entrance, and the parts the owner shows.
const solid = (room) => [
  [195, 800, 110, 80],
  ...(room.wash ? [[0, 0, W, 130]] : []),
  ...(room.kitchen ? [[500, 430, 200, 450]] : []),
  ...(room.counter ? [[10, 130, 235, 72], [10, 130, 78, 190]] : []),
];

// What table t stands on: 'wall', 'room' (entrance, washrooms, counter or kitchen), another table, or null when it fits.
function blocker(t, others, room) {
  const b = box(t);
  if (b[0] < 14 || b[1] < 14 || b[0] + b[2] > W - 14 || b[1] + b[3] > H - 14) return 'wall';
  if (solid(room).some((s) => hit(b, s))) return 'room';
  return others.find((o) => o !== t && o.x != null && hit(b, box(o))) || null;
}

// Every part is shown until the owner hides it.
const roomOf = (restaurant) => Object.fromEntries(PARTS.map((k) => [k, restaurant.floorPlan?.[k] !== false]));

// Floor in front of the doors. The owner may put a table there; the automatic places keep it free.
const doors = (room) => [
  [195, 740, 110, 60],
  ...(room.wash ? [[285, 130, 166, 55]] : []),
  ...(room.kitchen ? [[430, 440, 70, 70]] : []),
];

// n places in even rows over the whole free floor, as far apart as they fit; null when there are not n.
function rows(n, others, room) {
  const taken = [...others.map(box), ...doors(room)];
  const known = {}; // the same places come up again and again
  const free = (x, y) => {
    const t = { x, y, seats: 6 }; // the largest table, so any table fits
    return (known[x * H + y] ??= !blocker(t, [], room) && !taken.some((k) => hit(box(t), k)));
  };
  let best = null;
  for (let gx = 250; gx >= 130; gx -= 20) for (let gy = 235; gy >= 115; gy -= 20) {
    const wide = Math.min(gx, gy) + (gx + gy) / 10;
    if (best && wide <= best.score) continue;
    for (let x0 = 80; x0 < 80 + gx; x0 += 25) for (let y0 = 70; y0 < 70 + gy; y0 += 25) {
      const spots = [];
      for (let y = y0; y < H; y += gy) for (let x = x0; x < W; x += gx) if (free(x, y)) spots.push({ x, y });
      if (spots.length < n) continue;
      // Wide gaps are good, places left over are not: they would be a hole in the last row.
      const score = wide - (spots.length - n) * 25;
      if (!best || score > best.score) best = { score, spots };
    }
  }
  return best && best.spots.slice(0, n);
}

// The tables with a place for each one: the saved place, else one in even rows, else the first free one.
// A table that finds no free place gets x and y null.
function placed(tables, room) {
  const list = tables.map((t) => ({ _id: t._id, tableNumber: t.tableNumber, seats: t.seats || 4, area: t.area || '', x: t.x ?? null, y: t.y ?? null, turn: t.turn === true }));
  const lost = list.filter((l) => l.x === null || l.y === null);
  if (!lost.length) return list;
  const spread = rows(lost.length, list.filter((t) => !lost.includes(t)), room);
  lost.forEach((t, i) => {
    let spot = spread && !t.turn ? spread[i] : null;
    for (let y = 70; y < H && !spot; y += 15) for (let x = 70; x < W && !spot; x += 15) if (!blocker({ ...t, x, y }, list, room)) spot = { x, y };
    Object.assign(t, spot || { x: null, y: null });
  });
  return list;
}

module.exports = { W, H, PARTS, blocker, roomOf, placed };
