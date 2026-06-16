const mysql = require('mysql2');

// 创建数据库连接池
const pool = mysql.createPool({
  host: 'localhost',      // 数据库主机
  port: 3306,             // 数据库端口（MySQL 默认端口）
  user: 'root',           // 数据库用户名
  password: 'root',     // 数据库密码，请修改为您的实际密码
  database: 'dangeranimal', // 数据库名
  charset: 'UTF8MB4',      // 明确指定字符集，避免 mysql2 在 Windows 上使用 iconv-lite 编码转换
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0
});

// 将连接池转换为Promise版本
const promisePool = pool.promise();

module.exports = promisePool;