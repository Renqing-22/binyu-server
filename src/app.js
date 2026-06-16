// app.js
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
const coursesRouter = require('./routes/courses');
const bannerRouter = require('./routes/banner');
const activitiesRouter = require('./routes/activities');
const cartRouter = require('./routes/cart');

const animalsRouter = require('./routes/animals');
const conservationRouter = require('./routes/conservation');
const categoriesRouter = require('./routes/categories');
const allianceRouter = require('./routes/alliance');
const sidebarRouter = require('./routes/sidebar');
const uploadRouter = require('./routes/upload');
const postsRouter = require('./routes/posts');
const usersRouter = require('./routes/users');
const newsCommentsRouter = require('./routes/newsComments');
const feedbackRouter = require('./routes/feedback');
const favoritesRouter = require('./routes/favorites');

const app = express();
const PORT = 3000;

// CORS 配置
app.use(cors({ origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'], allowedHeaders: ['Content-Type', 'Authorization'] }));

// Body 解析
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));

// 静态资源
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, 'public')));

// 请求日志中间件（调试用）
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.originalUrl} - ${res.statusCode} - ${Date.now() - start}ms`);
  });
  next();
});

// 路由配置
app.use('/api/courses', coursesRouter);
app.use('/api/banner', bannerRouter);
app.use('/api/activities', activitiesRouter);
app.use('/api/cart', cartRouter);
// API路由
app.use('/api/animals', animalsRouter);
app.use('/api/conservation', conservationRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/alliance', allianceRouter);
app.use('/api/sidebar', sidebarRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/posts', postsRouter);
app.use('/api/users', usersRouter);
app.use('/api/news/comments', newsCommentsRouter);
app.use('/api/feedback', feedbackRouter);
app.use('/api/favorites', favoritesRouter);
// 根路径测试
app.get('/', (req, res) => {
  res.json({
    code: 200,
    message: '服务器运行正常',
    timestamp: new Date().toISOString(),
    apis: {
      courses: '/api/courses/list',
      hotCourses: '/api/courses/hot',
      test: '/api/courses/test'
    }
  });
});

// 404 处理
app.use((req, res) => {
  res.status(404).json({
    code: 404,
    message: '接口不存在'
  });
});

// 错误处理
app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  res.status(500).json({
    code: 500,
    message: '服务器内部错误',
    error: err.message
  });
});

// 启动服务器
app.listen(PORT, '0.0.0.0', () => {
  console.log('=================================');
  console.log('服务器启动成功！');
  console.log(`监听端口: ${PORT}`);
  console.log(`本地访问: http://localhost:${PORT}`);
  console.log(`局域网访问: http://0.0.0.0:${PORT}`);
  console.log(`课程列表: http://localhost:${PORT}/api/courses/list`);
  console.log(`测试连接: http://localhost:${PORT}/api/courses/test`);
  console.log('=================================');
});