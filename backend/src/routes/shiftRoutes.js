const express = require('express');
const { getOn, setOn, getMine, start, stop, list, add, update, remove } = require('../controllers/shiftController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(protect, restrictTo('admin', 'chef', 'waiter', 'cashier'));
router.get('/me', getMine);
router.post('/start', start);
router.post('/stop', stop);

router.use(restrictTo('admin'));
router.get('/on', getOn);
router.patch('/on', setOn);
router.get('/', list);
router.post('/', add);
router.patch('/:id', update);
router.delete('/:id', remove);

module.exports = router;
