const express = require('express');
const router = express.Router();
const db = require('../config/db');

// 获取用户的收藏动物列表（关联 animals 表获取完整信息）
router.get('/', async (req, res) => {
  try {
    const { user_id, page = 1, limit = 10 } = req.query;

    if (!user_id) {
      return res.json({ code: 400, message: '缺少用户ID' });
    }

    const offset = (Number(page) - 1) * Number(limit);

    // 查询总数
    const [countResult] = await db.query(
      `SELECT COUNT(*) AS total FROM animal_favorites WHERE user_id = ?`,
      [user_id]
    );
    const total = countResult[0].total;

    // 关联 animals 表查询收藏的动物详情
    const [rows] = await db.query(
      `SELECT a.*, f.created_at AS favorited_at
       FROM animal_favorites f
       INNER JOIN animals a ON a.id = f.animal_id
       WHERE f.user_id = ? AND a.status = 1
       ORDER BY f.created_at DESC
       LIMIT ? OFFSET ?`,
      [user_id, Number(limit), offset]
    );

    res.json({
      code: 200,
      message: '获取成功',
      data: rows,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total
      }
    });
  } catch (err) {
    console.error('获取收藏列表失败:', err);
    res.json({ code: 500, message: '服务器错误' });
  }
});

// 添加收藏
router.post('/add', async (req, res) => {
  try {
    const { user_id, animal_id } = req.body;

    if (!user_id || !animal_id) {
      return res.json({ code: 400, message: '缺少用户ID或动物ID' });
    }

    // 检查是否已收藏
    const [existing] = await db.query(
      `SELECT id FROM animal_favorites WHERE user_id = ? AND animal_id = ?`,
      [user_id, animal_id]
    );

    if (existing.length > 0) {
      return res.json({ code: 201, message: '已收藏', isFavorited: true });
    }

    await db.query(
      `INSERT INTO animal_favorites (user_id, animal_id) VALUES (?, ?)`,
      [user_id, animal_id]
    );

    res.json({ code: 200, message: '收藏成功', isFavorited: true });
  } catch (err) {
    console.error('添加收藏失败:', err);
    res.json({ code: 500, message: '服务器错误' });
  }
});

// 取消收藏
router.delete('/remove', async (req, res) => {
  try {
    const { user_id, animal_id } = req.body;

    if (!user_id || !animal_id) {
      return res.json({ code: 400, message: '缺少用户ID或动物ID' });
    }

    await db.query(
      `DELETE FROM animal_favorites WHERE user_id = ? AND animal_id = ?`,
      [user_id, animal_id]
    );

    res.json({ code: 200, message: '已取消收藏', isFavorited: false });
  } catch (err) {
    console.error('取消收藏失败:', err);
    res.json({ code: 500, message: '服务器错误' });
  }
});

// 检查某用户是否收藏了某动物
router.get('/check', async (req, res) => {
  try {
    const { user_id, animal_id } = req.query;

    if (!user_id || !animal_id) {
      return res.json({ code: 400, message: '缺少参数' });
    }

    const [rows] = await db.query(
      `SELECT id FROM animal_favorites WHERE user_id = ? AND animal_id = ?`,
      [user_id, animal_id]
    );

    res.json({
      code: 200,
      data: { isFavorited: rows.length > 0 }
    });
  } catch (err) {
    console.error('检查收藏状态失败:', err);
    res.json({ code: 500, message: '服务器错误' });
  }
});

module.exports = router;
