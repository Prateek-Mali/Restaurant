const Photo = require('../models/Photo');
const MenuItem = require('../models/MenuItem');
const Restaurant = require('../models/Restaurant');
const { httpError } = require('../utils/tenant');

const DAY = 24 * 60 * 60 * 1000;
const LINK = /^\/api\/photos\/([0-9a-f]{24})$/;

// What the file really is, from its first bytes (the sender's own label can lie).
function imageType(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

// Deletes this restaurant's photos that nothing uses any more. A day old at least, so a photo
// just picked in an open form is safe.
async function removeUnused(restaurant) {
  const links = [...(await MenuItem.distinct('imageUrl', { imageUrl: LINK })), ...(await Restaurant.distinct('logoUrl', { logoUrl: LINK }))];
  await Photo.deleteMany({ restaurant, createdAt: { $lt: new Date(Date.now() - DAY) }, _id: { $nin: links.map((l) => l.match(LINK)[1]) } });
}

// POST /api/photos — admin. The body is the picture itself. Gives back the link to save on the dish.
async function addPhoto(req, res) {
  const type = Buffer.isBuffer(req.body) && imageType(req.body);
  if (!type) throw httpError(400, 'This is not a photo. Please pick a JPG, PNG or WebP picture.');
  await removeUnused(req.restaurantId);
  if ((await Photo.countDocuments({ restaurant: req.restaurantId })) >= 500) throw httpError(400, 'You already have 500 photos. Remove some dish photos first.');
  const photo = await Photo.create({ restaurant: req.restaurantId, type, data: req.body });
  res.status(201).json({ success: true, url: `/api/photos/${photo._id}` });
}

// GET /api/photos/:id — public, like the menu it is shown on. A photo never changes, so phones keep it.
async function getPhoto(req, res) {
  const photo = await Photo.findById(req.params.id);
  if (!photo) throw httpError(404, 'Photo not found');
  res.set({ 'Content-Type': photo.type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
  res.end(photo.data);
}

module.exports = { addPhoto, getPhoto };
