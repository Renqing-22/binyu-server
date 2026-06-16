const pool = require('../config/db');

/**
 * 执行SQL查询
 * @param {string} sql SQL语句
 * @param {Array} params 参数数组
 * @returns {Promise} 查询结果
 */
async function query(sql, params = []) {
  try {
    const [rows] = await pool.execute(sql, params);
    return rows;
  } catch (error) {
    console.error('数据库查询错误:', error);
    throw error;
  }
}

/**
 * 执行SQL查询（不返回结果）
 * @param {string} sql SQL语句
 * @param {Array} params 参数数组
 * @returns {Promise} 执行结果
 */
async function execute(sql, params = []) {
  try {
    const [result] = await pool.execute(sql, params);
    return result;
  } catch (error) {
    console.error('数据库执行错误:', error);
    throw error;
  }
}

/**
 * 开启事务
 */
async function beginTransaction() {
  const connection = await pool.getConnection();
  await connection.beginTransaction();
  return connection;
}

/**
 * 提交事务
 * @param {Object} connection 数据库连接
 */
async function commit(connection) {
  await connection.commit();
  connection.release();
}

/**
 * 回滚事务
 * @param {Object} connection 数据库连接
 */
async function rollback(connection) {
  await connection.rollback();
  connection.release();
}

module.exports = {
  query,
  execute,
  beginTransaction,
  commit,
  rollback
};