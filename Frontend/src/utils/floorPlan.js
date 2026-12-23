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

// The table on the first free place, or null when there is none.
export function onFreePlace(t, tables, room) {
  for (let y = 70; y < H; y += 15) for (let x = 70; x < W; x += 15) if (fits({ ...t, x, y }, tables, room)) return { ...t, x, y };
  return null;
}

// Where a table is, in words: the owner's area name if there is one.
export const place = (t, room) => t.area || (t.x < 170 ? 'by the window' : room.counter && t.y < 380 ? 'near the counter' : 'main hall');
