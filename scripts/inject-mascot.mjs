#!/usr/bin/env node
/**
 * Injects Web AI Mascot assets, CSS, HTML widget, and JS module into a static site output directory.
 *
 * Usage:
 *   node scripts/inject-mascot.mjs --public ./public --target ./public/index.html --anchor "</body>"
 */
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");

function parseArgs(argv) {
  const args = { publicDir: "public", targets: [], anchor: "" };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === "--public" && argv[i + 1]) args.publicDir = argv[++i];
    else if (k === "--target" && argv[i + 1]) args.targets.push(argv[++i]);
    else if (k === "--anchor" && argv[i + 1]) args.anchor = argv[++i];
  }
  return args;
}

async function hashFiles(files) {
  const h = createHash("sha256");
  for (const file of files) {
    h.update(await readFile(file));
  }
  return h.digest("hex").slice(0, 10);
}

const SPRITES = [
  "gpt-dragon-idle.png",
  "gpt-dragon-happy.png",
  "gpt-dragon-shy.png",
  "gpt-dragon-blink.png",
  "gpt-dragon-surprised.png",
  "gpt-dragon-thinking.png",
  "gpt-dragon-smug.png",
  "gpt-dragon-sleepy.png",
];

const VOICES = [
  "head.mp3",
  "pet.mp3",
  "stylus.mp3",
  "wings.mp3",
  "jealous.mp3",
  "drag.mp3",
  "dblclick.mp3",
  "combo.mp3",
  "sleep.mp3",
  "wakeup.mp3",
];

export const MASCOT_MARKUP = `<!-- gpt-mascot-rail -->
<div class="gpt-mascot-rail" data-gpt-mascot data-mood="idle" aria-label="AI 龙娘动态桌宠">
  <div class="gpt-mascot-stage" title="按住可全屏拖动，点龙角/画笔/翅膀有不同动态反应">
    <canvas class="gpt-mascot-canvas" width="460" height="476" aria-hidden="true"></canvas>
    <img class="gpt-mascot-img gpt-mascot-img-idle" src="/icons/gpt-mascot/gpt-dragon-idle.png" alt="AI 龙娘动态桌宠" decoding="async" draggable="false">
    <img class="gpt-mascot-img gpt-mascot-img-happy" src="/icons/gpt-mascot/gpt-dragon-happy.png" alt="AI 龙娘动态桌宠（开心）" decoding="async" draggable="false">
    <img class="gpt-mascot-img gpt-mascot-img-shy" src="/icons/gpt-mascot/gpt-dragon-shy.png" alt="AI 龙娘动态桌宠（害羞）" decoding="async" draggable="false">
  </div>
  <div class="gpt-mascot-bubble">按住我可拖到屏幕任意角落，点龙角、画笔或翅膀试试～</div>
  <div class="gpt-mascot-actions">
    <button type="button" class="gpt-mascot-pill" data-gm-chat-toggle aria-expanded="false">聊聊</button>
    <button type="button" class="gpt-mascot-pill" data-gm-random>抽一篇</button>
    <button type="button" class="gpt-mascot-pill" data-gm-voice-toggle aria-pressed="true" title="开关看板娘语音">🔊</button>
    <button type="button" class="gpt-mascot-pill" data-gm-dock hidden>归位</button>
    <button type="button" class="gpt-mascot-pill" data-gm-cfg-toggle aria-expanded="false" title="配置 AI 接口">⚙</button>
  </div>
  <div class="gpt-mascot-drawer" hidden>
    <div class="gpt-mascot-note-bar">
      <button type="button" class="gpt-mascot-pill gpt-note-bind-btn" data-gm-note-toggle title="选择一篇笔记让看板娘阅读或修改">📎 选笔记</button>
      <span class="gpt-note-bound-label" data-gm-note-label>未绑定（可说“新建笔记”）</span>
      <button type="button" class="gpt-note-clear-btn" data-gm-note-clear hidden title="取消绑定">×</button>
    </div>
    <div class="gpt-note-picker" data-gm-note-picker hidden>
      <input class="gpt-note-filter" type="text" data-gm-note-filter placeholder="筛选笔记标题或路径…" autocomplete="off">
      <div class="gpt-note-list" data-gm-note-list></div>
    </div>
    <div class="gpt-mascot-log" aria-live="polite"></div>
    <form class="gpt-mascot-form">
      <input class="gpt-mascot-input" type="text" placeholder="问问题、读笔记或让我改笔记…" autocomplete="off">
      <button type="submit" class="gpt-mascot-send">发送</button>
    </form>
    <label class="gpt-mascot-web-control" title="仅发送本轮问题中的公开检索词或链接">
      <input type="checkbox" data-gm-web>本轮联网
    </label>
    <div class="gpt-mascot-settings" hidden>
      <label>API Base URL<input type="url" data-gm-base placeholder="https://api.openai.com/v1"></label>
      <label>模型 Model<input type="text" data-gm-model placeholder="gpt-4o-mini"></label>
      <label>API Key（仅存本机浏览器）<input type="password" data-gm-key placeholder="sk-..."></label>
      <div class="gpt-mascot-settings-row">
        <span>留空则使用站内笔记检索</span>
        <button type="button" class="gpt-mascot-pill" data-gm-save>保存</button>
      </div>
    </div>
  </div>
</div>`;

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const publicRoot = path.resolve(args.publicDir);

  await mkdir(path.join(publicRoot, "css"), { recursive: true });
  await mkdir(path.join(publicRoot, "js"), { recursive: true });
  await mkdir(path.join(publicRoot, "icons/gpt-mascot"), { recursive: true });
  await mkdir(path.join(publicRoot, "audio/gpt-mascot"), { recursive: true });

  const cssSrc = path.join(pkgRoot, "src/gpt-mascot.css");
  const jsSrc = path.join(pkgRoot, "src/gpt-mascot-client.js");

  await copyFile(cssSrc, path.join(publicRoot, "css/gpt-mascot.css"));
  await copyFile(jsSrc, path.join(publicRoot, "js/gpt-mascot-client.js"));

  const assetFiles = [cssSrc, jsSrc];
  for (const name of SPRITES) {
    const src = path.join(pkgRoot, "assets/sprites", name);
    await copyFile(src, path.join(publicRoot, "icons/gpt-mascot", name));
    assetFiles.push(src);
  }
  for (const name of VOICES) {
    const src = path.join(pkgRoot, "assets/voice", name);
    await copyFile(src, path.join(publicRoot, "audio/gpt-mascot", name));
    assetFiles.push(src);
  }

  const version = await hashFiles(assetFiles);
  const cssLink = `<link rel="stylesheet" href="/css/gpt-mascot.css?v=${version}">`;
  const jsTag = `<script type="module" src="/js/gpt-mascot-client.js?v=${version}"></script>`;

  const targets = args.targets.length
    ? args.targets.map((t) => path.resolve(t))
    : [path.join(publicRoot, "index.html")];

  let injected = 0;
  for (const file of targets) {
    let html;
    try {
      html = await readFile(file, "utf8");
    } catch {
      continue;
    }
    let next = html
      .replace(/<link rel="stylesheet" href="\/css\/gpt-mascot\.css\?v=[^"]+">\s*/g, "")
      .replace(/<!-- gpt-mascot-rail -->[\s\S]*?<\/div>\s*<\/div>\s*(?=\s*<)/g, "")
      .replace(/<script type="module" src="\/js\/gpt-mascot-client\.js\?v=[^"]+"><\/script>\s*/g, "");

    next = next.replace("</head>", `${cssLink}\n</head>`);
    if (args.anchor && next.includes(args.anchor)) {
      next = next.replace(args.anchor, `${MASCOT_MARKUP}\n${args.anchor}`);
    } else {
      next = next.replace("</body>", `${MASCOT_MARKUP}\n${jsTag}\n</body>`);
    }
    if (!next.includes(jsTag)) {
      next = next.replace("</body>", `${jsTag}\n</body>`);
    }
    if (next !== html) {
      await writeFile(file, next, "utf8");
      injected += 1;
    }
  }

  console.log(`Copied mascot assets to ${publicRoot} (v=${version}) and injected into ${injected} HTML file(s).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
