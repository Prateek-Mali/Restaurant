const Waiting = require('../models/Waiting');
const { getIO, kitchenRoom } = require('../config/socket');
const { fail } = require('../utils/fail');
const { tenDigits, isMobile } = require('../utils/mobile');

const OPEN = { $in: ['waiting', 'called'] };
const today = () => ({ $gt: new Date(Date.now() - 12 * 3600 * 1000) }); // yesterday's forgotten ones are not in the queue
const tell = (req) => getIO().to(kitchenRoom(req.restaurantId)).emit('waiting_changed'); // the other staff screens load the list again

// GET /api/waiting — who is waiting, first come first.
async function list(req, res) {
  res.json({ success: true, waiting: await Waiting.find({ restaurant: req.restaurantId, status: OPEN, createdAt: today() }).sort({ createdAt: 1 }).limit(200) });
}

// POST /api/waiting { name, people, phone? }
async function add(req, res) {
  const { name, people, phone } = req.body || {};
  if (typeof name !== 'string' || !name.trim() || name.length > 60) return fail(res, 400, 'Enter a name (60 letters max)');
  if (!Number.isInteger(people) || people < 1 || people > 100) return fail(res, 400, 'People must be 1 to 100');
  const mobile = tenDigits(phone);
  if (phone && !isMobile(mobile)) return fail(res, 400, 'Enter a 10-digit mobile number, or leave it empty');
  if ((await Waiting.countDocuments({ restaurant: req.restaurantId, status: OPEN, createdAt: today() })) >= 200) return fail(res, 400, 'The waiting list is full');
  await Waiting.create({ restaurant: req.restaurantId, name, people, phone: mobile });
  tell(req);
  res.status(201).json({ success: true });
}

// PATCH /api/waiting/:id { status: called | seated | left }
async function update(req, res) {
  const { status } = req.body || {};
  if (!['called', 'seated', 'left'].includes(status)) return fail(res, 400, 'Bad status');
  const w = await Waiting.findOneAndUpdate({ _id: req.params.id, restaurant: req.restaurantId, status: OPEN }, { status, ...(status === 'called' && { calledAt: new Date() }) }).catch(() => null);
  if (!w) return fail(res, 404, 'Already off the waiting list');
  tell(req);
  res.json({ success: true });
}

module.exports = { list, add, update };
