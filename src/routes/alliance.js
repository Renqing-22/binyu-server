const express = require('express');
const router = express.Router();
const db = require('../config/db');

// 获取所有种类
router.get('/', async (req, res) => {
  try {
    const [rows] = await db.query(`SELECT * FROM animal_categories WHERE status = 1 ORDER BY sort_order`);

    // 获取每个种类下的动物数量
    for (let row of rows) {
      const [count] = await db.query(`
        SELECT COUNT(*) as count FROM animal_category_rel WHERE category_id = ?
      `, [row.id]);
      row.animal_count = count[0].count;
    }

    res.json({ code: 200, data: rows });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 新增种类
router.post('/', async (req, res) => {
  const { category_name, category_icon, category_desc, sort_order } = req.body;
  try {
    const [result] = await db.query(
      `INSERT INTO animal_categories (category_name, category_icon, category_desc, sort_order) VALUES (?, ?, ?, ?)`,
      [category_name, category_icon, category_desc, sort_order || 0]
    );
    res.json({ code: 200, message: '添加成功', id: result.insertId });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 更新种类
router.put('/:id', async (req, res) => {
  const { category_name, category_icon, category_desc, sort_order, status } = req.body;
  try {
    await db.query(
      `UPDATE animal_categories SET category_name = ?, category_icon = ?, category_desc = ?, sort_order = ?, status = ? WHERE id = ?`,
      [category_name, category_icon, category_desc, sort_order, status, req.params.id]
    );
    res.json({ code: 200, message: '更新成功' });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 删除种类
router.delete('/:id', async (req, res) => {
  try {
    await db.query(`DELETE FROM animal_categories WHERE id = ?`, [req.params.id]);
    res.json({ code: 200, message: '删除成功' });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

module.exports = router;