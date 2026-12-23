const Order = require('../models/Order');

// GET /api/payments/revenue — admin only
async function getRevenueSummary(req, res) {
  const { startDate, endDate } = req.query;

  const matchStage = { restaurant: req.restaurantId, status: 'paid' };
  if (startDate || endDate) {
    matchStage.createdAt = {};
    if (startDate) matchStage.createdAt.$gte = new Date(startDate);
    if (endDate) matchStage.createdAt.$lte = new Date(endDate);
  }

  const [totalsResult, revenueByDate, topItems] = await Promise.all([
    Order.aggregate([
      { $match: matchStage },
      { $group: { _id: null, totalRevenue: { $sum: { $subtract: ['$totalAmount', { $ifNull: ['$discount', 0] }] } }, orderCount: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          revenue: { $sum: { $subtract: ['$totalAmount', { $ifNull: ['$discount', 0] }] } },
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
