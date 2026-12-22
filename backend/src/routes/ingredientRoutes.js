const express = require('express');
const { getIngredients, createIngredient, updateIngredient, addStock, deleteIngredient } = require('../controllers/ingredientController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect, restrictTo('admin'));
router.get('/', getIngredients);
router.post('/', createIngredient);
router.put('/:id', updateIngredient);
router.patch('/:id/add', addStock);
router.delete('/:id', deleteIngredient);

module.exports = router;
