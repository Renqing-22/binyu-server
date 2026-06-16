const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const router = express.Router();

// 确保上传目录存在
const uploadDir = './uploads';
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, unique + path.extname(file.originalname));
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|gif|mp4|webm/;
  const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
  const mimetype = allowedTypes.test(file.mimetype);
  
  if (mimetype && extname) {
    cb(null, true);
  } else {
    cb(new Error('只支持图片和视频文件'));
  }
};

const upload = multer({ 
  storage, 
  fileFilter,
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB限制
});

// 单文件上传
router.post('/single', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ code: 400, message: '没有上传文件' });
  }
  const fileUrl = `http://127.0.0.1:3000/uploads/${req.file.filename}`;
  res.json({ code: 200, url: fileUrl, filename: req.file.filename });
});

// 多文件上传
router.post('/multiple', upload.array('files', 10), (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ code: 400, message: '没有上传文件' });
  }
  const urls = req.files.map(file => `http://127.0.0.1:3000/uploads/${file.filename}`);
  res.json({ code: 200, urls, files: req.files.map(f => ({ url: `http://127.0.0.1:3000/uploads/${f.filename}`, filename: f.filename })) });
});

module.exports = router;