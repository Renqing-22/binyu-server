const express = require('express');
const router = express.Router();
const db = require('../config/db');

// 获取所有动物（带分类信息）
router.get('/', async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      keyword,
      protection_level,
      category,
      region
    } = req.query;

    let sql = `SELECT * FROM animals WHERE status = 1`;
    const params = [];

    // 关键词搜索
    if (keyword) {
      sql += ` AND name LIKE ?`;
      params.push(`%${keyword}%`);
    }

    // 按保护等级筛选（极危CR/濒危EN/易危VU/近危NT）
    if (protection_level) {
      sql += ` AND protection_level LIKE ?`;
      params.push(`%${protection_level}%`);
    }

    // 按种类筛选（哺乳类/鸟类/爬行类/两栖类/鱼类）
    if (category && category !== 'mammal' && category !== 'bird' && category !== 'reptile' && category !== 'amphibian' && category !== 'fish') {
      sql += ` AND category = ?`;
      params.push(category);
    } else if (category) {
      const categoryMap = {
        'mammal': '哺乳类',
        'bird': '鸟类',
        'reptile': '爬行类',
        'amphibian': '两栖类',
        'fish': '鱼类'
      };
      const dbCategory = categoryMap[category] || category;
      sql += ` AND category = ?`;
      params.push(dbCategory);
    }

    // 地域筛选（使用新的 region 字段精确匹配）
    if (region && region !== '全部') {
      sql += ` AND region = ?`;
      params.push(region);
    }

    // 获取总数
    let countSql = `SELECT COUNT(*) as total FROM animals WHERE status = 1`;
    const countParams = [];
    if (keyword) {
      countSql += ` AND name LIKE ?`;
      countParams.push(`%${keyword}%`);
    }
    if (protection_level) {
      countSql += ` AND protection_level LIKE ?`;
      countParams.push(`%${protection_level}%`);
    }
    if (category) {
      const categoryMap = {
        'mammal': '哺乳类',
        'bird': '鸟类',
        'reptile': '爬行类',
        'amphibian': '两栖类',
        'fish': '鱼类'
      };
      const dbCategory = categoryMap[category] || category;
      if (dbCategory !== 'mammal' && dbCategory !== 'bird' && dbCategory !== 'reptile' && dbCategory !== 'amphibian' && dbCategory !== 'fish') {
        countSql += ` AND category = ?`;
        countParams.push(dbCategory);
      }
    }
    if (region && region !== '全部') {
      countSql += ` AND region = ?`;
      countParams.push(region);
    }
    const [countResult] = await db.query(countSql, countParams);

    sql += ` ORDER BY view_count DESC LIMIT ? OFFSET ?`;
    params.push(parseInt(limit), (parseInt(page) - 1) * parseInt(limit));

    const [rows] = await db.query(sql, params);

    // 补全图片URL为完整地址
    const BASE_URL = 'http://127.0.0.1:3000';
    const processedRows = rows.map(row => {
      if (row.image_url && !row.image_url.startsWith('http')) {
        row.image_url = BASE_URL + row.image_url;
      }
      return row;
    });

    res.json({
      code: 200,
      data: processedRows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: countResult[0].total
      }
    });
  } catch (err) {
    console.error('获取动物列表失败:', err);
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 获取轮播图数据（用于科普页Banner）
router.get('/banner', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT * FROM banner WHERE status = 1 ORDER BY sort_order ASC
    `);
    res.json({ code: 200, data: rows });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 获取地区列表 - 从 area 表读取
router.get('/regions', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT name, code, map_image, location, description
      FROM area
      WHERE status = 1
      ORDER BY id ASC
    `);

    // 补全图片URL为完整地址
    const BASE_URL = 'http://127.0.0.1:3000';
    const data = rows.map(row => {
      if (row.map_image && !row.map_image.startsWith('http')) {
        row.map_image = BASE_URL + row.map_image;
      }
      return row;
    });

    res.json({ code: 200, data });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 获取单个动物详情
router.get('/:id', async (req, res) => {
  try {
    console.log('请求动物详情, id:', req.params.id);
    const [rows] = await db.query(
      `SELECT * FROM animals WHERE id = ? AND status = 1`,
      [req.params.id]
    );

    console.log('查询结果行数:', rows.length);
    if (rows.length === 0) {
      return res.status(404).json({ code: 404, message: '动物不存在' });
    }

    const animal = rows[0];

    // 更新浏览次数
    await db.query(`UPDATE animals SET view_count = view_count + 1 WHERE id = ?`, [req.params.id]);

    // 处理图片URL：补全为完整地址
    const BASE_URL = 'http://127.0.0.1:3000';
    if (animal.image_url && !animal.image_url.startsWith('http')) {
      animal.image_url = BASE_URL + animal.image_url;
    }

    // 处理图片JSON
    if (animal.images && typeof animal.images === 'string') {
      try {
        animal.images = JSON.parse(animal.images);
      } catch (e) {
        animal.images = [];
      }
    } else if (!animal.images) {
      animal.images = [];
    }
    // 补全 images 数组中的相对路径
    if (Array.isArray(animal.images)) {
      animal.images = animal.images.map(img =>
        img && !img.startsWith('http') ? BASE_URL + img : img
      );
    }

    res.json({ code: 200, data: animal });
  } catch (err) {
    console.error('获取动物详情失败:', err);
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 新增动物
router.post('/', async (req, res) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const {
      name, scientific_name, latin_name, alias, origin, population,
      features, habitat, diet, reproduction, threats, protection_measures,
      image_url, gallery_urls, video_url,
      level_ids, category_ids, group_ids
    } = req.body;

    // 插入动物主表
    const [result] = await connection.query(`
      INSERT INTO animals (
        name, scientific_name, latin_name, alias, origin, population,
        features, habitat, diet, reproduction, threats, protection_measures,
        image_url, gallery_urls, video_url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      name, scientific_name, latin_name, alias, origin, population,
      features, habitat, diet, reproduction, threats, protection_measures,
      image_url, gallery_urls ? JSON.stringify(gallery_urls) : null, video_url
    ]);

    const animalId = result.insertId;

    // 插入保护等级关联
    if (level_ids && level_ids.length) {
      for (const levelId of level_ids) {
        await connection.query(`INSERT INTO animal_conservation (animal_id, level_id) VALUES (?, ?)`, [animalId, levelId]);
      }
    }

    // 插入种类关联
    if (category_ids && category_ids.length) {
      for (const categoryId of category_ids) {
        await connection.query(`INSERT INTO animal_category_rel (animal_id, category_id) VALUES (?, ?)`, [animalId, categoryId]);
      }
    }

    // 插入联盟小组关联
    if (group_ids && group_ids.length) {
      for (const groupId of group_ids) {
        await connection.query(`INSERT INTO animal_alliance_rel (animal_id, group_id) VALUES (?, ?)`, [animalId, groupId]);
      }
    }

    await connection.commit();
    res.json({ code: 200, message: '添加成功', id: animalId });
  } catch (err) {
    await connection.rollback();
    console.error(err);
    res.status(500).json({ code: 500, message: err.message });
  } finally {
    connection.release();
  }
});

// 更新动物
router.put('/:id', async (req, res) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const animalId = req.params.id;
    const {
      name, scientific_name, latin_name, alias, origin, population,
      features, habitat, diet, reproduction, threats, protection_measures,
      image_url, gallery_urls, video_url, status,
      level_ids, category_ids, group_ids
    } = req.body;

    // 更新主表
    await connection.query(`
      UPDATE animals SET
        name = ?, scientific_name = ?, latin_name = ?, alias = ?, origin = ?, population = ?,
        features = ?, habitat = ?, diet = ?, reproduction = ?, threats = ?, protection_measures = ?,
        image_url = ?, gallery_urls = ?, video_url = ?, status = ?
      WHERE id = ?
    `, [
      name, scientific_name, latin_name, alias, origin, population,
      features, habitat, diet, reproduction, threats, protection_measures,
      image_url, gallery_urls ? JSON.stringify(gallery_urls) : null, video_url,
      status || 1, animalId
    ]);

    // 删除旧关联
    await connection.query(`DELETE FROM animal_conservation WHERE animal_id = ?`, [animalId]);
    await connection.query(`DELETE FROM animal_category_rel WHERE animal_id = ?`, [animalId]);
    await connection.query(`DELETE FROM animal_alliance_rel WHERE animal_id = ?`, [animalId]);

    // 重新插入关联
    if (level_ids && level_ids.length) {
      for (const levelId of level_ids) {
        await connection.query(`INSERT INTO animal_conservation (animal_id, level_id) VALUES (?, ?)`, [animalId, levelId]);
      }
    }
    if (category_ids && category_ids.length) {
      for (const categoryId of category_ids) {
        await connection.query(`INSERT INTO animal_category_rel (animal_id, category_id) VALUES (?, ?)`, [animalId, categoryId]);
      }
    }
    if (group_ids && group_ids.length) {
      for (const groupId of group_ids) {
        await connection.query(`INSERT INTO animal_alliance_rel (animal_id, group_id) VALUES (?, ?)`, [animalId, groupId]);
      }
    }

    await connection.commit();
    res.json({ code: 200, message: '更新成功' });
  } catch (err) {
    await connection.rollback();
    console.error(err);
    res.status(500).json({ code: 500, message: err.message });
  } finally {
    connection.release();
  }
});

// 删除动物（软删除）
router.delete('/:id', async (req, res) => {
  try {
    await db.query(`UPDATE animals SET status = 0 WHERE id = ?`, [req.params.id]);
    res.json({ code: 200, message: '删除成功' });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 按保护等级筛选
router.get('/by-conservation/:levelId', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT a.* FROM animals a
      INNER JOIN animal_conservation ac ON a.id = ac.animal_id
      WHERE ac.level_id = ? AND a.status = 1
    `, [req.params.levelId]);
    res.json({ code: 200, data: rows });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 按种类筛选
router.get('/by-category/:categoryId', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT a.* FROM animals a
      INNER JOIN animal_category_rel acr ON a.id = acr.animal_id
      WHERE acr.category_id = ? AND a.status = 1
    `, [req.params.categoryId]);
    res.json({ code: 200, data: rows });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

module.exports = router;