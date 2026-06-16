const db = require('../utils/dbHelper');

/**
 * 获取轮播图列表
 * 筛选条件：status=1（启用状态）
 * 排序：按sort_order升序
 */
async function getBannerList(req, res) {
  try {
    const sql = `
      SELECT 
        id,
        image_url,
        sort_order,
        status,
        created_at
      FROM banner 
      WHERE status = 1 
      ORDER BY sort_order ASC
    `;

    const banners = await db.query(sql);

    res.json({
      code: 200,
      message: '获取成功',
      data: banners
    });
  } catch (error) {
    console.error('获取轮播图失败:', error);
    res.status(500).json({
      code: 500,
      message: '服务器错误',
      error: error.message
    });
  }
}

module.exports = {
  getBannerList
};