# 我的漫画 & 动漫库

一个本地运行的小网站，用来收藏漫画和动漫视频的链接，方便随时翻找。

**技术栈**：React + Vite + TailwindCSS · FastAPI + SQLite

## 功能
- 收藏条目：标题、类型（漫画 / 动漫）、链接、封面、标签、备注、星级评分
- 封面支持 **图片 URL** 或 **本地上传**
- 关键字搜索（标题 / 标签 / 备注）
- 类型 Tab 切换 + 标签快速筛选
- 卡片网格展示，点击封面直接打开链接

## 目录
```
backend/      FastAPI + SQLite，运行后会生成 database.db 和 uploads/
frontend/     React + Vite 前端
start-backend.bat   一键启动后端
start-frontend.bat  一键启动前端
```

## 一键启动（推荐）

双击 **`start.bat`** 即可：

- 自动检测可用端口（后端 8000、前端 5173 起递增），**端口冲突自动换**
- 首次运行会自动创建 Python 虚拟环境、安装依赖
- 在两个新窗口分别启动后端 / 前端，并自动打开浏览器
- 关闭那两个窗口即可停止服务

## 第一次使用（手动方式）

### 1. 后端
需要 Python 3.9+。

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python main.py
```
后端启动在 http://127.0.0.1:8000 ，API 文档：http://127.0.0.1:8000/docs

### 2. 前端
需要 Node.js 18+。

```powershell
cd frontend
npm install
npm run dev
```
前端启动在 http://localhost:5173 ，Vite 已配好代理转发到后端。

## 之后再启动
直接双击根目录的 `start-backend.bat` 和 `start-frontend.bat` 即可。

## 数据存储
- 数据库：`backend/database.db`（SQLite 单文件，备份就复制它）
- 上传的封面：`backend/uploads/`

需要清空数据时，删除上述两项即可，重启后会自动重建。
