const db = require('../utils/dbHelper');

/**
 * 获取推荐课程
 * 计算规则：课程下所有章节的浏览次数（view_count）之和
 * 按浏览量总和降序排列，取前N个（默认2个）
 */
async function getRecommendCourses(req, res) {
  try {
    const limit = parseInt(req.query.limit) || 2;

    const sql = `
      SELECT 
        c.id,
        c.title,
        c.cover,
        c.description,
        c.instructor,
        c.instructor_avatar,
        c.price,
        c.is_hot,
        c.publish_time,
        COALESCE(SUM(ch.view_count), 0) AS total_views,
        COUNT(ch.id) AS chapter_count,
        GREATEST(1, FLOOR(DATEDIFF(NOW(), c.publish_time) / 7) + 1) AS week
      FROM courses c
      LEFT JOIN chapter ch ON c.id = ch.course_id AND ch.status = 1
      WHERE c.status = 1
      GROUP BY c.id, c.title, c.cover, c.description, c.instructor, 
               c.instructor_avatar, c.price, c.is_hot, c.publish_time
      ORDER BY total_views DESC
      LIMIT ?
    `;

    const courses = await db.query(sql, [limit]);

    // 处理封面图URL（如果为空则使用默认图片）
    const processedCourses = courses.map(course => ({
      ...course,
      cover: course.cover || 'https://picsum.photos/id/20/300/200',
      total_views: parseInt(course.total_views) || 0,
      chapter_count: parseInt(course.chapter_count) || 0
    }));

    res.json({
      code: 200,
      message: '获取成功',
      data: processedCourses
    });
  } catch (error) {
    console.error('获取推荐课程失败:', error);
    res.status(500).json({
      code: 500,
      message: '服务器错误',
      error: error.message
    });
  }
}

/**
 * 获取相关课程推荐（关键词模糊匹配）
 * 根据课程标题提取的关键词，匹配标题中包含任意关键词片段的其他课程
 */
async function getRelatedCourses(req, res) {
  try {
    const { keyword = '', exclude_id = 0, limit = 3 } = req.query;
    const limitNum = parseInt(limit) || 3;
    const excludeId = parseInt(exclude_id) || 0;

    const baseSql = `
      SELECT 
        c.id, c.title, c.cover, c.description,
        c.instructor, c.instructor_avatar, c.price,
        c.is_hot, c.publish_time,
        COALESCE(SUM(ch.view_count), 0) AS total_views,
        COUNT(ch.id) AS chapter_count
      FROM courses c
      LEFT JOIN chapter ch ON c.id = ch.course_id AND ch.status = 1
      WHERE c.status = 1 AND c.id != ?
    `;

    let courses = [];

    // 关键词模糊匹配：拆分为2字以上片段，多个 OR LIKE
    if (keyword) {
      const keywords = keyword.split(',').filter(k => k.length >= 2);
      if (keywords.length > 0) {
        const likeClauses = keywords.map(() => 'c.title LIKE ?').join(' OR ');
        const keywordParams = keywords.map(k => `%${k}%`);
        const sql = `${baseSql} AND (${likeClauses}) GROUP BY c.id ORDER BY total_views DESC LIMIT ?`;
        courses = await db.query(sql, [excludeId, ...keywordParams, limitNum]);
      }
    }

    const processedCourses = courses.map(course => ({
      ...course,
      cover: course.cover || 'https://picsum.photos/id/20/300/200',
      total_views: parseInt(course.total_views) || 0,
      chapter_count: parseInt(course.chapter_count) || 0
    }));

    res.json({ code: 200, message: '获取成功', data: processedCourses });
  } catch (error) {
    console.error('获取相关课程失败:', error);
    res.status(500).json({ code: 500, message: '服务器错误' });
  }
}

module.exports = {
  getRecommendCourses,
  getRelatedCourses
};