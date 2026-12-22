const express = require('express');
const {
  getQrOrdering,
  setQrOrdering,
  createTable,
  getAllTables,
  getTableById,
  resolveTable,
  regenerateQR,
  setArea,
  deleteTable,
} = require('../controllers/tableController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/resolve/:tableId', resolveTable);
// Waiters list tables to open a table's menu and order on the customer's behalf.
router.get('/', protect, restrictTo('admin', 'waiter'), getAllTables);
router.get('/qr-ordering', protect, restrictTo('admin', 'waiter'), getQrOrdering);
router.patch('/qr-ordering', protect, restrictTo('admin', 'waiter'), setQrOrdering);

router.use(protect, restrictTo('admin'));

router.post('/', createTable);
router.get('/:id', getTableById);
router.patch('/:id/regenerate-qr', regenerateQR);
router.patch('/:id/area', setArea);
router.delete('/:id', deleteTable);

module.exports = router;
