const express = require('express');
const router = express.Router();
const db = require('../config/db');

// 获取完整的侧边栏分类数据（用于小程序端）
router.get('/full', async (req, res) => {
  try {
    // 获取保护等级
    const [conservation] = await db.query(`
      SELECT id, level_name as name, level_code as code, level_desc as description 
      FROM conservation_levels WHERE status = 1 ORDER BY sort_order
    `);

    // 获取种类
    const [categories] = await db.query(`
      SELECT id, category_name as name, category_icon as icon, category_desc as description 
      FROM animal_categories WHERE status = 1 ORDER BY sort_order
    `);

    // 获取联盟小组（按类型分组）
    const [allianceGroups] = await db.query(`
      SELECT id, group_type, group_name as name, group_icon as icon, description 
      FROM alliance_groups WHERE status = 1 ORDER BY group_type, sort_order
    `);

    const alliance = {
      species: { name: '濒危动物种类', items: [] },
      region: { name: '地域', items: [] },
      form: { name: '科普形式', items: [] },
      cooperation: { name: '合作性质', items: [] }
    };

    for (const group of allianceGroups) {
      if (alliance[group.group_type]) {
        alliance[group.group_type].items.push(group);
      }
    }

    res.json({
      code: 200,
      data: {
        conservation,
        categories,
        alliance
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 获取侧边栏菜单配置
router.get('/menus', async (req, res) => {
  try {
    const [rows] = await db.query(`SELECT * FROM sidebar_menus WHERE status = 1 ORDER BY sort_order`);
    res.json({ code: 200, data: rows });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

module.exports = router;