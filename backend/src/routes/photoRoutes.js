const express = require('express');
const { addPhoto, getPhoto } = require('../controllers/photoController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/:id', getPhoto);
router.post('/', protect, restrictTo('admin'), express.raw({ type: 'image/*', limit: '1mb' }), addPhoto);

module.exports = router;
