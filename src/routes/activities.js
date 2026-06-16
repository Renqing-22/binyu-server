const express = require('express');
const router = express.Router();
const activitiesController = require('../controllers/activitiesController');

// 获取推荐活动（按热度排序：浏览量60% + 点赞量40%）
router.get('/recommend', activitiesController.getRecommendActivities);

// 获取活动详情
router.get('/detail/:id', activitiesController.getActivityDetail);

module.exports = router;