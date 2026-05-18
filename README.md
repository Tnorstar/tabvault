# TabVault

Chrome 浏览器标签页会话管理插件，支持 AI 智能命名、本地无限存储、一键保存与恢复。

## ✨ 功能特性

### 核心功能
- **保存标签页会话** - 一键保存当前浏览器所有打开的标签页
- **AI 智能命名** - 配置 LLM API 后，自动生成简洁的会话名称（支持 OpenAI 协议）
- **智能恢复** - 恢复时自动跳过已打开的标签页，避免重复
- **快速搜索** - 搜索已保存的标签页标题或 URL

### 自动化功能
- **自动保存** - 每隔一定时间自动保存当前会话（可配置间隔和数量上限）
- **快捷键支持** - `Ctrl+Shift+S` 快速保存，`Ctrl+Shift+R` 快速恢复

### 本地存储
- **无限存储** - 使用 `chrome.storage.local`，单 key 限制 10MB，总存储无上限
- **本机保存** - 数据仅保存在本机，不跨设备同步
- **导出/导入** - 支持 JSON 格式导出和导入，方便备份和迁移

### 界面设计
- **紧凑卡片布局** - 会话列表采用紧凑卡片设计，节省空间
- **展开/收起** - 点击展开按钮查看标签页详情，支持一键打开单个标签页
- **图标按钮** - 操作按钮采用图标设计，简洁直观
- **现代风格 UI** - 渐变背景、流畅动画

## 🤖 AI 配置

支持 OpenAI 协议的 LLM API，可用于自动生成会话名称：

1. 在设置页面填写：
   - **API Base URL** - 如 `https://api.openai.com/v1`
   - **API Key** - 认证密钥
   - **Model** - 模型名称，如 `gpt-4o-mini`

2. 支持的 API 服务：
   - OpenAI
   - 火山引擎（字节跳动）
   - DeepSeek
   - 其他兼容 OpenAI 协议的服务

3. 未配置时使用默认命名：`会话 YYYY-MM-DD HH:MM`

## 📦 安装方法

### 开发者模式加载

1. 打开 Chrome 浏览器，访问 `chrome://extensions/`
2. 开启右上角「开发者模式」
3. 点击「加载已解压的扩展程序」
4. 选择本项目目录

## 🚀 使用说明

### 保存会话
1. 点击浏览器右上角插件图标
2. 点击顶部保存按钮（图标）
3. AI 自动生成会话名称（如已配置）

### 恢复会话
1. 在会话列表中找到目标会话
2. 点击「恢复」按钮
3. 已打开的标签页自动跳过，避免重复

### 查看标签页详情
1. 点击会话卡片的展开按钮（向下箭头）
2. 查看所有标签页列表
3. 点击单个标签页直接打开

### 搜索标签页
1. 在搜索框输入关键词
2. 匹配标题或 URL
3. 点击搜索结果直接打开

### 设置自动保存
1. 点击设置按钮进入设置页面
2. 开启「启用自动保存」
3. 设置保存间隔（15分钟 - 2小时）
4. 设置最大保存数量（5 - 50个）

### 导出/导入数据
1. 设置页面点击「导出」下载 JSON 文件
2. 点击「导入」选择 JSON 文件恢复数据

## ⌨️ 快捷键

| 快捷键 | 功能 |
|--------|------|
| `Ctrl + Shift + S` | 快速保存当前窗口标签页 |
| `Ctrl + Shift + R` | 快速恢复上次保存的会话 |

可在 `chrome://extensions/shortcuts` 自定义快捷键。

## 🔧 技术栈

- **Manifest V3** - Chrome 最新扩展标准
- **chrome.tabs API** - 标签页操作
- **chrome.storage.local** - 本地数据存储（无上限）
- **chrome.alarms API** - 自动保存定时器
- **OpenAI Protocol** - LLM API 调用协议
- **ES6 Modules** - 模块化 JavaScript
- **CSS3** - 现代动画和渐变效果

## 📁 目录结构

```
tabvault/
├── manifest.json          # 扩展配置文件
├── background.js          # Service Worker（后台脚本）
├── src/
│   ├── utils.js           # 工具函数
│   └── llm-service.js     # LLM API 服务
├── popup/                 # 弹出界面
│   ├── popup.html
│   ├── popup.css
│   └── popup.js
├── options/               # 设置页面
│   ├── options.html
│   ├── options.css
│   └── options.js
├── assets/                # 资源文件
│   └── icons/             # 图标
├── .gitignore             # Git 忽略文件
├── README.md              # 说明文档
└── package.json           # 项目配置
```

## 🔒 权限说明

| 权限 | 用途 |
|------|------|
| `tabs` | 读取标签页 URL、标题、图标 |
| `storage` | 存储会话数据 |
| `alarms` | 自动保存定时器 |

## 📝 版本历史

### v1.0.0 (2026-05-18)
- ✅ TabVault 正式发布
- ✅ 核心功能：保存、恢复、搜索
- ✅ AI 智能命名（支持 OpenAI 协议）
- ✅ 本地无限存储（替代 Chrome Sync）
- ✅ 紧凑卡片 UI + 展开收起
- ✅ 智能恢复（跳过已打开标签页）
- ✅ 自动保存功能
- ✅ 导出/导入数据
- ✅ 快捷键支持
- ✅ 设置页面 + AI 配置测试

## 👨‍💻 开发者

BoRain 工作室研发部 - RD-001

## 🛠️ 开发工具

本项目使用 [OpenClaw Vibe Coding](https://openclaw.ai) 辅助开发，这是一款基于 AI 的智能编程助手，显著提升了开发效率。

## 📄 许可证

[MIT License](LICENSE)

Copyright (c) 2026 BoRain Studio