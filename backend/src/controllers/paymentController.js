const Order = require('../models/Order');
const Restaurant = require('../models/Restaurant');
const { zoneOf } = require('../utils/businessDay');
const { dateFilter, SOLD_AT } = require('../utils/dateFilter');

const PAID = { $sum: { $subtract: ['$totalAmount', { $ifNull: ['$discount', 0] }] } }; // what customers really paid

// GET /api/payments/revenue — admin only
async function getRevenueSummary(req, res) {
  const { dayEndsAt } = await Restaurant.findById(req.restaurantId).select('dayEndsAt');
  const matchStage = { restaurant: req.restaurantId, status: 'paid', ...dateFilter({ ...req.query, by: 'sold' }) };

  const [totalsResult, revenueByDate, topItems] = await Promise.all([
    Order.aggregate([
      { $match: matchStage },
      { $group: { _id: null, totalRevenue: PAID, orderCount: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: SOLD_AT, timezone: zoneOf(dayEndsAt) } },
          revenue: PAID,
          orderCount: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Order.aggregate([
      { $match: matchStage },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.menuItem',
          name: { $first: '$items.name' },
          quantitySold: { $sum: '$items.quantity' },
          revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
        },
      },
      { $sort: { quantitySold: -1 } },
      { $limit: 10 },
    ]),
  ]);

  res.json({
    success: true,
    totalRevenue: totalsResult[0]?.totalRevenue || 0,
    orderCount: totalsResult[0]?.orderCount || 0,
    revenueByDate,
    topSellingItems: topItems,
  });
}

module.exports = { getRevenueSummary };
