// routes/cart.js - 购物车路由
const express = require('express');
const router = express.Router();
const db = require('../utils/dbHelper');

// 获取购物车列表
router.get('/list', async (req, res) => {
  try {
    const userId = req.query.user_id || 1; // 默认用户1，实际应从token获取
    const sql = `
      SELECT 
        c.id as cart_id,
        c.course_id,
        c.selected,
        c.created_at,
        co.title,
        co.cover,
        co.price,
        co.instructor,
        co.instructor_avatar,
        COUNT(ch.id) as chapter_count,
        COALESCE(SUM(ch.view_count), 0) as total_views
      FROM cart c
      JOIN courses co ON c.course_id = co.id
      LEFT JOIN chapter ch ON ch.course_id = co.id AND ch.status = 1
      WHERE c.user_id = ?
      GROUP BY c.id, c.course_id, c.selected, c.created_at, co.title, co.cover, co.price, co.instructor, co.instructor_avatar
      ORDER BY c.created_at DESC
    `;
    const items = await db.query(sql, [userId]);
    res.json({ code: 200, data: items });
  } catch (error) {
    console.error('获取购物车失败:', error);
    res.status(500).json({ code: 500, message: '获取购物车失败' });
  }
});

// 添加到购物车
router.post('/add', async (req, res) => {
  try {
    const { user_id = 1, course_id } = req.body;
    if (!course_id) {
      return res.status(400).json({ code: 400, message: '缺少课程ID' });
    }
    // 检查是否已存在
    const exists = await db.query(
      'SELECT id FROM cart WHERE user_id = ? AND course_id = ?',
      [user_id, course_id]
    );
    if (exists.length > 0) {
      return res.json({ code: 200, message: '该课程已在购物车中', data: { exists: true } });
    }
    await db.execute(
      'INSERT INTO cart (user_id, course_id, selected) VALUES (?, ?, 1)',
      [user_id, course_id]
    );
    res.json({ code: 200, message: '添加成功' });
  } catch (error) {
    console.error('添加购物车失败:', error);
    res.status(500).json({ code: 500, message: '添加失败' });
  }
});

// 更新选中状态
router.put('/select/:cart_id', async (req, res) => {
  try {
    const { cart_id } = req.params;
    const { selected } = req.body;
    await db.execute(
      'UPDATE cart SET selected = ? WHERE id = ?',
      [selected ? 1 : 0, cart_id]
    );
    res.json({ code: 200, message: '更新成功' });
  } catch (error) {
    console.error('更新选中状态失败:', error);
    res.status(500).json({ code: 500, message: '更新失败' });
  }
});

// 全选/取消全选
router.put('/selectAll', async (req, res) => {
  try {
    const { user_id = 1, selected } = req.body;
    await db.execute(
      'UPDATE cart SET selected = ? WHERE user_id = ?',
      [selected ? 1 : 0, user_id]
    );
    res.json({ code: 200, message: '更新成功' });
  } catch (error) {
    console.error('全选失败:', error);
    res.status(500).json({ code: 500, message: '更新失败' });
  }
});

// 删除购物车项
router.delete('/remove/:cart_id', async (req, res) => {
  try {
    const { cart_id } = req.params;
    await db.execute('DELETE FROM cart WHERE id = ?', [cart_id]);
    res.json({ code: 200, message: '删除成功' });
  } catch (error) {
    console.error('删除失败:', error);
    res.status(500).json({ code: 500, message: '删除失败' });
  }
});

// 结算
router.post('/checkout', async (req, res) => {
  try {
    const { user_id = 1 } = req.body;
    const connection = await db.beginTransaction();
    try {
      // 获取选中的购物车项
      const items = await connection.execute(
        'SELECT course_id FROM cart WHERE user_id = ? AND selected = 1',
        [user_id]
      );
      const rows = items[0];
      if (rows.length === 0) {
        await db.rollback(connection);
        return res.status(400).json({ code: 400, message: '未选择任何课程' });
      }
      // 添加到用户已购买课程
      for (const item of rows) {
        await connection.execute(
          'INSERT IGNORE INTO user_courses (user_id, course_id) VALUES (?, ?)',
          [user_id, item.course_id]
        );
      }
      // 删除购物车中已结算项
      await connection.execute(
        'DELETE FROM cart WHERE user_id = ? AND selected = 1',
        [user_id]
      );
      await db.commit(connection);
      res.json({ code: 200, message: '结算成功' });
    } catch (err) {
      await db.rollback(connection);
      throw err;
    }
  } catch (error) {
    console.error('结算失败:', error);
    res.status(500).json({ code: 500, message: '结算失败' });
  }
});

// 批量删除购物车项
router.post('/batchRemove', async (req, res) => {
  try {
    const { cart_ids = [] } = req.body;
    if (!cart_ids.length) {
      return res.json({ code: 400, message: '请选择要删除的课程' });
    }
    const placeholders = cart_ids.map(() => '?').join(',');
    await db.execute(
      `DELETE FROM cart WHERE id IN (${placeholders})`,
      cart_ids
    );
    res.json({ code: 200, message: '删除成功' });
  } catch (error) {
    console.error('批量删除失败:', error);
    res.status(500).json({ code: 500, message: '删除失败' });
  }
});

// 清空购物车
router.post('/clear', async (req, res) => {
  try {
    const { user_id = 1 } = req.body;
    await db.execute('DELETE FROM cart WHERE user_id = ?', [user_id]);
    res.json({ code: 200, message: '已清空购物车' });
  } catch (error) {
    console.error('清空购物车失败:', error);
    res.status(500).json({ code: 500, message: '清空失败' });
  }
});

// 获取购物车数量
router.get('/count', async (req, res) => {
  try {
    const userId = req.query.user_id || 1;
    const result = await db.query(
      'SELECT COUNT(*) as count FROM cart WHERE user_id = ?',
      [userId]
    );
    res.json({ code: 200, data: { count: result[0].count } });
  } catch (error) {
    console.error('获取购物车数量失败:', error);
    res.status(500).json({ code: 500, message: '获取失败' });
  }
});

// 获取用户已购买课程列表
router.get('/myCourses', async (req, res) => {
  try {
    const userId = req.query.user_id;
    if (!userId) {
      return res.status(401).json({ code: 401, message: '未登录，请先登录' });
    }
    const sql = `
      SELECT 
        co.id,
        co.title,
        co.cover,
        co.description,
        co.instructor,
        co.instructor_avatar,
        co.publish_time,
        COUNT(ch.id) as chapter_count,
        COALESCE(SUM(ch.view_count), 0) as total_views,
        uc.created_at as bought_at
      FROM user_courses uc
      JOIN courses co ON uc.course_id = co.id
      LEFT JOIN chapter ch ON ch.course_id = co.id AND ch.status = 1
      WHERE uc.user_id = ? AND co.status = 1
      GROUP BY co.id, co.title, co.cover, co.description, co.instructor, co.instructor_avatar, co.publish_time, uc.created_at
      ORDER BY uc.created_at DESC
    `;
    const items = await db.query(sql, [userId]);

    // 计算每个课程的学习进度
    for (const item of items) {
      const totalChapters = item.chapter_count || 0;
      if (totalChapters > 0) {
        const watchedResult = await db.query(
          `SELECT COUNT(DISTINCT ucv.chapter_id) as watched
           FROM user_chapter_views ucv
           JOIN chapter ch ON ch.id = ucv.chapter_id
           WHERE ucv.user_id = ? AND ch.course_id = ? AND ch.status = 1`,
          [userId, item.id]
        );
        const watched = watchedResult[0]?.watched || 0;
        item.progress = Math.round((watched / totalChapters) * 100);
      } else {
        item.progress = 0;
      }
    }

    res.json({ code: 200, data: items });
  } catch (error) {
    console.error('获取已购课程失败:', error);
    res.status(500).json({ code: 500, message: '获取已购课程失败' });
  }
});

// 删除用户已购买课程
router.delete('/myCourses/:course_id', async (req, res) => {
  try {
    const { course_id } = req.params;
    const userId = req.query.user_id;
    if (!userId) {
      return res.status(401).json({ code: 401, message: '未登录，请先登录' });
    }
    await db.execute(
      'DELETE FROM user_courses WHERE user_id = ? AND course_id = ?',
      [userId, course_id]
    );
    res.json({ code: 200, message: '删除成功' });
  } catch (error) {
    console.error('删除已购课程失败:', error);
    res.status(500).json({ code: 500, message: '删除失败' });
  }
});

// 检查用户是否已购买某课程
router.get('/checkPurchase', async (req, res) => {
  try {
    const { user_id = 1, course_id } = req.query;
    if (!course_id) {
      return res.status(400).json({ code: 400, message: '缺少课程ID' });
    }
    const result = await db.query(
      'SELECT id FROM user_courses WHERE user_id = ? AND course_id = ?',
      [user_id, course_id]
    );
    res.json({ code: 200, data: { isBought: result.length > 0 } });
  } catch (error) {
    console.error('检查购买状态失败:', error);
    res.status(500).json({ code: 500, message: '检查失败' });
  }
});

module.exports = router;
