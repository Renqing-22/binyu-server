const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const https = require('https');
const db = require('../config/db');

const WX_CONFIG = {
  appid: 'wxb94ac9a8a8a3d9d5',
  secret: '993319bb3ae9bb2fc23828cd1279c3e3'
};


const BASE_URL = 'http://127.0.0.1:3000';

// 拼接完整头像 URL
const DEFAULT_AVATAR = '/upload/user/moren.jpg';

function getAvatarUrl(avatar) {
  if (!avatar) return BASE_URL + DEFAULT_AVATAR;
  if (avatar.startsWith('http')) return avatar;
  return BASE_URL + avatar;
}

// MD5 加密函数
function md5(str) {
  return crypto.createHash('md5').update(str).digest('hex');
}

// 用户注册
router.post('/register', async (req, res) => {
  try {
    const { username, password, nickname, email, phone } = req.body;

    // 参数校验
    if (!username || !password) {
      return res.json({ code: 400, message: '用户名和密码不能为空' });
    }
    if (password.length < 6) {
      return res.json({ code: 400, message: '密码长度至少6位' });
    }

    // 检查用户名是否已存在
    const [existing] = await db.query(
      'SELECT id FROM users WHERE username = ?',
      [username]
    );
    if (existing.length > 0) {
      return res.json({ code: 400, message: '用户名已被注册' });
    }

    // 检查邮箱是否已被使用
    if (email) {
      const [emailExist] = await db.query(
        'SELECT id FROM users WHERE email = ?',
        [email]
      );
      if (emailExist.length > 0) {
        return res.json({ code: 400, message: '邮箱已被注册' });
      }
    }

    // 检查手机号是否已被使用
    if (phone) {
      const [phoneExist] = await db.query(
        'SELECT id FROM users WHERE phone = ?',
        [phone]
      );
      if (phoneExist.length > 0) {
        return res.json({ code: 400, message: '手机号已被注册' });
      }
    }

    // 加密密码
    const hashedPwd = md5(password);

    // 插入新用户
    const [result] = await db.query(
      `INSERT INTO users (username, password, nickname, email, phone, avatar, bio, gender, status)
       VALUES (?, ?, ?, ?, ?, ?, '热爱自然，保护动物', 0, 1)`,
      [username, hashedPwd, nickname || username, email || null, phone || null, DEFAULT_AVATAR]
    );

    const newUser = {
      id: result.insertId,
      username,
      nickname: nickname || username,
      email: email || '',
      phone: phone || '',
      avatar: getAvatarUrl(DEFAULT_AVATAR),
      bio: '热爱自然，保护动物',
      gender: 0
    };

    res.json({ code: 200, message: '注册成功', data: newUser });
  } catch (err) {
    console.error('注册失败:', err);
    res.status(500).json({ code: 500, message: '注册失败，请稍后重试' });
  }
});

// 用户登录
router.post('/login', async (req, res) => {
  try {
    const { account, password } = req.body;

    if (!account || !password) {
      return res.json({ code: 400, message: '请填写完整信息' });
    }

    // 支持用户名、邮箱、手机号三种方式登录
    const [rows] = await db.query(
      `SELECT id, username, password, nickname, avatar, email, phone, bio, gender, status
       FROM users
       WHERE (username = ? OR email = ? OR phone = ?) AND status = 1
       LIMIT 1`,
      [account, account, account]
    );

    if (rows.length === 0) {
      return res.json({ code: 400, message: '账号不存在或已被禁用' });
    }

    const user = rows[0];
    const hashedPwd = md5(password);

    if (user.password !== hashedPwd) {
      return res.json({ code: 400, message: '密码错误' });
    }

    // 返回用户信息（不包含密码）
    const userInfo = {
      id: user.id,
      username: user.username,
      nickname: user.nickname || user.username,
      avatar: getAvatarUrl(user.avatar),
      email: user.email || '',
      phone: user.phone || '',
      bio: user.bio || '热爱自然，保护动物',
      gender: user.gender || 0
    };

    res.json({ code: 200, message: '登录成功', data: userInfo });
  } catch (err) {
    console.error('登录失败:', err);
    res.status(500).json({ code: 500, message: '登录失败，请稍后重试' });
  }
});

// 获取用户详情
router.get('/:id', async (req, res) => {
  try {
    const userId = req.params.id;
    const [rows] = await db.query(
      `SELECT id, username, nickname, avatar, email, phone, bio, gender, birthday, status, created_at
       FROM users WHERE id = ? AND status = 1 LIMIT 1`,
      [userId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ code: 404, message: '用户不存在' });
    }
    const user = rows[0];
    delete user.password;
    user.avatar = getAvatarUrl(user.avatar);
    res.json({ code: 200, data: user });
  } catch (err) {
    console.error('获取用户信息失败:', err);
    res.status(500).json({ code: 500, message: '获取用户信息失败' });
  }
});

// 更新用户资料
router.put('/:id', async (req, res) => {
  try {
    const userId = req.params.id;
    const { username, nickname, avatar, bio, gender, birthday, phone, email } = req.body;

    // 检查用户是否存在
    const [exist] = await db.query('SELECT id FROM users WHERE id = ?', [userId]);
    if (exist.length === 0) {
      return res.status(404).json({ code: 404, message: '用户不存在' });
    }

    // 唯一性校验：用户名
    if (username !== undefined) {
      const [dupName] = await db.query(
        'SELECT id FROM users WHERE username = ? AND id != ?',
        [username, userId]
      );
      if (dupName.length > 0) {
        return res.json({ code: 400, message: '用户名已被使用' });
      }
    }

    // 唯一性校验：邮箱
    if (email !== undefined && email !== '') {
      const [dupEmail] = await db.query(
        'SELECT id FROM users WHERE email = ? AND id != ?',
        [email, userId]
      );
      if (dupEmail.length > 0) {
        return res.json({ code: 400, message: '邮箱已被使用' });
      }
    }

    // 唯一性校验：手机号
    if (phone !== undefined && phone !== '') {
      const [dupPhone] = await db.query(
        'SELECT id FROM users WHERE phone = ? AND id != ?',
        [phone, userId]
      );
      if (dupPhone.length > 0) {
        return res.json({ code: 400, message: '手机号已被使用' });
      }
    }

    const fields = [];
    const values = [];
    if (username !== undefined) { fields.push('username = ?'); values.push(username); }
    if (nickname !== undefined) { fields.push('nickname = ?'); values.push(nickname); }
    if (avatar !== undefined) { fields.push('avatar = ?'); values.push(avatar); }
    if (bio !== undefined) { fields.push('bio = ?'); values.push(bio); }
    if (gender !== undefined) { fields.push('gender = ?'); values.push(gender); }
    if (birthday !== undefined) { fields.push('birthday = ?'); values.push(birthday); }
    if (phone !== undefined) { fields.push('phone = ?'); values.push(phone); }
    if (email !== undefined) { fields.push('email = ?'); values.push(email); }

    if (fields.length === 0) {
      return res.json({ code: 400, message: '没有可更新的字段' });
    }

    values.push(userId);
    await db.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);

    // 返回更新后的用户信息
    const [rows] = await db.query(
      `SELECT id, username, nickname, avatar, email, phone, bio, gender, birthday, status, created_at
       FROM users WHERE id = ? LIMIT 1`,
      [userId]
    );

    rows[0].avatar = getAvatarUrl(rows[0].avatar);
    res.json({ code: 200, message: '更新成功', data: rows[0] });
  } catch (err) {
    console.error('更新用户信息失败:', err);
    res.status(500).json({ code: 500, message: '更新失败' });
  }
});

// 获取好友列表
router.get('/friends', async (req, res) => {
  try {
    // 获取所有正常状态的用户作为好友
    const [rows] = await db.query(`
      SELECT 
        id,
        nickname as name,
        avatar,
        bio
      FROM users
      WHERE status = 1
      ORDER BY created_at DESC
      LIMIT 20
    `);

    res.json({
      code: 200,
      data: rows.map(r => ({ ...r, avatar: getAvatarUrl(r.avatar) }))
    });
  } catch (err) {
    console.error('获取好友列表失败:', err);
    res.status(500).json({ code: 500, message: err.message });
  }
});

// 验证码存储（内存中，重启后清除）
const codeStore = new Map();

// 发送验证码
router.post('/sendCode', async (req, res) => {
  try {
    const { phone, type } = req.body;
    console.log(`[sendCode] 收到请求 body:`, req.body);
    if (!phone) {
      console.log('[sendCode] 手机号为空，返回 400');
      return res.json({ code: 400, message: '手机号不能为空' });
    }

    // 登录场景：检查手机号是否已注册
    if (type === 'login') {
      const [users] = await db.query('SELECT id FROM users WHERE phone = ? AND status = 1', [phone]);
      if (users.length === 0) {
        return res.json({ code: 400, message: '该手机号未注册，请先注册' });
      }
    }

    // 注册场景：检查手机号是否已被注册
    if (type === 'register') {
      const [users] = await db.query('SELECT id FROM users WHERE phone = ?', [phone]);
      if (users.length > 0) {
        return res.json({ code: 400, message: '该手机号已注册，请直接登录' });
      }
    }

    // 重置密码场景：检查手机号是否已绑定账号
    if (type === 'resetPassword') {
      const [users] = await db.query('SELECT id FROM users WHERE phone = ? AND status = 1', [phone]);
      if (users.length === 0) {
        return res.json({ code: 400, message: '该手机号未绑定账号' });
      }
    }

    // 生成6位随机验证码
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    console.log(`[验证码] 手机号: ${phone}, 验证码: ${code}`);

    // 存储验证码，有效期5分钟
    codeStore.set(phone, code);
    setTimeout(() => codeStore.delete(phone), 5 * 60 * 1000);

    console.log('[sendCode] 准备返回 200 响应');
    res.json({ code: 200, message: '验证码已发送' });
    console.log('[sendCode] 200 响应已发送');
  } catch (err) {
    console.error('发送验证码失败:', err);
    res.status(500).json({ code: 500, message: '发送失败' });
  }
});

// 验证码登录
router.post('/codeLogin', async (req, res) => {
  try {
    const { phone, code } = req.body;
    if (!phone || !code) {
      return res.json({ code: 400, message: '参数错误' });
    }

    // 验证验证码
    const storedCode = codeStore.get(phone);
    if (!storedCode || storedCode !== code.toString()) {
      return res.json({ code: 400, message: '验证码错误或已过期' });
    }

    // 验证通过，清除验证码
    codeStore.delete(phone);

    // 查找用户
    const [rows] = await db.query(
      `SELECT id, username, password, nickname, avatar, email, phone, bio, gender, status
       FROM users WHERE phone = ? AND status = 1 LIMIT 1`,
      [phone]
    );

    if (rows.length === 0) {
      return res.json({ code: 400, message: '该手机号未注册，请先注册' });
    }

    const user = rows[0];
    const userInfo = {
      id: user.id,
      username: user.username,
      nickname: user.nickname || user.username,
      avatar: getAvatarUrl(user.avatar),
      email: user.email || '',
      phone: user.phone || '',
      bio: user.bio || '热爱自然，保护动物',
      gender: user.gender || 0
    };

    res.json({ code: 200, message: '登录成功', data: userInfo });
  } catch (err) {
    console.error('验证码登录失败:', err);
    res.status(500).json({ code: 500, message: '登录失败' });
  }
});

// 请求微信接口获取 openid
function requestWxSession(code) {
  return new Promise((resolve, reject) => {
    const url = `https://api.weixin.qq.com/sns/jscode2session?appid=${WX_CONFIG.appid}&secret=${WX_CONFIG.secret}&js_code=${code}&grant_type=authorization_code`;
    https.get(url, (resp) => {
      let data = '';
      resp.on('data', (chunk) => { data += chunk; });
      resp.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve(json);
        } catch (e) {
          reject(new Error('解析微信响应失败'));
        }
      });
    }).on('error', (err) => {
      reject(err);
    });
  });
}

// 微信登录
router.post('/wxLogin', async (req, res) => {
  try {
    const { code } = req.body;
    if (!code) {
      return res.json({ code: 400, message: '缺少授权码' });
    }

    if (!WX_CONFIG.appid || !WX_CONFIG.secret) {
      console.warn('[微信登录] 未配置 AppID 和 AppSecret');
      return res.json({ code: 400, message: '后端未配置微信 AppID 和 AppSecret，请在 binyu-server/src/routes/users.js 中配置 WX_CONFIG 或使用环境变量' });
    }

    console.log('[微信登录] code:', code);
    const wxRes = await requestWxSession(code);
    console.log('[微信登录] 微信响应:', wxRes);

    if (wxRes.errcode) {
      return res.json({ code: 400, message: `微信接口错误: ${wxRes.errmsg}` });
    }

    const openid = wxRes.openid;
    if (!openid) {
      return res.json({ code: 400, message: '获取微信 openid 失败' });
    }

    // 根据 openid 查找用户
    const [rows] = await db.query(
      `SELECT id, username, nickname, avatar, email, phone, bio, gender, status, wx_openid
       FROM users WHERE wx_openid = ? LIMIT 1`,
      [openid]
    );

    let user;
    if (rows.length > 0) {
      user = rows[0];
      if (user.status !== 1) {
        return res.json({ code: 400, message: '账号已被禁用' });
      }
    } else {
      // 自动注册新用户
      const randomStr = Math.random().toString(36).slice(2, 8);
      const username = `wx_${randomStr}`;
      const nickname = `微信用户${Math.floor(Math.random() * 10000)}`;
      const defaultPassword = md5('wx123456');

      const [result] = await db.query(
        `INSERT INTO users (username, password, nickname, avatar, wx_openid, status, created_at)
         VALUES (?, ?, ?, ?, ?, 1, NOW())`,
        [username, defaultPassword, nickname, DEFAULT_AVATAR, openid]
      );

      user = {
        id: result.insertId,
        username,
        nickname,
        avatar: '',
        email: '',
        phone: '',
        bio: '热爱自然，保护动物',
        gender: 0,
        wx_openid: openid
      };
      console.log('[微信登录] 自动注册用户:', user.id, username);
    }

    const userInfo = {
      id: user.id,
      username: user.username,
      nickname: user.nickname || user.username,
      avatar: getAvatarUrl(user.avatar),
      email: user.email || '',
      phone: user.phone || '',
      bio: user.bio || '热爱自然，保护动物',
      gender: user.gender || 0
    };

    res.json({ code: 200, message: '登录成功', data: userInfo });
  } catch (err) {
    console.error('微信登录失败:', err);
    if (err.message && err.message.includes('wx_openid')) {
      return res.json({ code: 500, message: '数据库缺少 wx_openid 字段，请执行 SQL: ALTER TABLE users ADD COLUMN wx_openid VARCHAR(100) DEFAULT NULL COMMENT "微信openid";' });
    }
    res.status(500).json({ code: 500, message: '微信登录失败' });
  }
});

// 修改/设置密码（需验证码）
router.post('/updatePassword', async (req, res) => {
  try {
    const { userId, code, newPassword } = req.body;

    if (!userId || !code || !newPassword) {
      return res.json({ code: 400, message: '参数不完整' });
    }

    if (newPassword.length < 6) {
      return res.json({ code: 400, message: '密码长度至少6位' });
    }

    // 获取用户信息（含手机号）
    const [users] = await db.query(
      'SELECT id, phone FROM users WHERE id = ? AND status = 1 LIMIT 1',
      [userId]
    );

    if (users.length === 0) {
      return res.json({ code: 400, message: '用户不存在' });
    }

    const user = users[0];
    if (!user.phone) {
      return res.json({ code: 400, message: '用户未绑定手机号' });
    }

    // 验证验证码
    const storedCode = codeStore.get(user.phone);
    if (!storedCode || storedCode !== code.toString()) {
      return res.json({ code: 400, message: '验证码错误或已过期' });
    }

    // 验证通过，清除验证码
    codeStore.delete(user.phone);

    // 加密并更新密码
    const hashedPwd = md5(newPassword);
    await db.query('UPDATE users SET password = ? WHERE id = ?', [hashedPwd, userId]);

    res.json({ code: 200, message: '密码修改成功' });
  } catch (err) {
    console.error('修改密码失败:', err);
    res.status(500).json({ code: 500, message: '修改密码失败，请稍后重试' });
  }
});

module.exports = router;
