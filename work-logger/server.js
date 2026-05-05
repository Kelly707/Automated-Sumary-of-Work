require('dotenv').config();
const express = require('express');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const helmet = require('helmet');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'change-this-to-a-random-string-in-production';
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || '';

// ─── Middleware ───
app.use(cors());
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ─── Database Setup ───
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data.db');
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    display_name TEXT NOT NULL,
    role TEXT DEFAULT 'user',
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    category_id TEXT NOT NULL,
    text TEXT NOT NULL,
    client TEXT DEFAULT '',
    date TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS templates (
    user_id INTEGER PRIMARY KEY,
    template_json TEXT NOT NULL,
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_entries_user_date ON entries(user_id, date);
`);

// ─── Default Template ───
const DEFAULT_TEMPLATE = [
  {
    id:"s1", title:"区域业务核心", note:"按业务维度分类",
    categories:[
      {id:"c1",name:"区域客户对接情况",hint:"侧重拜访记录与客户维护"},
      {id:"c2",name:"区域重大问题、重点项目、借测情况",hint:"侧重关键节点与资产流转"},
      {id:"c3",name:"区域客户需求收集情况",hint:"侧重产品反馈与优化建议"},
      {id:"c4",name:"区域市场信息相关",hint:"侧重宏观环境与动态"},
      {id:"c5",name:"竞品客户专项汇报",hint:"侧重存量替换与竞争态势"},
    ]
  },
  {
    id:"s2", title:"产品与技术动态",
    categories:[{id:"c6",name:"重点产品信息更新"}]
  },
  {
    id:"s3", title:"组织协作与内部管理",
    categories:[
      {id:"c7",name:"所承接的部门项目进展"},
      {id:"c8",name:"外部门相关工作",hint:"研发、市场等"},
    ]
  },
  {
    id:"s4", title:"资源请求与后续规划",
    categories:[
      {id:"c9",name:"所需支持"},
      {id:"c10",name:"区域工作计划",group:"下周工作规划"},
      {id:"c11",name:"部门项目规划",group:"下周工作规划"},
      {id:"c12",name:"其他事项",group:"下周工作规划"},
    ]
  },
];

// ─── Auth Middleware ───
function authRequired(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: '未登录' });
  }
  try {
    const token = header.slice(7);
    const payload = jwt.verify(token, JWT_SECRET);
    const user = db.prepare('SELECT id, username, display_name, role FROM users WHERE id = ?').get(payload.userId);
    if (!user) return res.status(401).json({ error: '用户不存在' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: '登录已过期，请重新登录' });
  }
}

// ═══════════════════════════════════════
// AUTH ROUTES
// ═══════════════════════════════════════

app.post('/api/auth/register', (req, res) => {
  const { username, password, displayName } = req.body;
  if (!username || !password || !displayName) {
    return res.status(400).json({ error: '请填写所有字段' });
  }
  if (username.length < 3 || username.length > 20) {
    return res.status(400).json({ error: '用户名需要3-20个字符' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: '密码至少6位' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) {
    return res.status(400).json({ error: '用户名已存在' });
  }

  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare('INSERT INTO users (username, password_hash, display_name) VALUES (?, ?, ?)').run(username, hash, displayName);

  // Create default template for new user
  db.prepare('INSERT INTO templates (user_id, template_json) VALUES (?, ?)').run(result.lastInsertRowid, JSON.stringify(DEFAULT_TEMPLATE));

  const token = jwt.sign({ userId: result.lastInsertRowid }, JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, user: { id: result.lastInsertRowid, username, displayName } });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: '请输入用户名和密码' });
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }

  const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, user: { id: user.id, username: user.username, displayName: user.display_name } });
});

app.get('/api/auth/me', authRequired, (req, res) => {
  res.json({ user: req.user });
});

// ═══════════════════════════════════════
// ENTRY ROUTES
// ═══════════════════════════════════════

app.get('/api/entries', authRequired, (req, res) => {
  const { from, to } = req.query;
  let entries;
  if (from && to) {
    entries = db.prepare('SELECT * FROM entries WHERE user_id = ? AND date >= ? AND date <= ? ORDER BY date DESC, created_at DESC').all(req.user.id, from, to);
  } else {
    entries = db.prepare('SELECT * FROM entries WHERE user_id = ? ORDER BY date DESC, created_at DESC').all(req.user.id);
  }
  res.json({ entries });
});

app.post('/api/entries', authRequired, (req, res) => {
  const { categoryId, text, client, date } = req.body;
  if (!categoryId || !text || !date) {
    return res.status(400).json({ error: '缺少必填字段' });
  }
  const result = db.prepare('INSERT INTO entries (user_id, category_id, text, client, date) VALUES (?, ?, ?, ?, ?)').run(req.user.id, categoryId, text, client || '', date);
  const entry = db.prepare('SELECT * FROM entries WHERE id = ?').get(result.lastInsertRowid);
  res.json({ entry });
});

app.put('/api/entries/:id', authRequired, (req, res) => {
  const { text, client } = req.body;
  const entry = db.prepare('SELECT * FROM entries WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!entry) return res.status(404).json({ error: '记录不存在' });

  db.prepare('UPDATE entries SET text = ?, client = ? WHERE id = ?').run(text || entry.text, client !== undefined ? client : entry.client, entry.id);
  const updated = db.prepare('SELECT * FROM entries WHERE id = ?').get(entry.id);
  res.json({ entry: updated });
});

app.delete('/api/entries/:id', authRequired, (req, res) => {
  const entry = db.prepare('SELECT * FROM entries WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!entry) return res.status(404).json({ error: '记录不存在' });
  db.prepare('DELETE FROM entries WHERE id = ?').run(entry.id);
  res.json({ ok: true });
});

// ═══════════════════════════════════════
// TEMPLATE ROUTES
// ═══════════════════════════════════════

app.get('/api/template', authRequired, (req, res) => {
  const row = db.prepare('SELECT template_json FROM templates WHERE user_id = ?').get(req.user.id);
  if (!row) {
    // Create default
    db.prepare('INSERT INTO templates (user_id, template_json) VALUES (?, ?)').run(req.user.id, JSON.stringify(DEFAULT_TEMPLATE));
    return res.json({ template: DEFAULT_TEMPLATE });
  }
  res.json({ template: JSON.parse(row.template_json) });
});

app.put('/api/template', authRequired, (req, res) => {
  let { template } = req.body;
  if (template === null) template = DEFAULT_TEMPLATE; // reset
  if (!template || !Array.isArray(template)) {
    return res.status(400).json({ error: '无效的模板数据' });
  }
  db.prepare('INSERT OR REPLACE INTO templates (user_id, template_json, updated_at) VALUES (?, ?, datetime("now"))').run(req.user.id, JSON.stringify(template));
  res.json({ ok: true, template });
});

// ═══════════════════════════════════════
// AI SUMMARY ROUTE
// ═══════════════════════════════════════

app.post('/api/summary', authRequired, async (req, res) => {
  if (!ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'AI 功能未配置，请联系管理员设置 ANTHROPIC_API_KEY' });
  }

  const { prompt } = req.body;
  if (!prompt) return res.status(400).json({ error: '缺少内容' });

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 4000,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    const data = await response.json();
    if (data.content) {
      const text = data.content.map(b => b.text || '').join('\n');
      res.json({ result: text });
    } else {
      res.status(500).json({ error: data.error?.message || '生成失败' });
    }
  } catch (e) {
    res.status(500).json({ error: '调用 AI 服务失败：' + e.message });
  }
});

// ─── SPA Fallback ───
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── Start ───
app.listen(PORT, () => {
  console.log(`✅ 工作记录助手已启动: http://localhost:${PORT}`);
});
