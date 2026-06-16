const express = require('express');
const router = express.Router();
const db = require('../config/db');

const BASE_URL = 'http://127.0.0.1:3000';

// 处理头像 URL
const DEFAULT_AVATAR = '/upload/user/moren.jpg';

function getAvatarUrl(avatar) {
  if (!avatar) return BASE_URL + DEFAULT_AVATAR;
  if (avatar.startsWith('http')) return avatar;
  return BASE_URL + avatar;
}

// 格式化时间
function formatTime(date) {
  if (!date) return '';
  const now = new Date();
  const diff = now - new Date(date);
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes}分钟前`;
  if (hours < 24) return `${hours}小时前`;
  if (days < 7) return `${days}天前`;
  return new Date(date).toLocaleDateString('zh-CN');
}

// 获取资讯评论列表
router.get('/:newsId', async (req, res) => {
  try {
    const newsId = req.params.newsId;
    const [rows] = await db.query(`
      SELECT
        c.id,
        c.user_id,
        c.content,
        c.created_at,
        u.nickname as user_name,
        u.avatar as user_avatar
      FROM news_comments c
      LEFT JOIN users u ON c.user_id = u.id
      WHERE c.news_id = ? AND c.status = 1
      ORDER BY c.created_at DESC
    `, [newsId]);

    const comments = rows.map(c => ({
      ...c,
      user_avatar: getAvatarUrl(c.user_avatar),
      time: formatTime(c.created_at)
    }));

    res.json({ code: 200, data: comments });
  } catch (err) {
    console.error('获取资讯评论失败:', err);
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 发表资讯评论
router.post('/', async (req, res) => {
  try {
    const { news_id, user_id, content } = req.body;
    if (!news_id || !user_id || !content || !content.trim()) {
      return res.status(400).json({ code: 400, message: '参数错误' });
    }

    const [result] = await db.query(
      `INSERT INTO news_comments (news_id, user_id, content, status, created_at)
       VALUES (?, ?, ?, 1, NOW())`,
      [news_id, user_id, content.trim()]
    );

    // 返回刚插入的评论（含用户信息）
    const [rows] = await db.query(`
      SELECT
        c.id,
        c.user_id,
        c.content,
        c.created_at,
        u.nickname as user_name,
        u.avatar as user_avatar
      FROM news_comments c
      LEFT JOIN users u ON c.user_id = u.id
      WHERE c.id = ?
    `, [result.insertId]);

    const comment = rows[0];
    comment.user_avatar = getAvatarUrl(comment.user_avatar);
    comment.time = formatTime(comment.created_at);

    res.json({ code: 200, message: '评论成功', data: comment });
  } catch (err) {
    console.error('发表评论失败:', err);
    res.status(500).json({ code: 500, message: err.message });
  }
});

module.exports = router;
