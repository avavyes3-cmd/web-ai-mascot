# Web AI Mascot — WebGL 60fps 动态桌宠 / AI 笔记看板娘插件

一款零框架依赖、基于 **WebGL 实时网格变形** 的网页 AI 看板娘插件，支持 8 种表情立绘无缝过渡、10 条互动语音、多部位物理反馈、OpenAI 兼容接口对话、公开网页检索，以及 Markdown 笔记读取与结构化改稿提案。

> 本仓库是从个人闭源知识库中完整抽离并脱敏后的独立开源版本，可直接嵌入任意静态博客、文档站或 Cloudflare Pages 项目。

## 核心特性

- **60fps HiDPI WebGL 伪 Live2D 动效**
  - 原生 `devicePixelRatio` + 三线性 Mipmap 采样，无缩放糊边；
  - 实时呼吸起伏、翅膀扑腾、呆毛/发丝微风摆动、自然眨眼、光标视线跟随、拖拽钟摆惯性与点击弹性缩放；
  - 内置 8 张像素对齐的表情立绘（`idle` / `blink` / `happy` / `shy` / `surprised` / `thinking` / `smug` / `sleepy`），支持平滑交叉淡入淡出。
- **丰富的桌面宠物互动**
  - 头顶悬停摸头、龙角/翅膀/画笔/身体分区点击、双击起跳、四连击发抖、45 秒无操作打盹与唤醒；
  - 全屏自由拖拽并持久化位置，支持一键「归位」；
  - 内置 10 条统一音色的交互语音（MP3），支持一键静音与说话点头同步。
- **AI 对话 + 联网检索 + 笔记改稿**
  - 支持任意 **OpenAI 兼容接口**（OpenAI / DeepSeek / Qwen / Ollama / vLLM / llama.cpp 等）；
  - 自带 **Cloudflare Pages Functions** 代理（`functions/api/companion/chat.js`）与公开网页检索/阅读模块（`functions/_companion-web.js`，支持 DuckDuckGo + Bing RSS + Jina Reader/HTML 回退）；
  - 纯静态部署时自动回退为浏览器直连 OpenAI 兼容接口（API Key 仅保存在本机 `localStorage`）；
  - 支持对接 `/api/editor/notes` & `/api/editor/note` 接口，实现「绑定笔记 → 生成 `mascot-note-edit` 改稿提案卡片 → 人工确认写入」的安全闭环。

## 快速体验（零依赖本地预览）

需要 Node.js `>= 18`：

```bash
git clone https://github.com/avavyes3-cmd/web-ai-mascot.git
cd web-ai-mascot
npm run dev
```

打开浏览器访问 `http://127.0.0.1:4173` 即可直接体验 WebGL 动效、语音互动、示例笔记绑定与 AI 对话。

如需使用服务端环境变量配置默认模型，可参考 `.env.example` 启动：

```bash
OPENAI_BASE_URL=https://api.openai.com/v1 \
OPENAI_MODEL=gpt-4o-mini \
OPENAI_API_KEY=sk-xxx \
npm run dev
```

## 集成到你的网站

### 方式一：使用自带注入脚本（适合静态博客 / SSG）

```bash
node scripts/inject-mascot.mjs --public /path/to/your/public --target /path/to/your/public/index.html
```

脚本会自动复制立绘、语音、CSS、JS 到目标 `public/` 目录，并在 HTML 中注入带内容哈希防缓存的标签。

### 方式二：手动引入 + 运行时自定义配置

在引入 `gpt-mascot-client.js` 之前，可通过 `window.WEB_AI_MASCOT_CONFIG` 自定义资源路径、接口地址和角色人设：

```html
<script>
  window.WEB_AI_MASCOT_CONFIG = {
    spriteBase: "/icons/gpt-mascot",
    voiceBase: "/audio/gpt-mascot",
    chatApi: "/api/companion/chat",
    editorApiBase: "/api/editor",
    notesIndexUrl: "/archive/data.json",
    defaultBaseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    persona: "你是本站的 AI 看板娘，请用简洁友好的中文回答问题。"
  };
</script>
<link rel="stylesheet" href="/css/gpt-mascot.css">
<script type="module" src="/js/gpt-mascot-client.js"></script>
```

### 方式三：部署 Cloudflare Pages Functions 后端（开启联网检索与服务端 Key）

1. 将本仓库中的 `functions/api/companion/chat.js` 与 `functions/_companion-web.js` 复制到你的 Cloudflare Pages 项目的 `functions/` 目录；
2. 在 Cloudflare Pages 环境变量中按需配置：
   - `OPENAI_API_KEY`（强烈建议配合鉴权中间件 `_middleware.js` 保护 `/api/companion/chat`）
   - `OPENAI_BASE_URL`（默认 `https://api.openai.com/v1`）
   - `OPENAI_MODEL`（默认 `gpt-4o-mini`）

## 目录结构

```text
web-ai-mascot/
├── assets/
│   ├── sprites/                  # 8 张表情立绘 PNG
│   └── voice/                    # 10 条交互语音 MP3
├── demo/
│   ├── index.html                # 独立演示页（含明暗主题切换）
│   └── sample-notes.json         # 示例笔记数据
├── functions/
│   ├── _companion-web.js         # 公开网页搜索与正文抓取
│   └── api/companion/chat.js     # Cloudflare Pages Functions 对话代理
├── scripts/
│   ├── dev-server.mjs            # 零依赖本地预览服务器
│   └── inject-mascot.mjs         # 静态站点一键注入脚本
├── src/
│   ├── gpt-mascot-client.js      # WebGL 网格渲染器 + 互动逻辑 + 对话与笔记提案客户端
│   └── gpt-mascot.css            # 样式表（支持亮/暗主题与移动端适配）
├── .env.example
├── LICENSE
└── package.json
```

## License

MIT License
