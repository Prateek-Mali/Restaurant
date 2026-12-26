const express = require('express');
const { startDates, getPurchaseOrders, createPurchaseOrder, receivePurchaseOrder, cancelPurchaseOrder, getIngredients, createIngredient, updateIngredient, addStock, wasteStock, getHistory, deleteIngredient } = require('../controllers/ingredientController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect, restrictTo('admin'));
router.get('/', getIngredients);
router.get('/history', getHistory);
router.get('/purchase-orders', getPurchaseOrders);
router.post('/purchase-orders', createPurchaseOrder);
router.patch('/purchase-orders/:id/receive', receivePurchaseOrder);
router.patch('/purchase-orders/:id/cancel', cancelPurchaseOrder);
router.post('/start-dates', startDates);
router.post('/', createIngredient);
router.put('/:id', updateIngredient);
router.patch('/:id/add', addStock);
router.patch('/:id/waste', wasteStock);
router.delete('/:id', deleteIngredient);

module.exports = router;
