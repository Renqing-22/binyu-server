const express = require('express');
const router = express.Router();
const db = require('../config/db');

const BASE_URL = 'http://127.0.0.1:3000';
const DEFAULT_AVATAR = '/upload/user/moren.jpg';
const DEFAULT_USER_ID = 1; // 默认当前用户ID（后续接入登录后替换）

function getAvatarUrl(avatar) {
  if (!avatar) return BASE_URL + DEFAULT_AVATAR;
  if (avatar.startsWith('http')) return avatar;
  return BASE_URL + avatar;
}

function resolveImageUrl(url) {
  if (!url) return '';
  if (url.startsWith('http')) return url;
  return BASE_URL + url;
}

// 确保 post_likes 表存在
async function ensureLikesTable() {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS post_likes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL COMMENT '用户ID',
        post_id INT NOT NULL COMMENT '帖子ID',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uk_user_post (user_id, post_id),
        KEY idx_post_id (post_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='帖子点赞记录表'
    `);
  } catch (err) {
    console.error('创建 post_likes 表失败:', err);
  }
}

// 确保 post_shares 表存在
async function ensureSharesTable() {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS post_shares (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL COMMENT '用户ID',
        post_id INT NOT NULL COMMENT '帖子ID',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uk_user_post_share (user_id, post_id),
        KEY idx_post_id_share (post_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='帖子转发记录表'
    `);
  } catch (err) {
    console.error('创建 post_shares 表失败:', err);
  }
}

// 确保 comment_likes 表存在
async function ensureCommentLikesTable() {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS comment_likes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL COMMENT '用户ID',
        comment_id INT NOT NULL COMMENT '评论ID',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uk_user_comment (user_id, comment_id),
        KEY idx_comment_id (comment_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='评论点赞记录表'
    `);
  } catch (err) {
    console.error('创建 comment_likes 表失败:', err);
  }
}

// 启动时建表
ensureLikesTable();
ensureSharesTable();
ensureCommentLikesTable();

// 创建帖子
router.post('/', async (req, res) => {
  try {
    const userId = parseInt(req.body.user_id) || DEFAULT_USER_ID;
    const content = req.body.content;
    let images = req.body.images || [];

    if (!content || !content.trim()) {
      return res.json({ code: 400, message: '帖子内容不能为空' });
    }

    // 图片数组转为 JSON 字符串存储
    const imagesJson = Array.isArray(images) ? JSON.stringify(images) : JSON.stringify([]);

    const [result] = await db.query(
      `INSERT INTO post (user_id, content, images, like_count, comment_count, status, created_at)
       VALUES (?, ?, ?, 0, 0, 1, NOW())`,
      [userId, content.trim(), imagesJson]
    );

    // 查询刚创建的帖子（含用户信息）
    const [rows] = await db.query(`
      SELECT 
        p.id, p.user_id, p.content, p.images, p.like_count, p.comment_count,
        p.created_at, u.nickname as user_name, u.avatar as user_avatar
      FROM post p
      LEFT JOIN users u ON p.user_id = u.id
      WHERE p.id = ?
    `, [result.insertId]);

    const post = rows[0];
    let postImages = post.images;
    if (typeof postImages === 'string') {
      try { postImages = JSON.parse(postImages); } catch (e) { postImages = []; }
    }

    res.json({
      code: 200,
      message: '发布成功',
      data: {
        ...post,
        user_avatar: getAvatarUrl(post.user_avatar),
        images: (postImages || []).map(img => resolveImageUrl(img)),
        time: formatTime(post.created_at),
        is_liked: false,
        is_shared: false
      }
    });
  } catch (err) {
    console.error('创建帖子失败:', err);
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 获取动态列表
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 10, user_id, filter_user_id, keyword, date_from, date_to } = req.query;
    const userId = parseInt(user_id) || DEFAULT_USER_ID;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    // 构建 WHERE 条件
    let conditions = ['p.status = 1'];
    let queryParams = [];
    let countParams = [];

    // 按用户筛选
    if (filter_user_id) {
      const filterUserId = parseInt(filter_user_id);
      conditions.push('p.user_id = ?');
      queryParams.push(filterUserId);
      countParams.push(filterUserId);
    }

    // 关键字搜索（帖子内容）
    if (keyword && keyword.trim()) {
      conditions.push('p.content LIKE ?');
      queryParams.push(`%${keyword.trim()}%`);
      countParams.push(`%${keyword.trim()}%`);
    }

    // 日期范围筛选
    if (date_from) {
      conditions.push('p.created_at >= ?');
      queryParams.push(date_from + ' 00:00:00');
      countParams.push(date_from + ' 00:00:00');
    }
    if (date_to) {
      conditions.push('p.created_at <= ?');
      queryParams.push(date_to + ' 23:59:59');
      countParams.push(date_to + ' 23:59:59');
    }

    const whereClause = 'WHERE ' + conditions.join(' AND ');
    // 分页参数追加到最后
    const finalParams = [...queryParams, parseInt(limit), offset];

    // 查询动态列表，关联用户信息
    const [rows] = await db.query(`
      SELECT 
        p.id,
        p.user_id,
        p.content,
        p.images,
        p.like_count,
        (SELECT COUNT(*) FROM comments WHERE post_id = p.id AND status = 1) as comment_count,
        (SELECT COUNT(*) FROM post_shares WHERE post_id = p.id) as share_count,
        p.created_at,
        u.nickname as user_name,
        u.avatar as user_avatar
      FROM post p
      LEFT JOIN users u ON p.user_id = u.id
      ${whereClause}
      ORDER BY p.created_at DESC
      LIMIT ? OFFSET ?
    `, finalParams);

    // 获取总数
    const countSql = `SELECT COUNT(*) as total FROM post p ${whereClause}`;
    const [[{ total }]] = await db.query(countSql, queryParams);

    // 查询当前用户已点赞的帖子ID列表
    const postIds = rows.map(p => p.id);
    let likedPostIds = [];
    if (postIds.length > 0) {
      const [likeRows] = await db.query(
        `SELECT post_id FROM post_likes WHERE user_id = ? AND post_id IN (?)`,
        [userId, postIds]
      );
      likedPostIds = likeRows.map(r => r.post_id);
    }

    // 查询当前用户已转发的帖子ID列表
    let sharedPostIds = [];
    if (postIds.length > 0) {
      const [shareRows] = await db.query(
        `SELECT post_id FROM post_shares WHERE user_id = ? AND post_id IN (?)`,
        [userId, postIds]
      );
      sharedPostIds = shareRows.map(r => r.post_id);
    }

    // 处理图片JSON和格式化时间
    const posts = rows.map(p => {
      let images = p.images;
      if (typeof images === 'string') {
        try {
          images = JSON.parse(images);
        } catch (e) {
          images = [];
        }
      }
      return {
        ...p,
        user_avatar: getAvatarUrl(p.user_avatar),
        images: (images || []).map(img => resolveImageUrl(img)),
        time: formatTime(p.created_at),
        is_liked: likedPostIds.includes(p.id),
        is_shared: sharedPostIds.includes(p.id)
      };
    });

    res.json({
      code: 200,
      data: posts,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total
      }
    });
  } catch (err) {
    console.error('获取动态列表失败:', err);
    res.status(500).json({ code: 500, message: err.message });
  }
});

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

// 获取单条动态详情（含评论列表）
router.get('/:id', async (req, res) => {
  try {
    const postId = req.params.id;
    const userId = parseInt(req.query.user_id) || DEFAULT_USER_ID;

    // 查询动态详情 + 用户信息
    const [posts] = await db.query(`
      SELECT 
        p.id,
        p.user_id,
        p.content,
        p.images,
        p.like_count,
        (SELECT COUNT(*) FROM comments WHERE post_id = p.id AND status = 1) as comment_count,
        (SELECT COUNT(*) FROM post_shares WHERE post_id = p.id) as share_count,
        p.created_at,
        u.nickname as user_name,
        u.avatar as user_avatar
      FROM post p
      LEFT JOIN users u ON p.user_id = u.id
      WHERE p.id = ? AND p.status = 1
    `, [postId]);

    if (!posts.length) {
      return res.status(404).json({ code: 404, message: '动态不存在' });
    }

    let post = posts[0];

    // 处理图片JSON
    let images = post.images;
    if (typeof images === 'string') {
      try { images = JSON.parse(images); } catch (e) { images = []; }
    }
    post.images = (images || []).map(img => resolveImageUrl(img));
    post.user_avatar = getAvatarUrl(post.user_avatar);
    post.time = formatTime(post.created_at);

    // 查询当前用户是否已点赞
    const [likeRows] = await db.query(
      'SELECT id FROM post_likes WHERE user_id = ? AND post_id = ?',
      [userId, postId]
    );
    post.is_liked = likeRows.length > 0;

    // 查询当前用户是否已转发
    const [shareRows] = await db.query(
      'SELECT id FROM post_shares WHERE user_id = ? AND post_id = ?',
      [userId, postId]
    );
    post.is_shared = shareRows.length > 0;

    // 查询评论列表（按时间倒序，最新在上）
    const [comments] = await db.query(`
      SELECT 
        c.id,
        c.user_id,
        c.content,
        c.like_count,
        c.created_at,
        u.nickname as user_name,
        u.avatar as user_avatar
      FROM comments c
      LEFT JOIN users u ON c.user_id = u.id
      WHERE c.post_id = ? AND c.status = 1
      ORDER BY c.created_at DESC
    `, [postId]);

    // 查询当前用户已点赞的评论ID列表
    const commentIds = comments.map(c => c.id);
    let likedCommentIds = [];
    if (commentIds.length > 0) {
      const [clRows] = await db.query(
        `SELECT comment_id FROM comment_likes WHERE user_id = ? AND comment_id IN (?)`,
        [userId, commentIds]
      );
      likedCommentIds = clRows.map(r => r.comment_id);
    }

    const commentList = comments.map(c => ({
      ...c,
      user_avatar: getAvatarUrl(c.user_avatar),
      time: formatTime(c.created_at),
      is_liked: likedCommentIds.includes(c.id)
    }));

    res.json({
      code: 200,
      data: { ...post, comments: commentList }
    });
  } catch (err) {
    console.error('获取动态详情失败:', err);
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 点赞/取消点赞帖子
router.post('/:id/like', async (req, res) => {
  try {
    const postId = parseInt(req.params.id);
    const userId = parseInt(req.body.user_id) || DEFAULT_USER_ID;

    // 检查是否已点赞
    const [existing] = await db.query(
      'SELECT id FROM post_likes WHERE user_id = ? AND post_id = ?',
      [userId, postId]
    );

    let isLiked;
    if (existing.length > 0) {
      // 取消点赞
      await db.query('DELETE FROM post_likes WHERE user_id = ? AND post_id = ?', [userId, postId]);
      await db.query('UPDATE post SET like_count = GREATEST(like_count - 1, 0) WHERE id = ?', [postId]);
      isLiked = false;
    } else {
      // 点赞
      await db.query('INSERT INTO post_likes (user_id, post_id) VALUES (?, ?)', [userId, postId]);
      await db.query('UPDATE post SET like_count = like_count + 1 WHERE id = ?', [postId]);
      isLiked = true;
    }

    // 获取最新的点赞数
    const [[{ like_count }]] = await db.query('SELECT like_count FROM post WHERE id = ?', [postId]);

    res.json({
      code: 200,
      data: { is_liked: isLiked, like_count }
    });
  } catch (err) {
    console.error('点赞操作失败:', err);
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 转发/取消转发帖子
router.post('/:id/share', async (req, res) => {
  try {
    const postId = parseInt(req.params.id);
    const userId = parseInt(req.body.user_id) || DEFAULT_USER_ID;

    // 检查是否已转发
    const [existing] = await db.query(
      'SELECT id FROM post_shares WHERE user_id = ? AND post_id = ?',
      [userId, postId]
    );

    let isShared;
    if (existing.length > 0) {
      // 取消转发
      await db.query('DELETE FROM post_shares WHERE user_id = ? AND post_id = ?', [userId, postId]);
      isShared = false;
    } else {
      // 转发
      await db.query('INSERT INTO post_shares (user_id, post_id) VALUES (?, ?)', [userId, postId]);
      isShared = true;
    }

    // 获取最新的转发数
    const [[shareResult]] = await db.query(
      'SELECT COUNT(*) as share_count FROM post_shares WHERE post_id = ?',
      [postId]
    );

    res.json({
      code: 200,
      data: {
        is_shared: isShared,
        share_count: shareResult.share_count,
        message: isShared ? '转发成功' : '已取消转发'
      }
    });
  } catch (err) {
    console.error('转发操作失败:', err);
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 发表评论
router.post('/:id/comment', async (req, res) => {
  try {
    const postId = parseInt(req.params.id);
    const userId = parseInt(req.body.user_id) || DEFAULT_USER_ID;
    const content = req.body.content;

    if (!content || !content.trim()) {
      return res.json({ code: 400, message: '评论内容不能为空' });
    }

    // 插入评论
    const [result] = await db.query(
      `INSERT INTO comments (post_id, user_id, content, status, created_at)
       VALUES (?, ?, ?, 1, NOW())`,
      [postId, userId, content.trim()]
    );

    // 更新帖子评论数（与数据库实际数量保持一致）
    const [[{ count }]] = await db.query(
      'SELECT COUNT(*) as count FROM comments WHERE post_id = ? AND status = 1',
      [postId]
    );
    await db.query('UPDATE post SET comment_count = ? WHERE id = ?', [count, postId]);

    // 查询刚插入的评论（含用户信息）
    const [rows] = await db.query(`
      SELECT c.id, c.user_id, c.content, c.created_at,
             u.nickname as user_name, u.avatar as user_avatar
      FROM comments c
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

// 评论点赞/取消点赞
router.post('/:id/comments/:commentId/like', async (req, res) => {
  try {
    const postId = parseInt(req.params.id);
    const commentId = parseInt(req.params.commentId);
    const userId = parseInt(req.body.user_id) || DEFAULT_USER_ID;

    // 检查是否已点赞
    const [existing] = await db.query(
      'SELECT id FROM comment_likes WHERE user_id = ? AND comment_id = ?',
      [userId, commentId]
    );

    let isLiked;
    if (existing.length > 0) {
      // 取消点赞
      await db.query('DELETE FROM comment_likes WHERE user_id = ? AND comment_id = ?', [userId, commentId]);
      await db.query('UPDATE comments SET like_count = GREATEST(like_count - 1, 0) WHERE id = ?', [commentId]);
      isLiked = false;
    } else {
      // 点赞
      await db.query('INSERT INTO comment_likes (user_id, comment_id) VALUES (?, ?)', [userId, commentId]);
      await db.query('UPDATE comments SET like_count = like_count + 1 WHERE id = ?', [commentId]);
      isLiked = true;
    }

    // 获取最新的点赞数
    const [[{ like_count }]] = await db.query('SELECT like_count FROM comments WHERE id = ?', [commentId]);

    res.json({
      code: 200,
      data: { is_liked: isLiked, like_count }
    });
  } catch (err) {
    console.error('评论点赞操作失败:', err);
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 编辑帖子
router.put('/:id', async (req, res) => {
  try {
    const postId = parseInt(req.params.id);
    const userId = parseInt(req.body.user_id) || DEFAULT_USER_ID;
    const content = req.body.content;
    let images = req.body.images || [];

    // 检查帖子是否存在且属于当前用户
    const [posts] = await db.query('SELECT id, user_id FROM post WHERE id = ? AND status = 1', [postId]);
    if (!posts.length) {
      return res.status(404).json({ code: 404, message: '帖子不存在' });
    }
    if (posts[0].user_id !== userId) {
      return res.status(403).json({ code: 403, message: '无权编辑此帖子' });
    }

    if (!content || !content.trim()) {
      return res.json({ code: 400, message: '帖子内容不能为空' });
    }

    const imagesJson = Array.isArray(images) ? JSON.stringify(images) : JSON.stringify([]);

    await db.query(
      'UPDATE post SET content = ?, images = ? WHERE id = ?',
      [content.trim(), imagesJson, postId]
    );

    // 查询更新后的帖子
    const [rows] = await db.query(`
      SELECT 
        p.id, p.user_id, p.content, p.images, p.like_count, p.comment_count,
        p.created_at, u.nickname as user_name, u.avatar as user_avatar
      FROM post p
      LEFT JOIN users u ON p.user_id = u.id
      WHERE p.id = ?
    `, [postId]);

    const post = rows[0];
    let postImages = post.images;
    if (typeof postImages === 'string') {
      try { postImages = JSON.parse(postImages); } catch (e) { postImages = []; }
    }

    res.json({
      code: 200,
      message: '更新成功',
      data: {
        ...post,
        user_avatar: getAvatarUrl(post.user_avatar),
        images: (postImages || []).map(img => resolveImageUrl(img)),
        time: formatTime(post.created_at)
      }
    });
  } catch (err) {
    console.error('编辑帖子失败:', err);
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 删除帖子（软删除）
router.delete('/:id', async (req, res) => {
  try {
    const postId = parseInt(req.params.id);
    const userId = parseInt(req.body.user_id) || DEFAULT_USER_ID;

    // 检查帖子是否存在且属于当前用户
    const [posts] = await db.query('SELECT id, user_id FROM post WHERE id = ? AND status = 1', [postId]);
    if (!posts.length) {
      return res.status(404).json({ code: 404, message: '帖子不存在' });
    }
    if (posts[0].user_id !== userId) {
      return res.status(403).json({ code: 403, message: '无权删除此帖子' });
    }

    await db.query('UPDATE post SET status = 0 WHERE id = ?', [postId]);

    res.json({
      code: 200,
      message: '删除成功'
    });
  } catch (err) {
    console.error('删除帖子失败:', err);
    res.status(500).json({ code: 500, message: err.message });
  }
});

module.exports = router;
