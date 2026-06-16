const db = require('../utils/dbHelper');

/**
 * 获取推荐活动
 * 热度计算规则：浏览量 * 0.6 + 点赞量 * 0.4
 * 按热度降序排列，取前N个（默认3个）
 * 
 * 注意：这里使用news表作为活动表（因为结构中news表包含view_count和like_count）
 * 如果您有独立的activities表，请相应修改SQL
 */
async function getRecommendActivities(req, res) {
  try {
    const limit = parseInt(req.query.limit) || 3;

    // 注意：这里使用news表，如果实际有activities表请修改
    // 热度计算：浏览量*0.6 + 点赞量*0.4
    const sql = `
      SELECT 
        id,
        title,
        cover,
        content AS description,
        view_count,
        like_count,
        status,
        (view_count * 0.6 + like_count * 0.4) AS hot_score
      FROM news
      WHERE status = 1
      ORDER BY hot_score DESC
      LIMIT ?
    `;

    const activities = await db.query(sql, [limit]);

    // 处理数据格式
    const processedActivities = activities.map(activity => ({
      id: activity.id,
      title: activity.title,
      description: activity.description ? activity.description.substring(0, 100) : '暂无描述',
      cover: activity.cover || 'https://picsum.photos/id/29/300/200',
      view_count: parseInt(activity.view_count) || 0,
      like_count: parseInt(activity.like_count) || 0,
      hot_score: parseFloat(activity.hot_score).toFixed(2)
    }));

    res.json({
      code: 200,
      message: '获取成功',
      data: processedActivities
    });
  } catch (error) {
    console.error('获取推荐活动失败:', error);
    res.status(500).json({
      code: 500,
      message: '服务器错误',
      error: error.message
    });
  }
}

/**
 * 获取活动详情
 */
async function getActivityDetail(req, res) {
  try {
    const { id } = req.params;

    // 注意：这里使用news表
    const sql = `
      SELECT 
        id,
        title,
        cover,
        content,
        view_count,
        like_count,
        create_time,
        status
      FROM news
      WHERE id = ? AND status = 1
    `;

    const activities = await db.query(sql, [id]);

    if (activities.length === 0) {
      return res.status(404).json({
        code: 404,
        message: '活动不存在'
      });
    }

    // 增加浏览次数
    const updateSql = `
      UPDATE news 
      SET view_count = view_count + 1 
      WHERE id = ?
    `;
    await db.execute(updateSql, [id]);

    res.json({
      code: 200,
      message: '获取成功',
      data: activities[0]
    });
  } catch (error) {
    console.error('获取活动详情失败:', error);
    res.status(500).json({
      code: 500,
      message: '服务器错误',
      error: error.message
    });
  }
}

module.exports = {
  getRecommendActivities,
  getActivityDetail
};