const express = require('express');
const router = express.Router();
const db = require('../config/db');

// 获取所有保护等级
router.get('/', async (req, res) => {
  try {
    const [rows] = await db.query(`SELECT * FROM conservation_levels WHERE status = 1 ORDER BY sort_order`);
    res.json({ code: 200, data: rows });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 新增保护等级
router.post('/', async (req, res) => {
  const { level_name, level_code, level_desc, sort_order } = req.body;
  try {
    const [result] = await db.query(
      `INSERT INTO conservation_levels (level_name, level_code, level_desc, sort_order) VALUES (?, ?, ?, ?)`,
      [level_name, level_code, level_desc, sort_order || 0]
    );
    res.json({ code: 200, message: '添加成功', id: result.insertId });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 更新保护等级
router.put('/:id', async (req, res) => {
  const { level_name, level_code, level_desc, sort_order, status } = req.body;
  try {
    await db.query(
      `UPDATE conservation_levels SET level_name = ?, level_code = ?, level_desc = ?, sort_order = ?, status = ? WHERE id = ?`,
      [level_name, level_code, level_desc, sort_order, status, req.params.id]
    );
    res.json({ code: 200, message: '更新成功' });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 删除保护等级
router.delete('/:id', async (req, res) => {
  try {
    await db.query(`DELETE FROM conservation_levels WHERE id = ?`, [req.params.id]);
    res.json({ code: 200, message: '删除成功' });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

module.exports = router;