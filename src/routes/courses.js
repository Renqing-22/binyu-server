// routes/courses.js
const express = require('express');
const router = express.Router();
const db = require('../utils/dbHelper');
const coursesController = require('../controllers/coursesController');

// 获取课程列表（支持搜索和分页）
router.get('/list', async (req, res) => {
  try {
    const { keyword = '', page = 1, pageSize = 10 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(pageSize);
    const limit = parseInt(pageSize);

    let sql = `
      SELECT 
        c.id, 
        c.title, 
        c.cover, 
        c.description, 
        c.publish_time, 
        c.instructor, 
        c.instructor_avatar, 
        c.price, 
        c.is_hot, 
        c.status,
        COUNT(ch.id) as chapter_count,
        COALESCE(SUM(ch.view_count), 0) as total_views
      FROM courses c
      LEFT JOIN chapter ch ON ch.course_id = c.id AND ch.status = 1
      WHERE c.status = 1
    `;

    const params = [];

    if (keyword) {
      sql += ` AND (c.title LIKE ? OR c.description LIKE ? OR c.instructor LIKE ?)`;
      const likeKeyword = `%${keyword}%`;
      params.push(likeKeyword, likeKeyword, likeKeyword);
    }

    sql += ` GROUP BY c.id`;

    // 获取总数
    let countSql = `
      SELECT COUNT(*) as total FROM (
        SELECT c.id
        FROM courses c
        WHERE c.status = 1
    `;
    const countParams = [];
    if (keyword) {
      countSql += ` AND (c.title LIKE ? OR c.description LIKE ? OR c.instructor LIKE ?)`;
      countParams.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
    }
    countSql += ` ) as temp`;

    const countResult = await db.query(countSql, countParams);
    const total = countResult[0].total;

    // 获取分页数据
    sql += ` ORDER BY total_views DESC LIMIT ? OFFSET ?`;
    params.push(limit, offset);

    const rows = await db.query(sql, params);

    // 动态计算热门：查询全部课程，按总播放量降序取前3名
    const rankSql = `
      SELECT c2.id, COALESCE(SUM(ch2.view_count), 0) as total_views
      FROM courses c2
      LEFT JOIN chapter ch2 ON ch2.course_id = c2.id AND ch2.status = 1
      WHERE c2.status = 1
      GROUP BY c2.id
      ORDER BY total_views DESC
      LIMIT 3
    `;
    const topThree = await db.query(rankSql);
    const hotIds = new Set(topThree.map(r => r.id));
    rows.forEach(r => {
      r.is_hot = hotIds.has(r.id) ? 1 : 0;
    });

    res.json({
      code: 200,
      data: rows,
      total: total,
      message: '获取成功'
    });
  } catch (error) {
    console.error('查询课程失败:', error);
    res.status(500).json({
      code: 500,
      message: '服务器错误',
      error: error.message
    });
  }
});

// 获取热门课程（动态：按章节总播放量排名，取前3）
router.get('/hot', async (req, res) => {
  try {
    const sql = `
      SELECT 
        c.id, 
        c.title, 
        c.cover, 
        c.description, 
        c.instructor, 
        c.instructor_avatar,
        c.price, 
        1 as is_hot,
        COUNT(ch.id) as chapter_count,
        COALESCE(SUM(ch.view_count), 0) as total_views
      FROM courses c
      LEFT JOIN chapter ch ON ch.course_id = c.id AND ch.status = 1
      WHERE c.status = 1
      GROUP BY c.id
      ORDER BY total_views DESC
      LIMIT 3
    `;

    const rows = await db.query(sql);

    res.json({
      code: 200,
      data: rows,
      message: '获取成功'
    });
  } catch (error) {
    console.error('查询热门课程失败:', error);
    res.status(500).json({
      code: 500,
      message: '服务器错误'
    });
  }
});

// 获取课程详情
router.get('/detail/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const courseSql = `
      SELECT 
        id, title, cover, description, publish_time, 
        instructor, instructor_avatar, price, is_hot, status
      FROM courses 
      WHERE id = ? AND status = 1
    `;

    const courseResult = await db.query(courseSql, [id]);

    if (courseResult.length === 0) {
      return res.json({
        code: 404,
        message: '课程不存在'
      });
    }

    const course = courseResult[0];

    const chapterSql = `
      SELECT 
        id, course_id, chapter_num, title, video_url, view_count, status
      FROM chapter 
      WHERE course_id = ? AND status = 1
      ORDER BY chapter_num ASC
    `;

    const chapters = await db.query(chapterSql, [id]);

    // 计算总浏览量和章节数
    const totalViews = chapters.reduce((sum, ch) => sum + (ch.view_count || 0), 0);
    course.total_views = totalViews;
    course.chapter_count = chapters.length;

    // 动态计算热门标签：查询所有课程的总播放量，判断当前课程是否前3
    const allCoursesSql = `
      SELECT c2.id, COALESCE(SUM(ch2.view_count), 0) as total_views
      FROM courses c2
      LEFT JOIN chapter ch2 ON ch2.course_id = c2.id AND ch2.status = 1
      WHERE c2.status = 1
      GROUP BY c2.id
      ORDER BY total_views DESC
      LIMIT 3
    `;
    const topCourses = await db.query(allCoursesSql);
    course.is_hot = topCourses.some(tc => tc.id === course.id) ? 1 : 0;

    res.json({
      code: 200,
      data: {
        ...course,
        chapters: chapters
      },
      message: '获取成功'
    });
  } catch (error) {
    console.error('查询课程详情失败:', error);
    res.status(500).json({
      code: 500,
      message: '服务器错误'
    });
  }
});

// 获取推荐课程（按章节浏览量排序）
router.get('/recommend', coursesController.getRecommendCourses);

// 获取相关课程推荐（关键词模糊匹配）
router.get('/related', coursesController.getRelatedCourses);

// 章节播放量 +1（仅统计播放次数）
router.post('/chapter/:id/view', async (req, res) => {
  try {
    const { id } = req.params;
    await db.query('UPDATE chapter SET view_count = view_count + 1 WHERE id = ?', [id]);
    res.json({ code: 200, message: '播放量+1' });
  } catch (error) {
    console.error('更新章节播放量失败:', error);
    res.status(500).json({ code: 500, message: '服务器错误' });
  }
});

// 用户完成章节学习（视频播放完毕时调用，记录到user_chapter_views）
router.post('/chapter/:id/complete', async (req, res) => {
  try {
    const { id } = req.params;
    const { user_id } = req.body;
    if (!user_id) {
      return res.json({ code: 200, message: '未登录，跳过记录' });
    }
    await db.execute(
      'INSERT IGNORE INTO user_chapter_views (user_id, chapter_id) VALUES (?, ?)',
      [user_id, id]
    );
    res.json({ code: 200, message: '学习记录已保存' });
  } catch (error) {
    console.error('记录学习进度失败:', error);
    res.status(500).json({ code: 500, message: '服务器错误' });
  }
});

module.exports = router;
