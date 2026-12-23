// The rules of the floor plan. The server has the same ones in backend/src/utils/floorPlan.js: change both.
export const W = 700;
export const H = 880;

// Space a table takes with its chairs. x, y is its middle; turn = a quarter turn.
const SIZE = { 2: [108, 64], 4: [108, 108], 6: [122, 108] };
export const size = (t) => (t.turn ? [SIZE[t.seats][1], SIZE[t.seats][0]] : SIZE[t.seats]);
export function box(t) {
  const [w, h] = size(t);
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
export const onRoom = (t, room) => t.x !== null && solid(room).some((s) => hit(box(t), s));

export function fits(t, tables, room) {
  const b = box(t);
  return b[0] >= 14 && b[1] >= 14 && b[0] + b[2] <= W - 14 && b[1] + b[3] <= H - 14 && !onRoom(t, room) && !tables.some((o) => o._id !== t._id && o.x !== null && hit(b, box(o)));
}

// Floor in front of the doors: a table may stand there, but a new one goes there last.
const doors = (room) => [
  [195, 740, 110, 60],
  ...(room.wash ? [[285, 130, 166, 55]] : []),
  ...(room.kitchen ? [[430, 440, 70, 70]] : []),
];

// The table on the most open free place, or null when there is none.
export function onFreePlace(t, tables, room) {
  let best = null;
  let most = -Infinity;
  for (let y = 70; y < H; y += 15) for (let x = 70; x < W; x += 15) {
    const at = { ...t, x, y };
    if (!fits(at, tables, room)) continue;
    const open = Math.min(300, ...tables.filter((o) => o.x !== null).map((o) => Math.hypot(o.x - x, o.y - y))) - (doors(room).some((d) => hit(box(at), d)) ? 1000 : 0);
    if (open > most) [best, most] = [at, open];
  }
  return best;
}

// Where a table is, in words: the owner's area name if there is one.
export const place = (t, room) => t.area || (t.x < 170 ? 'by the window' : room.counter && t.y < 380 ? 'near the counter' : 'main hall');
