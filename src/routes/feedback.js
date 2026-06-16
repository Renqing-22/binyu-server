const express = require('express');
const router = express.Router();
const db = require('../config/db');

// 确保 feedback 表存在
async function ensureFeedbackTable() {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS feedback (
        id INT AUTO_INCREMENT PRIMARY KEY COMMENT '反馈ID',
        user_id INT DEFAULT NULL COMMENT '用户ID（未登录可为空）',
        type VARCHAR(32) NOT NULL COMMENT '反馈类型：bug-功能异常, suggestion-功能建议, content-内容错误, other-其他',
        content TEXT NOT NULL COMMENT '反馈内容',
        contact VARCHAR(128) DEFAULT NULL COMMENT '联系方式（选填）',
        images JSON DEFAULT NULL COMMENT '上传图片URL数组',
        status TINYINT DEFAULT 0 COMMENT '处理状态：0-待处理, 1-处理中, 2-已处理',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '提交时间',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间'
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户意见反馈表'
    `);
    console.log('[feedback] 表检查通过');
  } catch (err) {
    console.error('[feedback] 建表失败:', err.message);
  }
}
ensureFeedbackTable();

// 提交反馈
router.post('/', async (req, res) => {
  try {
    const { user_id, type, content, contact, images } = req.body;

    if (!type || !content || !content.trim()) {
      return res.status(400).json({ code: 400, message: '反馈类型和内容不能为空' });
    }

    const validTypes = ['bug', 'suggestion', 'content', 'other'];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ code: 400, message: '无效的反馈类型' });
    }

    const uid = user_id ? parseInt(user_id) : null;
    const imgs = images && Array.isArray(images) ? JSON.stringify(images) : null;

    const [result] = await db.query(
      `INSERT INTO feedback (user_id, type, content, contact, images) VALUES (?, ?, ?, ?, ?)`,
      [uid, type, content.trim(), contact || null, imgs]
    );

    res.json({
      code: 200,
      message: '反馈提交成功',
      data: { id: result.insertId }
    });
  } catch (err) {
    console.error('[POST /feedback] 错误:', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
});

module.exports = router;
