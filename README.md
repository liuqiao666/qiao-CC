<p align="center">
  <img src="assets/screenshot.png" alt="Claude Code 本地桌面版" width="720" />
</p>

# Claude Code 本地桌面版

> 一个基于 `free-code` 二次整理的本地开发工具版本。  
> 支持通过 OpenAI 兼容接口运行 Claude Code 风格的 CLI、网页客户端，以及可双击启动的 macOS 桌面应用。

**语言 / Language：** 简体中文 ｜ [English](README.en.md)

> English readers can start here: [README.en.md](README.en.md)

---

## 项目简介

这个项目基于 `free-code` 快照进行本地化改造，目标不是只保留命令行，而是提供一套更适合日常使用的本地工具形态：

- 保留原有 CLI 能力
- 接入 OpenAI 兼容模型网关
- 增加网页客户端
- 增加可双击启动的 macOS 桌面应用
- 优化为更接近 Claude Code 的交互风格

当前版本已经支持：

- `CLI` 命令行运行
- `Web` 网页客户端运行
- `macOS App` 桌面应用运行
- 多轮会话
- 流式输出
- Markdown 渲染
- 代码高亮
- 文件拖拽与上传
- 会话导出
- 本地会话管理

---

## English Entry

- Full English documentation: [README.en.md](README.en.md)
- Chinese standalone version: [README.zh-CN.md](README.zh-CN.md)
- Desktop app, web client, and CLI are all included in this repository

---

## 界面截图

### CLI 首页

<p align="center">
  <img src="assets/screenshots/cli-home.png" alt="CLI 首页截图" width="920" />
</p>

### 桌面应用首页

<p align="center">
  <img src="assets/screenshots/desktop-app-home.png" alt="桌面应用首页截图" width="920" />
</p>

---

## 主要特性

### 1. OpenAI 兼容网关支持

项目默认通过 OpenAI 兼容接口运行，不要求必须直连 Anthropic。

当前脚本默认使用：

- `OPENAI_BASE_URL=https://api.codexzh.com/v1`
- `ANTHROPIC_MODEL=gpt-5.4`

你也可以按需替换为自己的兼容网关与模型。

### 2. 本地网页客户端

项目内置了一个本地网页客户端，适合喜欢图形界面的使用方式。

支持能力包括：

- 多会话切换
- 流式回答
- Markdown 渲染
- 代码块复制
- 附件上传
- 会话导出
- 中文界面

### 3. macOS 原生桌面应用

为了避免每次手动打开浏览器地址，项目额外提供了一个原生桌面应用壳：

- 双击即可启动
- 自动拉起本地服务
- 应用内直接打开界面
- 支持 `alert / confirm / prompt`
- 支持删除会话、重命名会话等交互

### 4. 更贴近 Claude Code 的界面风格

页面已针对 Claude Code 的整体风格做过专门收敛，包括：

- 暗色终端工作台风格
- 控制台式消息区
- 工具面板式侧栏
- 简洁输入区
- 流式输出状态反馈

---

## 项目结构

```text
.
├── cli / cli-dev               # CLI 可执行文件
├── run-codexzh.sh              # CLI 启动脚本
├── run-codexzh-web.sh          # Web 客户端启动脚本
├── web-client/                 # 网页客户端
│   ├── index.html
│   ├── app.js
│   ├── styles.css
│   └── server.ts
├── desktop-app/                # macOS 桌面应用壳
│   ├── Sources/main.swift
│   └── Resources/
├── scripts/build-macos-app.sh  # macOS 应用打包脚本
├── README.en.md                # 英文说明文档
├── README.zh-CN.md             # 中文说明文档副本
└── src/                        # 上游 CLI 源码主体
```

---

## 运行环境

建议环境：

- macOS
- Bun `>= 1.3.11`
- 已配置可用的 OpenAI 兼容 API Key

安装 Bun：

```bash
curl -fsSL https://bun.sh/install | bash
```

安装依赖：

```bash
bun install
```

---

## 环境变量配置

项目支持通过 `.env` 启动。

你可以创建：

```bash
cp .env.example .env
```

然后写入：

```bash
OPENAI_API_KEY=你的密钥
OPENAI_BASE_URL=https://api.codexzh.com/v1
ANTHROPIC_MODEL=gpt-5.4
```

---

## 启动方式

### 1. CLI 启动

```bash
./run-codexzh.sh
```

单次执行示例：

```bash
./run-codexzh.sh -p "请只回复 OK"
```

### 2. 网页客户端启动

```bash
./run-codexzh-web.sh
```

默认会启动本地服务，通常地址为：

```text
http://127.0.0.1:4317
```

### 3. macOS 桌面应用打包

```bash
./scripts/build-macos-app.sh
```

生成后的应用路径：

```text
desktop-app/build/Claude Code.app
```

如果要安装到本机应用目录，可手动复制到：

```text
~/Applications/Claude Code.app
```

---

## 当前已实现的桌面应用能力

桌面应用不是简单套壳，而是做了以下处理：

- 自动查找可用端口
- 自动启动本地 Web 服务
- 自动在应用内加载界面
- 首次启动自动清空旧会话缓存
- 支持原生确认框、输入框、提示框
- 支持项目路径写入应用配置，双击即可运行

---

## 适合的使用场景

这个项目适合：

- 希望继续使用 Claude Code 风格工作流
- 但又想切换到 OpenAI 兼容模型服务
- 想保留 CLI，同时获得图形界面
- 想在本地长期自用，而不是每次手动开浏览器和输命令

---

## 注意事项

### 1. 这是本地改造版，不是官方发行版

本项目是对公开快照和本地运行方式的二次整理，不代表官方版本。

### 2. macOS 应用依赖当前项目路径

桌面应用打包时会把当前项目根目录写入应用配置。  
如果你后续移动或重命名项目目录，需要重新执行一次打包脚本。

### 3. 模型能力取决于你的网关与模型配置

项目本身只负责调度与界面，不决定模型本身的上限。  
实际效果取决于：

- API 网关稳定性
- 所选模型
- 密钥权限

---

## 推荐使用流程

如果你是日常自用，推荐这样使用：

1. 使用 `.env` 管理密钥
2. 平时直接打开桌面应用
3. 需要命令行时再用 `./run-codexzh.sh`
4. 需要调试前端时用 `./run-codexzh-web.sh`

---

## 后续可扩展方向

如果继续开发，这个项目还可以增加：

- 快捷键面板
- 会话搜索
- 输入历史
- 更完善的本地数据库存储
- 多工作区管理
- 自动更新机制
- DMG 安装包

---

## 免责声明

本项目仅用于本地学习、研究和个人效率工具改造。  
请在遵守相关服务条款、模型使用规范和法律法规的前提下使用。
