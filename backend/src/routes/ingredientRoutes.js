const express = require('express');
const { getIngredients, createIngredient, updateIngredient, addStock, wasteStock, getHistory, deleteIngredient } = require('../controllers/ingredientController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect, restrictTo('admin'));
router.get('/', getIngredients);
router.get('/history', getHistory);
router.post('/', createIngredient);
router.put('/:id', updateIngredient);
router.patch('/:id/add', addStock);
router.patch('/:id/waste', wasteStock);
router.delete('/:id', deleteIngredient);

module.exports = router;
