const express = require('express');
const router = express.Router();
const bannerController = require('../controllers/bannerController');

// 获取轮播图列表
router.get('/list', bannerController.getBannerList);

module.exports = router;