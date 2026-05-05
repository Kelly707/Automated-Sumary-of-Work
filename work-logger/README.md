# 工作记录 · 周报助手

团队工作记录与周报生成工具。每天随手记录，一键生成周报，AI 智能总结半年/年度工作。

## 功能特性

- **📥 快速记录** — 按板块分类，随手记录每日工作
- **📑 本周明细** — 查看/编辑/删除本周所有记录
- **📊 一键周报** — 按模板自动生成周报，复制即用
- **🤖 AI 总结** — 选择时间范围，AI 自动生成阶段性工作总结（需配置 API Key）
- **⚙️ 自定义模板** — 自由增删大类和板块
- **👥 多用户** — 独立账号，数据隔离

## 技术栈

- **后端**: Node.js + Express
- **数据库**: SQLite（零配置，数据存在单个文件中）
- **认证**: JWT Token（30天有效期）
- **AI**: Anthropic Claude API（可选）

---

## 🚀 部署指南（推荐：Railway）

Railway 提供免费额度，部署只需 5 分钟，无需信用卡。

### 第一步：准备代码

1. 注册 [GitHub](https://github.com) 账号（如果没有）
2. 在 GitHub 上创建一个新仓库（New Repository）
3. 把本项目所有文件上传到该仓库

**上传方法（命令行）：**
```bash
cd work-logger
git init
git add .
git commit -m "init"
git remote add origin https://github.com/你的用户名/work-logger.git
git push -u origin main
```

### 第二步：部署到 Railway

1. 访问 [railway.app](https://railway.app) 并用 GitHub 账号登录
2. 点击 **"New Project"** → **"Deploy from GitHub repo"**
3. 选择你刚才创建的 `work-logger` 仓库
4. Railway 会自动检测 Node.js 项目并开始构建

### 第三步：配置环境变量

在 Railway 项目页面：

1. 点击你的 Service → **Variables** 标签
2. 添加以下变量：

| 变量名 | 值 | 说明 |
|--------|-----|------|
| `JWT_SECRET` | `任意随机长字符串` | **必填** - 用于加密登录凭证 |
| `ANTHROPIC_API_KEY` | `sk-ant-...` | 可选 - 启用 AI 总结功能 |

> 💡 生成随机字符串：在终端运行 `openssl rand -hex 32`

### 第四步：配置网络

1. 在 Service 页面 → **Settings** → **Networking**
2. 点击 **"Generate Domain"** 获取公开访问地址
3. 你会得到类似 `work-logger-xxx.up.railway.app` 的域名

### 完成！

把域名发给团队成员，他们注册账号即可使用。

---

## 📱 本地运行（开发/测试）

```bash
# 1. 安装依赖
npm install

# 2. 配置环境变量
cp .env.example .env
# 编辑 .env，至少修改 JWT_SECRET

# 3. 启动
npm start

# 4. 访问 http://localhost:3000
```

---

## 🔑 获取 Anthropic API Key（用于 AI 总结）

1. 访问 [console.anthropic.com](https://console.anthropic.com/)
2. 注册/登录 → API Keys → 创建新 Key
3. 将 Key 填入环境变量 `ANTHROPIC_API_KEY`
4. Anthropic 新账号通常有 $5 免费额度，足够团队使用很长时间

> 不配置 API Key 也能正常使用记录和周报功能，只是 AI 总结功能不可用。

---

## 📂 项目结构

```
work-logger/
├── server.js          # 后端服务（API + 静态文件）
├── public/
│   └── index.html     # 前端页面（单文件 SPA）
├── package.json       # 依赖管理
├── Dockerfile         # Docker 部署支持
├── .env.example       # 环境变量模板
└── data.db            # SQLite 数据库（运行后自动创建）
```

## 🔒 安全说明

- 密码使用 bcrypt 加密存储
- JWT Token 30 天过期
- 建议在生产环境使用 HTTPS（Railway 自动提供）
- 建议定期备份 `data.db` 文件

## 🐳 Docker 部署（可选）

```bash
docker build -t work-logger .
docker run -d -p 3000:3000 \
  -e JWT_SECRET=你的随机密钥 \
  -e ANTHROPIC_API_KEY=你的key \
  -v work-logger-data:/app \
  work-logger
```
