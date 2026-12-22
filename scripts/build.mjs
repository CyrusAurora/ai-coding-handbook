import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '..');
const sourceDir = resolve(repoRoot, 'content');
const outputPath = resolve(repoRoot, 'site/index.html');
const agentIndexPath = resolve(repoRoot, 'site/agent-index.json');
const llmsPath = resolve(repoRoot, 'site/llms.txt');
const presentationPath = resolve(repoRoot, 'source/AI编程方法论课件.html');
const presentationAssetDir = resolve(repoRoot, 'source/assets');
const presentationAssetNames = [
  'ai-coding-flow.svg',
  'ai-coding-pipeline.svg',
  'ai-coding-harness.svg',
];

const articles = [
  { id: 'task', group: '开始开发', file: '01-开始开发.md' },
  { id: 'first-page-example', group: '开始开发', file: '09-示例-完成第一个本地页面.md' },
  { id: 'tools', group: '开始开发', file: '10-工具对比与快速上手.md' },
  { id: 'delivery', group: '验证交付', file: '02-验证与交付.md' },
  { id: 'toolkit', group: '模板资料', file: '03-Agent工作环境与项目资料.md' },
  { id: 'templates', group: '模板资料', file: '04-任务模板.md' },
  { id: 'checklists', group: '模板资料', file: '05-检查清单.md' },
  { id: 'glossary', group: '模板资料', file: '07-术语排错与边界.md' },
  { id: 'resources', group: '模板资料', file: '06-资源与更新.md' },
  { id: 'training', group: '模板资料', file: '08-培训回看.md' },
];

const localTargets = new Map([
  ['01-开始开发', 'task'],
  ['02-验证与交付', 'delivery'],
  ['03-Agent工作环境与项目资料', 'toolkit'],
  ['04-任务模板', 'templates'],
  ['05-检查清单', 'checklists'],
  ['06-资源与更新', 'resources'],
  ['07-术语排错与边界', 'glossary'],
  ['08-培训回看', 'training'],
  ['09-示例-完成第一个本地页面', 'first-page-example'],
  ['10-工具对比与快速上手', 'tools'],
  ['README', 'home'],
]);
const localLabels = new Map([
  ['01-开始开发', '开始开发'],
  ['02-验证与交付', '验证与交付'],
  ['03-Agent工作环境与项目资料', 'Agent 工作环境与项目资料'],
  ['04-任务模板', '复制提示词'],
  ['05-检查清单', '检查清单'],
  ['06-资源与更新', '资源与更新'],
  ['07-术语排错与边界', '术语、排错与边界'],
  ['08-培训回看', '培训回看'],
  ['09-示例-完成第一个本地页面', '示例：完成第一个本地页面'],
  ['10-工具对比与快速上手', '工具对比与快速上手'],
]);

const templateMarkdown = await readFile(resolve(sourceDir, '04-任务模板.md'), 'utf8');
const handbookPromptMatch = templateMarkdown.match(/^###\s+\d+\.\s+让 Agent 查询本工作手册\s*\n\s*```text\s*\n([\s\S]*?)\n```/m);
if (!handbookPromptMatch) throw new Error('未找到“让 Agent 查询本工作手册”提示词');
const handbookQueryPrompt = handbookPromptMatch[1].trim();
// 默认使用本仓库的公开地址；部署到其他地址时用 HANDBOOK_URL 指定。
const handbookPublicUrl = (process.env.HANDBOOK_URL || 'https://cyrusaurora.github.io/ai-coding-handbook/').replace(/[/]*$/, '/');
const publicBase = handbookPublicUrl || './';
const pageUrl = (id) => `${publicBase}#${id}`;

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function stripFrontmatter(markdown) {
  return markdown.replace(/^---[\s\S]*?---\s*/, '');
}

function stripReaderNoise(markdown) {
  return stripFrontmatter(markdown).replace(/\n## 来源与维护\n[\s\S]*$/m, '\n');
}

function parseFrontmatter(markdown) {
  const match = markdown.match(/^---\s*\n([\s\S]*?)\n---/);
  if (!match) return {};
  const metadata = {};
  for (const line of match[1].split('\n')) {
    const separator = line.indexOf(':');
    if (separator < 1) continue;
    const key = line.slice(0, separator).trim();
    const rawValue = line.slice(separator + 1).trim();
    metadata[key] = rawValue.startsWith('[') && rawValue.endsWith(']')
      ? rawValue.slice(1, -1).split(',').map((item) => item.trim()).filter(Boolean)
      : rawValue.replace(/^['"]|['"]$/g, '');
  }
  return metadata;
}

function makeId(text, fallback) {
  const id = text
    .toLowerCase()
    .replace(/[^\u4e00-\u9fff\w]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return id || fallback;
}

function renderInline(value) {
  let html = escapeHtml(value);
  html = html.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, (_, target, label) => {
    const normalized = target.split('/').pop();
    const id = localTargets.get(normalized);
    return id ? `<a href="#${id}" data-article-link="${id}">${label}</a>` : `<span class="source-ref">${label}</span>`;
  });
  html = html.replace(/\[\[([^\]]+)\]\]/g, (_, target) => {
    const normalized = target.split('/').pop();
    const id = localTargets.get(normalized);
    return id ? `<a href="#${id}" data-article-link="${id}">${localLabels.get(normalized) || target}</a>` : `<span class="source-ref">${target}</span>`;
  });
  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  html = html.replace(/\[([^\]]+)\]\((\.\/[^\s)]+)\)/g, '<a href="$2">$1</a>');
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return html;
}

function splitTableRow(line) {
  return line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
}

function isTableSeparator(line) {
  return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(line.trim());
}

function renderMarkdown(markdown, articleId) {
  const lines = stripReaderNoise(markdown).replace(/\r/g, '').split('\n');
  const parts = [];
  let paragraph = [];
  let list = null;
  let code = null;
  let table = null;
  let headingIndex = 0;

  function flushParagraph() {
    if (!paragraph.length) return;
    parts.push(`<p>${renderInline(paragraph.join(' '))}</p>`);
    paragraph = [];
  }

  function flushList() {
    if (!list) return;
    const tag = list.type === 'ol' ? 'ol' : 'ul';
    parts.push(`<${tag} class="${list.checklist ? 'checklist-list' : ''}">${list.items.join('')}</${tag}>`);
    list = null;
  }

  function flushCode() {
    if (!code) return;
    parts.push(`<pre><code>${escapeHtml(code.lines.join('\n'))}</code></pre>`);
    code = null;
  }

  function flushTable() {
    if (!table) return;
    const header = table.rows.shift() || [];
    const visibleTableText = (value) => value
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
      .replace(/\[\[([^\]]+)\]\]/g, '$1')
      .replace(/[`*_]/g, '');
    const tableCellClass = (columnIndex) => {
      const values = [header[columnIndex], ...table.rows.map((row) => row[columnIndex] || '')];
      const longest = Math.max(...values.map((value) => visibleTableText(value).length));
      if (longest <= 12) return 'table-cell-compact';
      if (longest <= 34) return 'table-cell-regular';
      return 'table-cell-prose';
    };
    const columnClasses = header.map((_, index) => tableCellClass(index));
    const thead = `<thead><tr>${header.map((cell, index) => `<th class="${columnClasses[index]}">${renderInline(cell)}</th>`).join('')}</tr></thead>`;
    const tbody = `<tbody>${table.rows.map((row) => `<tr>${row.map((cell, index) => `<td class="${columnClasses[index]}">${renderInline(cell).replace(/<code>([\s\S]*?)<\/code>/g, (_, c) => "<code>" + c.replace(/([/\-_=])(?!$)/g, "$1<wbr>") + "</code>")}</td>`).join('')}</tr>`).join('')}</tbody>`;
    parts.push(`<div class="table-wrap"><table>${thead}${tbody}</table></div>`);
    table = null;
  }

  function flushAll() {
    flushParagraph();
    flushList();
    flushCode();
    flushTable();
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const nextLine = lines[index + 1] || '';

    if (line.startsWith('```')) {
      flushParagraph();
      flushList();
      flushTable();
      if (code) flushCode(); else code = { lines: [] };
      continue;
    }
    if (code) {
      code.lines.push(line);
      continue;
    }
    if (line.startsWith('|') && isTableSeparator(nextLine)) {
      flushParagraph();
      flushList();
      flushTable();
      table = { rows: [splitTableRow(line)] };
      index += 1;
      continue;
    }
    if (table && line.startsWith('|')) {
      table.rows.push(splitTableRow(line));
      continue;
    }
    if (table) flushTable();
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      const level = heading[1].length;
      const text = heading[2];
      const headingId = `${articleId}-${makeId(text, `heading-${headingIndex += 1}`)}`;
      parts.push(`<h${level} id="${headingId}">${renderInline(text)}</h${level}>`);
      continue;
    }
    const ordered = line.match(/^\d+\.\s+(.+)$/);
    const unordered = line.match(/^-\s+(.+)$/);
    if (ordered || unordered) {
      flushParagraph();
      const type = ordered ? 'ol' : 'ul';
      const rawItem = ordered ? ordered[1] : unordered[1];
      const isChecklist = /^\[[ xX]\]\s+/.test(rawItem);
      if (!list || list.type !== type || list.checklist !== isChecklist) {
        flushList();
        list = { type, checklist: isChecklist, items: [] };
      }
      const cleaned = rawItem.replace(/^\[([ xX])\]\s+/, '');
      const checkbox = isChecklist ? `<span class="checkmark" aria-hidden="true">${rawItem[1].toLowerCase() === 'x' ? '✓' : ''}</span>` : '';
      list.items.push(`<li>${checkbox}${renderInline(cleaned)}</li>`);
      continue;
    }
    if (line.startsWith('> ')) {
      flushParagraph();
      flushList();
      parts.push(`<blockquote>${renderInline(line.slice(2))}</blockquote>`);
      continue;
    }
    if (/^---+$/.test(line.trim())) {
      flushAll();
      parts.push('<hr>');
      continue;
    }
    paragraph.push(line.trim());
  }
  flushAll();
  return parts.join('\n');
}

const rendered = await Promise.all(articles.map(async (article) => {
  const markdown = await readFile(resolve(sourceDir, article.file), 'utf8');
  const metadata = parseFrontmatter(markdown);
  const title = metadata.title || (stripFrontmatter(markdown).match(/^#\s+(.+)$/m) || [null, article.file])[1];
  return { ...article, metadata, title, html: renderMarkdown(markdown, article.id) };
}));

const renderedById = new Map(rendered.map((article) => [article.id, article]));
const presentationAssets = await Promise.all(presentationAssetNames.map(async (name) => ({
  name,
  dataUri: `data:${name.endsWith('.svg') ? 'image/svg+xml' : 'image/png'};base64,${(await readFile(resolve(presentationAssetDir, name))).toString('base64')}`,
})));
let presentationDocument = (await readFile(presentationPath, 'utf8'))
  .replace(/<link[^>]+fonts(?:\.googleapis)?[^>]*>/gi, '')
  .replace(/<a href="https:\/\/github\.com\/(?:tanweai\/pua|Panniantong\/Agent-Reach|asgeirtj\/system_prompts_leaks)"[^>]*>[^<]*<\/a>/g, '');
presentationAssets.forEach(({ name, dataUri }) => {
  presentationDocument = presentationDocument.replaceAll(`assets/${name}`, dataUri);
});
const presentationBase64 = Buffer.from(presentationDocument, 'utf8').toString('base64');
const sideLink = (id) => {
  const article = renderedById.get(id);
  return `<a href="#${article.id}" data-article-link="${article.id}">${article.title}</a>`;
};
const sideNavigation = `
  <div class="side-group">
    <p>开始开发</p>
    ${sideLink('task')}
    ${sideLink('first-page-example')}
    ${sideLink('tools')}
  </div>
  <div class="side-group">
    <p>验证交付</p>
    ${sideLink('delivery')}
  </div>
  <div class="side-group">
    <p>模板资料</p>
    ${sideLink('toolkit')}
    ${sideLink('templates')}
    ${sideLink('checklists')}
    ${sideLink('glossary')}
    ${sideLink('resources')}
    ${sideLink('training')}
  </div>`;

const trainingEmbed = `
  <details class="training-embed" id="training-review">
    <summary><span>打开 30 页培训课件</span><small>按需加载，不离开手册</small></summary>
    <div class="training-embed__intro">
      <p><span class="hint-desktop">用 ← / → 切换页面；</span><span class="hint-touch">左右滑动翻页；</span>点击“备注”查看当前页说明。需要更大画面时点击“放映”。<span class="hint-touch">手机竖屏时字比较小，横过来看更清楚，也可以<a class="training-newpage" href="training.html" target="_blank" rel="noopener">在新页面打开课件</a>，再用浏览器放大。</span>课件里的工具信息核对于 2026-12，之后的变化以“工具对比与快速上手”和“资源与更新”为准。</p>
      <button type="button" class="training-present" id="training-present">放映</button>
    </div>
    <div class="training-embed__frame-wrap">
      <iframe id="training-frame" title="AI 编程方法论培训回看" loading="lazy"></iframe>
    </div>
  </details>`;

const articleNavigation = (index) => {
  const previous = rendered[index - 1];
  const next = rendered[index + 1];
  const navLink = (article, direction, arrow, className = '') => article
    ? `<a class="article-nav__link ${className}" href="#${article.id}" data-article-link="${article.id}"><span class="article-nav__direction">${arrow} ${direction}</span><strong class="article-nav__title">${escapeHtml(article.title)}</strong></a>`
    : '<span class="article-nav__placeholder" aria-hidden="true"></span>';
  return `<nav class="article-nav" aria-label="章节导航">${navLink(previous, '上一章', '←')}${navLink(next, '下一章', '→', 'article-nav__next')}</nav>`;
};

const articleMarkup = rendered.map((article, index) => `
  <article class="article" id="article-${article.id}" data-article="${article.id}" data-group="${article.group}">
    <p class="article-group">${article.group}</p>
    <div class="article-body">${article.html}${article.id === 'training' ? trainingEmbed : ''}${articleNavigation(index)}</div>
  </article>`).join('');

function htmlToText(value) {
  return value.replace(/<[^>]*>/g, ' ').replace(/&[a-z]+;/gi, ' ').replace(/\s+/g, ' ').trim();
}

function extractSearchBlocks(article) {
  const blocks = [];
  const headingPattern = /<h([23]) id="([^"]+)">([\s\S]*?)<\/h\1>([\s\S]*?)(?=<h[12]|$)/g;
  let match;
  while ((match = headingPattern.exec(article.html))) {
    blocks.push({
      id: match[2],
      url: pageUrl(match[2]),
      articleId: article.id,
      articleTitle: article.title,
      group: article.group,
      level: Number(match[1]),
      title: htmlToText(match[3]),
      type: article.metadata.type || 'handbook',
      tags: article.metadata.tags || [],
      lastVerified: article.metadata.last_verified || '',
      owner: article.metadata.owner || '',
      text: htmlToText(match[3] + ' ' + match[4]),

      source: `content/${article.file}`,
    });
  }
  return blocks.length ? blocks : [{
    id: article.id,
    url: pageUrl(article.id),
    articleId: article.id,
    articleTitle: article.title,
    group: article.group,
    level: 1,
    title: article.title,
    type: article.metadata.type || 'handbook',
    tags: article.metadata.tags || [],
    lastVerified: article.metadata.last_verified || '',
    owner: article.metadata.owner || '',
    text: htmlToText(article.html),

    source: `content/${article.file}`,
  }];
}

const searchBlocks = rendered.flatMap(extractSearchBlocks);
const searchIndex = JSON.stringify(searchBlocks).replace(/</g, '\\u003c');
const agentIndex = {
  title: 'AI 编程工作手册',
  updated: '2026-12-17',
  purpose: '面向产品、开发、测试、运维和管理岗位的 AI 编程任务手册，适用于 Grok Build（原 Cursor）、Claude Code、OpenAI Codex、Google Antigravity、GitHub Copilot 等工具。按任务提供下一步、模板、验证与资料入口。',
  boundaries: [
    '方法章节与具体工具无关；工具差异只在“工具对比与快速上手”中说明，并以官方文档为准。',
    '手册不授予数据、权限、部署或外部连接授权。',
    '涉及真实数据、生产权限、数据库、配置、外部账号或不可逆操作时，应回到项目责任人与现有流程确认。',
  ],
  site: handbookPublicUrl || null,
  articles: rendered.map(({ id, group, file, title, metadata }) => ({
    id,
    title,
    group,
    url: pageUrl(id),
    markdown: `${publicBase}content/${file}`,
    source: `content/${file}`,
    summary: metadata.summary || '',
    tags: metadata.tags || [],
    lastVerified: metadata.last_verified || '',
  })),
  sections: searchBlocks,
};
const llmsLink = (id, file) => handbookPublicUrl
  ? `${handbookPublicUrl}#${id}（Markdown 原文：${handbookPublicUrl}content/${file}）`
  : `#${id}（Markdown 原文：content/${file}）`;
const llms = `# AI 编程工作手册\n\n> 面向产品、开发、测试、运维和管理岗位的 AI 编程任务手册，与具体工具无关。先按当前任务找到下一步，再使用提示词、检查清单和资料。\n\n## 入口\n\n${rendered.map((article) => `- ${article.id === 'first-page-example' ? '第一个本地页面示例' : article.title}：${llmsLink(article.id, article.file)}`).join('\n')}\n\n## 机器索引\n\n- agent-index.json：${publicBase}agent-index.json。每篇文章和每个小节都有 url 字段，可以直接打开。\n${handbookPublicUrl ? '' : '\n链接以站点根目录为基准；部署时设置 HANDBOOK_URL 可写成完整地址。\n'}\n## 约束\n\n- 只把手册当作工作方法和资料入口，不当作授权。\n- 涉及真实数据、生产权限、数据库、配置、外部账号、部署或不可逆操作时，回到项目责任人和现有流程确认。\n- 对具体章节、稳定锚点、关键词和核验日期，读取 agent-index.json。\n`;

const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22><rect width=%2232%22 height=%2232%22 rx=%226%22 fill=%22%232b2b2b%22/><path d=%22M9 8h14v2.6H9zm0 6.7h14v2.6H9zm0 6.7h9v2.6H9z%22 fill=%22%23f4efe6%22/></svg>">
  <meta name="description" content="面向产品、开发、测试、运维和管理岗位的 AI 编程工作手册。按任务提供下一步、模板、验证和资料入口，适用于各款 AI 编程工具。">
  <link rel="alternate" type="application/json" href="./agent-index.json" title="AI 编程工作手册 Agent 索引">
  <link rel="alternate" type="text/plain" href="./llms.txt" title="AI 编程工作手册 Agent 说明">
  <title>AI 编程工作手册</title>
  <style>
    :root { color-scheme:light; --bg:#f7f8fa; --panel:#fff; --panel-2:#f1f4f8; --line:#d9e0e9; --text:#172033; --muted:#586579; --soft:#7d899a; --blue:#1769e8; --blue-weak:#e9f1ff; --green:#0b7b65; --code:#101827; --shadow:0 12px 34px rgba(19,32,51,.08); --radius:16px; --sans:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",Arial,sans-serif; --mono:"SFMono-Regular",Consolas,"Liberation Mono",monospace; }
    [data-theme="dark"] { color-scheme:dark; --bg:#0f1520; --panel:#18202d; --panel-2:#222d3d; --line:#314054; --text:#f4f7fb; --muted:#c0cad8; --soft:#94a2b4; --blue:#7aaeff; --blue-weak:#1a335c; --green:#70d7bd; --code:#0a111b; --shadow:0 18px 48px rgba(0,0,0,.3); }
    * { box-sizing:border-box; }
    html { scroll-behavior:smooth; }
    body { margin:0; min-width:320px; background:var(--bg); color:var(--text); font:17px/1.78 var(--sans); }
    button,input { font:inherit; }
    a { color:var(--blue); text-decoration:none; }
    a:hover { text-decoration:underline; text-underline-offset:3px; }
    :focus-visible { outline:3px solid color-mix(in srgb,var(--blue) 48%,transparent); outline-offset:3px; border-radius:6px; }
    .skip-link { position:fixed; z-index:50; top:10px; left:14px; transform:translateY(-180%); padding:8px 12px; border-radius:8px; background:var(--text); color:var(--panel); font-size:14px; font-weight:700; }
    .skip-link:focus { transform:translateY(0); }
    .topbar { position:sticky; top:0; z-index:30; min-height:70px; display:flex; align-items:center; gap:24px; padding:0 clamp(22px,4vw,64px); background:color-mix(in srgb,var(--panel) 94%,transparent); border-bottom:1px solid var(--line); backdrop-filter:blur(18px); }
    .brand { flex:0 0 auto; color:var(--text); font-size:18px; font-weight:760; letter-spacing:-.025em; text-decoration:none; }
    .topnav { display:flex; gap:4px; min-width:0; }
    .topnav a { color:var(--muted); border-radius:8px; padding:8px 10px; font-size:15px; text-decoration:none; white-space:nowrap; }
    .topnav a:hover,.topnav a.is-active { color:var(--blue); background:var(--blue-weak); }
    .top-actions { margin-left:auto; display:flex; gap:10px; align-items:center; }
    .search-wrap { position:relative; }
    .search { width:min(300px,27vw); min-height:40px; border:1px solid var(--line); border-radius:10px; padding:8px 36px 8px 13px; background:var(--panel-2); color:var(--text); outline:none; font-size:15px; }
    .search:focus { border-color:var(--blue); box-shadow:0 0 0 3px color-mix(in srgb,var(--blue) 16%,transparent); }
    .search-key { position:absolute; right:11px; top:9px; color:var(--soft); font-size:13px; pointer-events:none; }
    .search-results { display:none; position:absolute; top:46px; right:0; width:min(510px,90vw); max-height:420px; overflow:auto; padding:8px; border:1px solid var(--line); border-radius:12px; background:var(--panel); box-shadow:var(--shadow); }
    .search-results.is-open { display:block; }
    .search-result { display:block; padding:10px 12px; border-radius:8px; color:var(--text); text-decoration:none; }
    .search-result:hover { background:var(--panel-2); text-decoration:none; }
    .search-result small { display:block; color:var(--soft); font-size:13px; }
    .search-result span { display:block; color:var(--muted); font-size:14px; line-height:1.55; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .theme { border:1px solid var(--line); background:var(--panel); color:var(--muted); border-radius:9px; width:40px; height:40px; cursor:pointer; }
    .theme:hover { color:var(--blue); border-color:var(--blue); }
    .layout { max-width:1440px; margin:0 auto; padding:38px clamp(22px,4vw,64px) 84px; display:grid; grid-template-columns:220px minmax(0,880px) 210px; gap:40px; }
    .side { position:sticky; top:94px; align-self:start; max-height:calc(100vh - 116px); overflow:auto; }
    .side-head { display:flex; align-items:center; justify-content:space-between; gap:10px; min-height:28px; margin-bottom:14px; }
    .side-head__title { margin:0; color:var(--soft); font-size:14px; font-weight:760; }
    .side-toggle { flex:0 0 auto; appearance:none; border:1px solid var(--line); border-radius:6px; padding:4px 7px; background:transparent; color:var(--muted); cursor:pointer; font:500 12px/1.2 var(--sans); }
    .side-toggle:hover,.side-toggle:focus-visible { border-color:var(--blue); color:var(--blue); outline:none; }
    .side.is-collapsed .side-head { justify-content:center; }
    .side.is-collapsed .side-head__title { display:none; }
    .side.is-collapsed .side-content { display:none; }
    .side-group { padding:0 0 22px; }
    .side-group p { margin:0 0 8px; color:var(--soft); font-size:14px; font-weight:760; }
    .side-group a { display:block; color:var(--muted); padding:7px 10px; margin:2px -10px; border-radius:8px; font-size:15px; line-height:1.55; text-decoration:none; }
    .side-group a:hover,.side-group a.is-active { background:var(--blue-weak); color:var(--blue); }
    main { min-width:0; }
    .home { display:block; }
    .eyebrow,.article-group { margin:0 0 10px; color:var(--blue); font-size:14px; font-weight:760; letter-spacing:.02em; }
    .home h1 { max-width:820px; margin:0 0 14px; font-size:clamp(34px,4vw,50px); line-height:1.16; letter-spacing:-.05em; }
    .home > p { max-width:800px; color:var(--muted); margin:0 0 40px; font-size:18px; }
    .entry-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:14px; }
    .entry { display:flex; min-height:220px; flex-direction:column; justify-content:space-between; gap:16px; padding:24px; color:var(--text); border:1px solid var(--line); border-radius:var(--radius); background:var(--panel); box-shadow:0 1px 0 rgba(0,0,0,.02); text-decoration:none; transition:transform .16s ease,border-color .16s ease,box-shadow .16s ease; }
    .entry:hover { transform:translateY(-2px); border-color:color-mix(in srgb,var(--blue) 42%,var(--line)); box-shadow:var(--shadow); text-decoration:none; }
    .entry span { color:var(--blue); font-size:14px; font-weight:760; }
    .entry h2 { margin:0; font-size:24px; line-height:1.32; letter-spacing:-.03em; }
    .entry p { margin:0; color:var(--muted); font-size:15px; line-height:1.65; }
    .entry .go { color:var(--blue); font-size:15px; font-weight:760; }
    .quick { margin-top:34px; padding:26px; border:1px solid var(--line); border-radius:var(--radius); background:var(--panel); }
    .quick h2 { margin:0 0 8px; font-size:22px; }
    .quick p { margin:0; color:var(--muted); font-size:16px; }
    .quick a { display:inline-block; margin:16px 12px 0 0; padding:7px 10px; border-radius:8px; background:var(--blue-weak); font-size:14px; font-weight:700; }
    .home-prompt { display:flex; align-items:center; justify-content:space-between; gap:24px; margin-top:34px; padding:22px 24px; border:1px solid var(--line); border-radius:var(--radius); background:var(--panel-2); }
    .home-prompt h2 { margin:0 0 5px; font-size:22px; }
    .home-prompt p { margin:0; color:var(--muted); font-size:15px; }
    .home-prompt__action { flex:0 0 auto; display:flex; align-items:center; gap:10px; }
    .home-prompt__copy { min-height:42px; padding:8px 15px; border:1px solid var(--blue); border-radius:8px; background:var(--blue); color:var(--panel); cursor:pointer; font-size:14px; font-weight:760; }
    .home-prompt__copy:hover { filter:brightness(1.06); }
    .home-prompt__status { min-width:48px; color:var(--green); font-size:13px; }
    .article { display:none; padding-bottom:48px; }
    .article.is-open { display:block; }
    .article-body h1 { margin:0 0 16px; font-size:clamp(34px,4vw,46px); line-height:1.18; letter-spacing:-.05em; }
    .article-body h2 { margin:52px 0 16px; padding-top:10px; font-size:28px; line-height:1.32; letter-spacing:-.03em; scroll-margin-top:94px; }
    .article-body h3 { margin:34px 0 12px; font-size:21px; line-height:1.42; scroll-margin-top:94px; }
    .article-body p { margin:0 0 18px; color:var(--text); }
    .article-body ul,.article-body ol { margin:0 0 22px; padding-left:26px; }
    .article-body li { margin:6px 0; padding-left:2px; }
    .article-body li::marker { color:var(--blue); }
    .article-nav { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; margin-top:56px; padding-top:24px; border-top:1px solid var(--line); }
    .article-nav__link { display:flex; min-height:86px; flex-direction:column; justify-content:center; gap:5px; padding:14px 18px; border:1px solid var(--line); border-radius:10px; background:var(--panel); color:var(--text); text-decoration:none; }
    .article-nav__link:hover { border-color:var(--blue); background:var(--panel-2); text-decoration:none; }
    .article-nav__direction { color:var(--blue); font-size:14px; font-weight:760; }
    .article-nav__title { font-family:var(--serif); font-size:18px; line-height:1.45; }
    .article-nav__next { align-items:flex-end; text-align:right; }
    .article-nav__placeholder { min-height:86px; }
    .table-wrap { margin:0 0 22px; overflow:auto; border:1px solid var(--line); border-radius:10px; background:var(--panel); }
    table { width:100%; border-collapse:collapse; min-width:580px; font-size:15px; line-height:1.68; }
    th,td { padding:14px 16px; text-align:left; vertical-align:top; border-bottom:1px solid var(--line); }
    th { color:var(--text); background:var(--panel-2); font-size:14px; font-weight:760; }
    tbody tr:last-child td { border-bottom:0; }
    td { color:var(--muted); }
    td:first-child { color:var(--text); font-weight:600; }
    code { padding:2px 5px; border-radius:4px; background:var(--panel-2); color:var(--green); font:14px/1.5 var(--mono); overflow-wrap:anywhere; }
    pre { position:relative; overflow:auto; margin:0 0 24px; padding:22px; border-radius:12px; background:var(--code); color:#eaf0fb; box-shadow:inset 0 0 0 1px rgba(255,255,255,.06); }
    pre code { display:block; padding:0; background:transparent; color:inherit; font-size:14px; white-space:pre; }
    .copy { position:absolute; right:12px; top:11px; padding:5px 9px; border:1px solid rgba(255,255,255,.18); border-radius:7px; background:rgba(255,255,255,.08); color:#d9e5f6; cursor:pointer; font-size:13px; }
    .copy:hover { background:rgba(255,255,255,.16); }
    blockquote { margin:0 0 20px; padding:12px 16px; color:var(--muted); border-left:3px solid var(--blue); background:var(--panel-2); }
    hr { border:0; border-top:1px solid var(--line); margin:38px 0; }
    .checklist-list { padding-left:0 !important; list-style:none; }
    .checklist-list li { display:flex; gap:9px; }
    .checkmark { flex:0 0 17px; width:17px; height:17px; margin-top:5px; border:1px solid var(--line); border-radius:4px; color:var(--panel); background:var(--panel); line-height:15px; text-align:center; font-size:12px; }
    .source-ref { color:var(--muted); }
    .toc { border-left:1px solid var(--line); padding-left:18px; }
    .toc .side-head { margin-bottom:9px; }
    .toc .side-head__title { color:var(--soft); }
    .toc a { display:block; color:var(--muted); margin:7px 0; font-size:14px; line-height:1.5; text-decoration:none; }
    .toc a:not(.toc-sub) { margin:19px 0 8px; color:var(--text); font-weight:650; line-height:1.55; }
    .toc a:not(.toc-sub):first-child { margin-top:4px; }
    .toc .toc-sub { margin:4px 0; padding-left:22px; font-size:13px; line-height:1.65; }
    .toc a:hover,.toc a.is-active { color:var(--blue); }
    .empty-toc { color:var(--soft); font-size:14px; }
    .footer { margin-top:42px; padding-top:20px; border-top:1px solid var(--line); color:var(--soft); font-size:14px; }
    .footer a { color:var(--soft); }
    .footer a:hover { color:var(--blue); }
    .mobile-nav { display:none; }
    @media (max-width:1180px) { .layout { grid-template-columns:210px minmax(0,1fr); gap:32px; } .toc { display:none; } }
    @media (max-width:760px) { body { font-size:16px; } .topbar { height:auto; min-height:64px; gap:12px; flex-wrap:wrap; padding:10px 18px; } .topnav { display:none; } .search { width:min(270px,72vw); } .layout { display:block; padding:26px 18px 64px; } .side { display:none; } .mobile-nav { display:flex; gap:8px; overflow:auto; margin:0 0 22px; padding-bottom:4px; } .mobile-nav a { flex:0 0 auto; min-height:36px; padding:6px 10px; border:1px solid var(--line); border-radius:8px; color:var(--muted); font-size:14px; text-decoration:none; } .mobile-nav a.is-active { color:var(--blue); border-color:var(--blue); background:var(--blue-weak); } .home h1 { font-size:35px; } .article-body h1 { font-size:34px; } .article-body h2 { margin-top:42px; font-size:25px; } .entry-grid { grid-template-columns:1fr; } .entry { min-height:auto; } }
    @media print { .topbar,.side,.toc,.mobile-nav,.footer { display:none !important; } body { background:#fff; } .layout { display:block; padding:0; } .article,.home { display:none !important; } .article.is-open { display:block !important; } }
    /* Reader refresh: use the personal product system as the source of truth. */
    :root {
      color-scheme: light;
      --bg:#f2ebe0;
      --panel:#fbf6ee;
      --panel-2:#eee3d5;
      --line:#d7c8b7;
      --text:#2b2521;
      --muted:#665b53;
      --soft:#8a7768;
      --blue:#c22525;
      --blue-weak:#f3dfd9;
      --green:#476d5e;
      --code:#1a1816;
      --shadow:0 14px 34px rgba(63,47,34,.10);
      --radius:8px;
      --sans:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",Arial,sans-serif;
      --serif:"Noto Serif SC","Source Han Serif SC","Songti SC",serif;
    }
    [data-theme="dark"] {
      color-scheme: dark;
      --bg:#1a1816;
      --panel:#25211f;
      --panel-2:#302a27;
      --line:#4b4039;
      --text:#e8ded2;
      --muted:#c3b4a6;
      --soft:#9f8c7d;
      --blue:#e47062;
      --blue-weak:#4a2926;
      --green:#82b29b;
      --code:#100f0e;
      --shadow:0 16px 36px rgba(0,0,0,.28);
    }
    html { scroll-padding-top:92px; }
    body { font-size:18px; line-height:1.86; letter-spacing:.005em; }
    .topbar { min-height:74px; gap:20px; background:var(--bg); border-bottom:1px solid var(--line); backdrop-filter:none; }
    .brand { font-family:var(--serif); font-size:21px; font-weight:700; letter-spacing:.01em; }
    .topnav { gap:7px; }
    .topnav a { padding:8px 9px; border-bottom:2px solid transparent; border-radius:0; color:var(--muted); font-size:15px; }
    .topnav a:hover,.topnav a.is-active { color:var(--blue); background:none; border-bottom-color:var(--blue); }
    .search { width:min(328px,29vw); min-height:42px; border-radius:6px; background:var(--panel); font-size:15px; }
    .search-results { border-radius:8px; box-shadow:var(--shadow); }
    .search-result { border-bottom:1px solid var(--line); border-radius:0; padding:12px; }
    .search-result:last-child { border-bottom:0; }
    .search-result:hover { background:var(--panel-2); }
    .search-result b { font-family:var(--serif); font-size:17px; }
    .theme { width:auto; min-width:42px; border-radius:6px; font-size:16px; }
    .layout { max-width:1480px; grid-template-columns:234px minmax(0,820px) 208px; gap:52px; padding-top:48px; }
    .layout.is-home { grid-template-columns:234px minmax(0,920px); }
    .layout.is-home .toc { display:none; }
    .layout.is-home.is-primary-collapsed { grid-template-columns:58px minmax(0,1fr); }
    .layout.is-primary-collapsed { grid-template-columns:58px minmax(0,820px) 208px; }
    .layout.is-toc-collapsed { grid-template-columns:234px minmax(0,820px) 58px; }
    .layout.is-primary-collapsed.is-toc-collapsed { grid-template-columns:58px minmax(0,920px) 58px; }
    .side { top:104px; }
    .side-group { padding-bottom:26px; }
    .side-head__title { color:var(--text); font-family:var(--serif); font-size:15px; letter-spacing:.04em; }
    .side-toggle { border-color:var(--line); color:var(--soft); }
    .side-group p { color:var(--text); font-family:var(--serif); font-size:15px; letter-spacing:.04em; }
    .side-group a { border-left:2px solid transparent; margin:1px 0; padding:6px 10px; border-radius:0; font-size:15px; }
    .side-group a:hover,.side-group a.is-active { border-left-color:var(--blue); background:transparent; color:var(--blue); }
    .eyebrow,.article-group { color:var(--blue); font-size:13px; letter-spacing:.12em; text-transform:uppercase; }
    .home { max-width:920px; }
    .home h1 { max-width:none; font-family:var(--serif); font-size:clamp(42px,4.3vw,60px); font-weight:700; letter-spacing:-.035em; white-space:nowrap; }
    .home > p { max-width:760px; font-size:19px; line-height:1.75; }
    .entry-grid { display:block; border-top:1px solid var(--line); }
    .entry { display:grid; grid-template-columns:48px minmax(170px,1fr) minmax(230px,1.35fr) auto; align-items:center; min-height:132px; padding:22px 0; border:0; border-bottom:1px solid var(--line); border-radius:0; background:transparent; box-shadow:none; }
    .entry:hover { transform:none; border-color:var(--line); box-shadow:none; }
    .entry span { grid-row:1 / span 2; align-self:start; padding-top:4px; color:var(--blue); font-family:var(--serif); font-size:27px; line-height:1; }
    .entry h2 { grid-column:2; margin:0; font-family:var(--serif); font-size:26px; }
    .entry p { grid-column:3; grid-row:1 / span 2; margin:0; padding-right:14px; font-size:16px; }
    .entry .go { grid-column:4; grid-row:1 / span 2; color:var(--blue); font-size:15px; white-space:nowrap; }
    .quick { margin-top:40px; padding:28px 0 0; border:0; border-top:1px solid var(--line); border-radius:0; background:transparent; }
    .quick h2 { font-family:var(--serif); font-size:28px; }
    .quick p { max-width:680px; font-size:17px; }
    .quick a { margin:16px 10px 0 0; padding:7px 0; border-bottom:1px solid currentColor; border-radius:0; background:transparent; }
    .home-prompt { margin-top:40px; padding:24px 0 0; border:0; border-top:1px solid var(--line); border-radius:0; background:transparent; }
    .home-prompt h2 { font-family:var(--serif); font-size:25px; }
    .article { padding-bottom:72px; }
    .article-body h1 { font-family:var(--serif); font-size:clamp(39px,4vw,54px); font-weight:700; letter-spacing:-.035em; }
    .article-body h2 { margin-top:58px; padding-top:16px; border-top:1px solid var(--line); font-family:var(--serif); font-size:31px; font-weight:700; line-height:1.32; letter-spacing:-.02em; }
    .article-body h3 { margin-top:34px; font-family:var(--serif); font-size:23px; font-weight:700; }
    .article-body p { margin-bottom:20px; }
    .article-body ul,.article-body ol { margin-bottom:24px; }
    .table-wrap { border-radius:8px; background:var(--panel); }
    table { width:max-content; min-width:100%; table-layout:auto; font-size:15px; }
    th.table-cell-compact,td.table-cell-compact { min-width:8ch; white-space:nowrap; }
    th.table-cell-regular,td.table-cell-regular { min-width:14ch; white-space:nowrap; }
    th.table-cell-prose,td.table-cell-prose { min-width:28ch; max-width:42ch; white-space:normal; line-height:1.7; }
    th { background:var(--panel-2); }
    pre { margin-top:4px; border-radius:8px; }
    code { color:var(--green); }
    blockquote { border-left-color:var(--blue); }
    .toc { border-left-color:var(--line); }
    .toc p { color:var(--text); font-family:var(--serif); }
    .toc a { border-left:2px solid transparent; padding-left:9px; margin-left:-19px; }
    .toc a:hover,.toc a.is-active { border-left-color:var(--blue); color:var(--blue); }
    .footer { margin-top:18px; padding-top:18px; }
    mark.search-hit { padding:0 .08em; border-radius:2px; background:#f4cc8c; color:inherit; box-decoration-break:clone; -webkit-box-decoration-break:clone; }
    .training-embed { margin-top:36px; border-top:1px solid var(--line); padding-top:28px; }
    .training-embed summary { display:flex; align-items:baseline; justify-content:space-between; gap:18px; cursor:pointer; color:var(--blue); font-family:var(--serif); font-size:24px; font-weight:700; list-style:none; }
    .training-embed summary::-webkit-details-marker { display:none; }
    .training-embed summary small { color:var(--muted); font-family:var(--sans); font-size:14px; font-weight:500; }
    .training-embed[open] summary { margin-bottom:16px; }
    .training-embed__intro { display:flex; align-items:flex-start; justify-content:space-between; gap:18px; margin-bottom:16px; }
    .training-embed__intro p { margin:0; }
    .training-present { flex:0 0 auto; appearance:none; border:1px solid var(--blue); border-radius:999px; padding:8px 15px; background:transparent; color:var(--blue); font:600 14px/1 var(--sans); cursor:pointer; transition:background .16s,color .16s; }
    .training-present:hover,.training-present:focus { background:var(--blue); color:#fff; }
    .training-embed__frame-wrap { overflow:hidden; width:100%; aspect-ratio:16 / 9; border:1px solid var(--line); border-radius:8px; background:#071b34; }
    #training-frame { display:block; width:100%; height:100%; border:0; background:#071b34; }
    .training-lightbox[hidden] { display:none; }
    .training-lightbox { position:fixed; inset:0; z-index:1000; display:grid; place-items:center; padding:4vh 3vw; background:rgba(15,14,12,.96); }
    .training-lightbox__stage { width:min(94vw,calc(88vh * 16 / 9)); aspect-ratio:16 / 9; background:#071b34; box-shadow:0 24px 96px rgba(0,0,0,.42); }
    .training-lightbox__stage #training-frame { width:100%; height:100%; }
    .training-lightbox__close { position:absolute; top:20px; right:24px; appearance:none; border:1px solid rgba(255,255,255,.38); border-radius:999px; padding:9px 14px; background:rgba(255,255,255,.08); color:#fff; font:600 14px/1 var(--sans); cursor:pointer; }
    .training-lightbox__close:hover,.training-lightbox__close:focus { background:rgba(255,255,255,.18); }
    body.training-presenting { overflow:hidden; }
    @media (max-width:1500px) {
      .layout { grid-template-columns:220px minmax(0,1fr) 180px; gap:28px; padding-left:32px; padding-right:32px; }
      .layout.is-home { grid-template-columns:220px minmax(0,1fr); }
      .layout.is-home.is-primary-collapsed { grid-template-columns:58px minmax(0,1fr); }
      .layout.is-primary-collapsed { grid-template-columns:58px minmax(0,1fr) 180px; }
      .layout.is-toc-collapsed { grid-template-columns:220px minmax(0,1fr) 58px; }
      .layout.is-primary-collapsed.is-toc-collapsed { grid-template-columns:58px minmax(0,1fr) 58px; }
      .toc { display:block; }
    }
    @media (max-width:1050px) {
      .layout { grid-template-columns:210px minmax(0,1fr); gap:32px; }
      .layout.is-home { grid-template-columns:210px minmax(0,1fr); }
      .layout.is-primary-collapsed { grid-template-columns:58px minmax(0,1fr); }
      .toc { display:none; }
    }
    @media (max-width:760px) {
      body { font-size:17px; }
      .topbar { padding:10px 16px; }
      .search { width:min(265px,72vw); }
      .layout { padding:30px 18px 64px; }
      .home h1 { font-size:42px; white-space:normal; }
      .entry { grid-template-columns:40px minmax(0,1fr); gap:4px 12px; min-height:0; padding:20px 0; }
      .entry span { grid-row:1 / span 3; }
      .entry h2 { grid-column:2; font-size:24px; }
      .entry p { grid-column:2; grid-row:2; padding:0; font-size:16px; }
      .entry .go { grid-column:2; grid-row:3; margin-top:3px; }
      .home-prompt__action { margin-top:16px; }
      .article-nav { grid-template-columns:1fr; }
      .article-nav__next { align-items:flex-start; text-align:left; }
      .article-body h1 { font-size:40px; }
      .article-body h2 { font-size:28px; }
      .training-embed__intro { display:block; }
      .training-embed summary { flex-direction:column; align-items:flex-start; gap:4px; }
      .training-present { margin-top:14px; }
      .training-lightbox { padding:0; }
      .training-lightbox__stage { width:100vw; }
      .training-lightbox__close { top:12px; right:12px; }
    }
  
    .hint-touch { display:none; }
    @media (hover:none) and (pointer:coarse) { .hint-touch { display:inline; } .hint-desktop { display:none; } }
    .training-embed__frame-wrap, .training-lightbox__stage { position:relative; }
    .training-embed__frame-wrap #training-frame, .training-lightbox__stage #training-frame { position:absolute; top:0; left:0; width:1280px; height:720px; transform-origin:top left; }
    @media (max-width:760px) { .search-results { position:fixed; left:16px; right:16px; width:auto; top:118px; } }
    .training-newpage { white-space:nowrap; }
    .mobile-toc { width:100%; }
    .mobile-toc > summary { display:flex; align-items:center; gap:10px; min-height:40px; padding:6px 12px; border:1px solid var(--line); border-radius:8px; color:var(--text); font-weight:600; cursor:pointer; list-style:none; }
    .mobile-toc > summary::-webkit-details-marker { display:none; }
    .mobile-toc > summary::after { content:"▾"; margin-left:auto; color:var(--muted); }
    .mobile-toc[open] > summary::after { content:"▴"; }
    .mobile-toc__current { color:var(--muted); font-weight:400; font-size:14px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .mobile-toc__panel { margin-top:8px; padding:12px 14px; border:1px solid var(--line); border-radius:8px; background:var(--panel); max-height:70vh; overflow:auto; }
    .mobile-toc__panel .side-group { padding-bottom:10px; }
    .mobile-toc__panel .side-group > p { display:none; }
    .mobile-toc__panel a, .mobile-toc__home { display:block; padding:7px 4px; color:var(--muted); text-decoration:none; }
    .mobile-toc__panel a.is-active { color:var(--blue); }
    .mobile-toc__sections p { margin:8px 0 4px; font-weight:700; font-size:14px; }
    .mobile-toc__sections a { padding-left:14px; }
    @media (max-width:760px) {
      .topbar .search { flex:1 1 auto; width:100%; min-width:0; }
      .topbar .top-actions, .topbar .search-wrap { min-width:0; max-width:100%; }
      .topbar .top-actions { flex:1 1 auto; }
      .topbar .search-wrap { flex:1 1 auto; }
      .mobile-nav { display:block; position:sticky; top:var(--topbar-h, 126px); z-index:20; padding:8px 0; background:var(--bg); }
      .table-wrap { overflow:visible; border:0; background:transparent; }
      .table-wrap table, .table-wrap thead, .table-wrap tbody, .table-wrap tr, .table-wrap td { display:block; width:100%; min-width:0; max-width:none; }
      .table-wrap thead { display:none; }
      .table-wrap tr { margin:0 0 12px; padding:10px 14px; border:1px solid var(--line); border-radius:8px; background:var(--panel); }
      .table-wrap td { display:block; padding:6px 0; border:0; white-space:normal; overflow-wrap:break-word; }
      .table-wrap td + td { border-top:1px dashed var(--line); }
      .table-wrap td::before { content:attr(data-label); display:block; margin-bottom:2px; color:var(--soft); font-weight:600; font-size:13px; }
      .table-wrap td:first-child { font-weight:700; }
      .table-wrap td code { white-space:normal; overflow-wrap:normal; word-break:normal; }
    }
</style>
</head>
<body>
  <a class="skip-link" href="#main">跳到正文</a>
  <header class="topbar">
    <a class="brand" href="#home" data-home-link>AI 编程工作手册</a>
    <nav class="topnav" aria-label="主导航">
      <a href="#task" data-article-link="task">开始开发</a>
      <a href="#delivery" data-article-link="delivery">验证交付</a>
      <a href="#toolkit" data-article-link="toolkit">模板资料</a>
    </nav>
    <div class="top-actions">
      <div class="search-wrap">
        <input class="search" id="search" type="search" autocomplete="off" placeholder="搜索问题、模板或术语" aria-label="搜索手册" aria-controls="search-results" aria-expanded="false">
        <span class="search-key">/</span>
        <div class="search-results" id="search-results" aria-label="搜索结果"></div>
      </div>
      <button class="theme" id="theme" type="button" aria-label="切换深浅色">◐</button>
    </div>
  </header>
  <div class="layout is-home">
    <aside class="side side-primary" id="primary-nav" aria-label="文章目录">
      <div class="side-head"><p class="side-head__title">文章目录</p><button class="side-toggle" id="primary-nav-toggle" type="button" aria-expanded="true" aria-controls="primary-nav-content" aria-label="收起文章目录">收起</button></div>
      <div class="side-content" id="primary-nav-content">${sideNavigation}</div>
    </aside>
    <main id="main" tabindex="-1">
      <nav class="mobile-nav" aria-label="移动端导航">
        <details class="mobile-toc" id="mobile-toc">
          <summary>目录<span class="mobile-toc__current" id="mobile-toc-current"></span></summary>
          <div class="mobile-toc__panel">
            <a class="mobile-toc__home" href="#home" data-home-link="home">首页</a>
            ${sideNavigation}
            <div class="mobile-toc__sections" id="mobile-toc-sections"></div>
          </div>
        </details>
      </nav>
      <section class="home" id="home">
        <p class="eyebrow">AI 编程工作手册 · 开源</p>
        <h1>用 AI 编程工具完成开发任务</h1>
        <p>从理解需求、开发与修改，到验证、提交和交接。按你现在要做的事进入相应页面。</p>
        <div class="entry-grid">
          <a class="entry" href="#task" data-article-link="task"><span>01</span><h2>开始一个任务</h2><p>创建本地页面、修改已有功能、修复问题或制作原型。先确认范围，再让 Agent 给出计划。</p><b class="go">进入指南 →</b></a>
          <a class="entry" href="#delivery" data-article-link="delivery"><span>02</span><h2>验证并交付</h2><p>检查结果、运行测试、提交 PR；需要部署时，按项目已有流程完成。</p><b class="go">进入指南 →</b></a>
          <a class="entry" href="#toolkit" data-article-link="toolkit"><span>03</span><h2>查模板和资料</h2><p>查看项目资料，复制任务说明、验收记录和检查清单。</p><b class="go">查看资料 →</b></a>
        </div>
        <section class="quick">
          <h2>第一次使用：完成一个本地练习</h2>
          <p>使用模拟数据做一个简单页面。它不连接真实系统、不部署；完整示例会带你检查计划、结果和保存版本。</p>
          <a href="#first-page-example" data-article-link="first-page-example">按完整示例开始</a>
          <a href="#templates-7-第一个本地页面" data-article-link="templates-7-第一个本地页面">复制第一个本地页面提示词</a>
          <a href="#checklists-新手第一次练习" data-article-link="checklists-新手第一次练习">查看新手第一次练习检查</a>
        </section>
        <section class="home-prompt" aria-label="快速让 Agent 查手册">
          <div>
            <h2>让 Agent 先读这本手册</h2>
            <p>不想先找目录时，点击右侧按钮，把当前任务交给你正在用的 Agent 定位。</p>
          </div>
          <div class="home-prompt__action">
            <button class="home-prompt__copy" id="copy-handbook-prompt" type="button">复制给 Agent</button>
            <span class="home-prompt__status" id="copy-handbook-status" role="status" aria-live="polite"></span>
          </div>
        </section>
      </section>
      ${articleMarkup.trimStart()}
      <footer class="footer">更新于 2026-12-17</footer>
    </main>
    <aside class="side toc" id="toc" aria-label="当前文章目录">
      <div class="side-head"><p class="side-head__title">本页目录</p><button class="side-toggle" id="toc-toggle" type="button" aria-expanded="true" aria-controls="toc-content" aria-label="收起本页目录">收起</button></div>
      <div class="side-content" id="toc-content"><span class="empty-toc">打开一篇文章后显示目录</span></div>
    </aside>
  </div>
  <section class="training-lightbox" id="training-lightbox" aria-label="培训回看放映" aria-modal="true" role="dialog" hidden>
    <button type="button" class="training-lightbox__close" id="training-close">退出放映</button>
    <div class="training-lightbox__stage" id="training-stage"></div>
  </section>
  <script>
    const entries = ${searchIndex};
    const handbookQueryPrompt = ${JSON.stringify(handbookQueryPrompt)};
    const handbookPublicUrl = ${JSON.stringify(handbookPublicUrl)};
    const presentationBase64 = ${JSON.stringify(presentationBase64)};
    const articleElements = [...document.querySelectorAll('[data-article]')];
    const mainLinks = [...document.querySelectorAll('[data-article-link]')];
    const home = document.querySelector('.home');
    const layout = document.querySelector('.layout');
    const toc = document.getElementById('toc');
    const tocContent = document.getElementById('toc-content');
    const primaryNav = document.getElementById('primary-nav');
    const primaryNavToggle = document.getElementById('primary-nav-toggle');
    const tocToggle = document.getElementById('toc-toggle');
    const search = document.getElementById('search');
    const searchResults = document.getElementById('search-results');
    const themeButton = document.getElementById('theme');
    const trainingReview = document.getElementById('training-review');
    const trainingFrameWrap = document.querySelector('.training-embed__frame-wrap');
    const trainingFrame = document.getElementById('training-frame');
    const trainingPresent = document.getElementById('training-present');
    const trainingLightbox = document.getElementById('training-lightbox');
    const trainingStage = document.getElementById('training-stage');
    const trainingClose = document.getElementById('training-close');
    const handbookCopyButton = document.getElementById('copy-handbook-prompt');
    const handbookCopyStatus = document.getElementById('copy-handbook-status');
    let currentArticle = null;
    let pendingHighlight = '';
    let presentationLoaded = false;

    function updateLinks(id) {
      mainLinks.forEach((link) => link.classList.toggle('is-active', link.dataset.articleLink === id));
    }
    function setSideCollapsed(side, toggle, collapsed, layoutClass) {
      if (!side || !toggle) return;
      side.classList.toggle('is-collapsed', collapsed);
      layout.classList.toggle(layoutClass, collapsed);
      toggle.setAttribute('aria-expanded', String(!collapsed));
      toggle.setAttribute('aria-label', collapsed ? '展开' + (side === primaryNav ? '文章目录' : '本页目录') : '收起' + (side === primaryNav ? '文章目录' : '本页目录'));
      toggle.textContent = collapsed ? '展开' : '收起';
    }
    primaryNavToggle?.addEventListener('click', () => setSideCollapsed(primaryNav, primaryNavToggle, !primaryNav?.classList.contains('is-collapsed'), 'is-primary-collapsed'));
    tocToggle?.addEventListener('click', () => setSideCollapsed(toc, tocToggle, !toc?.classList.contains('is-collapsed'), 'is-toc-collapsed'));
    function buildToc(article, activeTarget = '') {
      const headings = [...article.querySelectorAll('h2,h3')];
      tocContent.innerHTML = headings.length ? headings.map((heading) => '<a class="' + (heading.tagName === 'H3' ? 'toc-sub ' : '') + (heading.id === activeTarget ? 'is-active' : '') + '" href="#' + heading.id + '">' + heading.textContent + '</a>').join('') : '<span class="empty-toc">本页没有二级目录</span>';
    }
    const mobileToc = document.getElementById('mobile-toc');
    const mobileTocSections = document.getElementById('mobile-toc-sections');
    const topbarEl = document.querySelector('.topbar');
    const syncTopbarHeight = () => document.documentElement.style.setProperty('--topbar-h', topbarEl.getBoundingClientRect().height + 'px');
    syncTopbarHeight();
    addEventListener('resize', syncTopbarHeight);
    const mobileTocCurrent = document.getElementById('mobile-toc-current');
    function updateMobileToc(article) {
      if (!mobileTocSections) return;
      const headings = article ? [...article.querySelectorAll('h2')] : [];
      mobileTocSections.innerHTML = headings.length ? '<p>本页小节</p>' + headings.map((heading) => '<a href="#' + heading.id + '">' + heading.textContent + '</a>').join('') : '';
      if (mobileTocCurrent) mobileTocCurrent.textContent = article ? '当前：' + (article.querySelector('h1')?.textContent || '') : '';
    }
    mobileToc?.addEventListener('click', (event) => {
      if (event.target.closest('a')) mobileToc.open = false;
    });
    function labelTableCells() {
      document.querySelectorAll('.table-wrap table').forEach((table) => {
        const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
        table.querySelectorAll('tbody tr').forEach((row) => {
          [...row.children].forEach((cell, index) => cell.setAttribute('data-label', heads[index] || ''));
        });
      });
    }
    labelTableCells();
    const deckWidth = 1280;
    const deckHeight = 720;
    function fitTrainingFrame() {
      if (!trainingFrame) return;
      const wrap = trainingFrame.parentElement;
      if (!wrap) return;
      const scale = wrap.clientWidth / deckWidth;
      trainingFrame.style.width = deckWidth + 'px';
      trainingFrame.style.height = deckHeight + 'px';
      trainingFrame.style.transform = 'scale(' + scale + ')';
    }
    addEventListener('resize', fitTrainingFrame);
    if (window.ResizeObserver) {
      const deckObserver = new ResizeObserver(fitTrainingFrame);
      if (trainingFrameWrap) deckObserver.observe(trainingFrameWrap);
      if (trainingStage) deckObserver.observe(trainingStage);
    }
    function clearHighlights(article) {
      article.querySelectorAll('mark.search-hit').forEach((mark) => mark.replaceWith(document.createTextNode(mark.textContent)));
      article.normalize();
    }
    function highlightQuery(article, query) {
      clearHighlights(article);
      const needle = query.trim();
      if (!needle) return;
      const lowerNeedle = needle.toLocaleLowerCase();
      const nodes = [];
      const collectTextNodes = (node) => {
        for (const child of node.childNodes) {
          if (child.nodeType === Node.TEXT_NODE && child.nodeValue.trim()) nodes.push(child);
          else if (child.nodeType === Node.ELEMENT_NODE && !['SCRIPT', 'STYLE', 'CODE', 'MARK'].includes(child.tagName)) collectTextNodes(child);
        }
      };
      collectTextNodes(article);
      let count = 0;
      nodes.forEach((node) => {
        if (count >= 12) return;
        const value = node.nodeValue;
        const index = value.toLocaleLowerCase().indexOf(lowerNeedle);
        if (index < 0) return;
        const fragment = document.createDocumentFragment();
        fragment.append(document.createTextNode(value.slice(0, index)));
        const mark = document.createElement('mark');
        mark.className = 'search-hit';
        mark.textContent = value.slice(index, index + needle.length);
        fragment.append(mark, document.createTextNode(value.slice(index + needle.length)));
        node.replaceWith(fragment);
        count += 1;
      });
    }
    function loadTrainingPresentation() {
      if (presentationLoaded) return;
      if (!trainingFrame) return;
      try {
        trainingFrame.srcdoc = decodeURIComponent(escape(atob(presentationBase64)));
        presentationLoaded = true;
        requestAnimationFrame(fitTrainingFrame);
      } catch {
        trainingFrame.replaceWith(Object.assign(document.createElement('p'), { textContent: '培训回看加载失败，请刷新页面后重试。' }));
      }
    }
    trainingReview?.addEventListener('toggle', (event) => {
      if (event.currentTarget.open) { loadTrainingPresentation(); requestAnimationFrame(fitTrainingFrame); }
    });
    function closeTrainingPresentation() {
      if (!trainingLightbox || !trainingFrameWrap || !trainingFrame) return;
      trainingFrameWrap.append(trainingFrame);
      requestAnimationFrame(fitTrainingFrame);
      trainingLightbox.hidden = true;
      document.body.classList.remove('training-presenting');
      trainingPresent?.focus();
    }
    trainingPresent?.addEventListener('click', () => {
      if (!trainingReview || !trainingFrame || !trainingLightbox || !trainingStage) return;
      if (!trainingReview.open) trainingReview.open = true;
      loadTrainingPresentation();
      trainingStage.append(trainingFrame);
      requestAnimationFrame(fitTrainingFrame);
      trainingLightbox.hidden = false;
      document.body.classList.add('training-presenting');
      trainingClose?.focus();
    });
    trainingClose?.addEventListener('click', closeTrainingPresentation);
    trainingLightbox?.addEventListener('click', (event) => { if (event.target === trainingLightbox) closeTrainingPresentation(); });
    function showArticle(id, target = id) {
      const article = document.getElementById('article-' + id);
      if (!article) return showHome();
      home.style.display = 'none';
      layout.classList.remove('is-home');
      articleElements.forEach((item) => item.classList.toggle('is-open', item === article));
      currentArticle = id;
      updateLinks(id);
      buildToc(article, target);
      updateMobileToc(article);
      highlightQuery(article, pendingHighlight);
      if (target !== id) {
        requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({ block: 'start', behavior: 'auto' }));
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      closeSearch();
    }
    function showHome() {
      home.style.display = 'block';
      layout.classList.add('is-home');
      articleElements.forEach((item) => item.classList.remove('is-open'));
      currentArticle = null;
      updateLinks('');
      tocContent.innerHTML = '<span class="empty-toc">打开一篇文章后显示目录</span>';
      updateMobileToc(null);
      window.scrollTo({ top: 0, behavior: 'auto' });
      closeSearch();
    }
    function closeSearch() {
      searchResults.classList.remove('is-open');
      search.setAttribute('aria-expanded', 'false');
      search.value = '';
    }
    function navigate(id, highlight = '') {
      pendingHighlight = highlight;
      const nextHash = '#' + id;
      if (location.hash === nextHash) syncRoute(); else location.hash = id;
    }
    function syncRoute() {
      const rawTarget = location.hash.replace('#', '');
      let target = rawTarget || 'home';
      try { target = decodeURIComponent(rawTarget) || 'home'; } catch { target = rawTarget || 'home'; }
      if (target === 'main') { document.getElementById('main')?.focus(); return; }
      if (target === 'home') return showHome();
      const exactArticle = articleElements.find((article) => article.dataset.article === target);
      if (exactArticle) return showArticle(target);
      const targetElement = document.getElementById(target);
      const targetArticle = targetElement?.closest('[data-article]');
      if (targetArticle) return showArticle(targetArticle.dataset.article, target);
      showHome();
    }
    mainLinks.forEach((link) => link.addEventListener('click', (event) => { event.preventDefault(); navigate(link.dataset.articleLink); }));
    document.querySelectorAll('[data-home-link]').forEach((link) => link.addEventListener('click', (event) => { event.preventDefault(); navigate('home'); }));
    async function copyText(text) {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return; }
      const textarea = document.createElement('textarea');
      textarea.value = text; textarea.style.position = 'fixed'; textarea.style.opacity = '0';
      document.body.appendChild(textarea); textarea.select();
      const copied = document.execCommand('copy');
      textarea.remove();
      if (!copied) throw new Error('copy failed');
    }
    function handbookPromptForPublicSite() {
      const url = handbookPublicUrl || (/^https?:$/.test(location.protocol) ? location.origin + location.pathname : '');
      if (!url || handbookQueryPrompt.includes(url)) return handbookQueryPrompt;
      return '手册地址：' + url + '\\n\\n' + handbookQueryPrompt;
    }
    handbookCopyButton?.addEventListener('click', async () => {
      try {
        await copyText(handbookPromptForPublicSite());
        handbookCopyButton.textContent = '已复制';
        handbookCopyStatus.textContent = '可粘贴';
      } catch {
        handbookCopyButton.textContent = '复制失败';
        handbookCopyStatus.textContent = '请手动复制';
      }
      setTimeout(() => { handbookCopyButton.textContent = '复制给 Agent'; handbookCopyStatus.textContent = ''; }, 1400);
    });
    document.querySelectorAll('pre').forEach((block) => {
      const button = document.createElement('button');
      button.className = 'copy'; button.type = 'button'; button.textContent = '复制'; button.setAttribute('aria-label', '复制代码');
      button.addEventListener('click', async () => {
        try { await copyText(block.querySelector('code')?.innerText || ''); button.textContent = '已复制'; }
        catch { button.textContent = '复制失败'; }
        setTimeout(() => { button.textContent = '复制'; }, 1200);
      });
      block.appendChild(button);
    });
    function escapeResultHtml(value) {
      return value.replace(/[&<>"']/g, (character) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#039;' }[character]));
    }
    function excerptFor(entry, query) {
      const at = entry.text.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
      const raw = at >= 0 ? entry.text.slice(Math.max(0, at - 38), at + query.length + 96) : entry.text.slice(0, 130);
      const escaped = escapeResultHtml(raw);
      const escapedQuery = escapeResultHtml(query).replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
      return escapedQuery ? escaped.replace(new RegExp(escapedQuery, 'ig'), '<mark>' + escapeResultHtml(query) + '</mark>') : escaped;
    }
    function renderResults(query) {
      const q = query.trim().toLowerCase();
      if (!q) { searchResults.classList.remove('is-open'); searchResults.innerHTML = ''; search.setAttribute('aria-expanded', 'false'); return; }
      const hits = entries.filter((entry) => (entry.title + ' ' + entry.articleTitle + ' ' + entry.group + ' ' + entry.tags.join(' ') + ' ' + entry.text).toLowerCase().includes(q)).slice(0, 12);
      searchResults.innerHTML = hits.length ? hits.map((entry) => {
        const verified = entry.lastVerified ? ' · 核验 ' + entry.lastVerified : '';
        return '<a class="search-result" href="#' + entry.id + '" data-search-link="' + entry.id + '" data-search-query="' + escapeResultHtml(query) + '"><small>' + (entry.group && entry.group !== entry.articleTitle ? entry.group + ' · ' : '') + entry.articleTitle + verified + '</small><b>' + entry.title + '</b><span>' + excerptFor(entry, query) + '</span></a>';
      }).join('') : '<div class="search-result"><b>没有找到结果</b><span>换一个更具体的任务、术语或问题试试。</span></div>';
      searchResults.classList.add('is-open');
      search.setAttribute('aria-expanded', 'true');
      searchResults.querySelectorAll('[data-search-link]').forEach((link) => link.addEventListener('click', (event) => { event.preventDefault(); navigate(link.dataset.searchLink, query); }));
    }
    search.addEventListener('input', () => renderResults(search.value));
    search.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') {
        const firstResult = searchResults.querySelector('[data-search-link]');
        if (firstResult) { event.preventDefault(); firstResult.focus(); }
      }
      if (event.key === 'Escape') { search.blur(); closeSearch(); }
    });
    document.addEventListener('keydown', (event) => { if (event.key === '/' && document.activeElement !== search) { event.preventDefault(); search.focus(); } if (event.key === 'Escape') { search.blur(); closeSearch(); } });
    document.addEventListener('click', (event) => { if (!event.target.closest('.search-wrap')) { searchResults.classList.remove('is-open'); search.setAttribute('aria-expanded', 'false'); } });
    function applyTheme(theme, persist = true) {
      const isDark = theme === 'dark';
      document.documentElement.dataset.theme = theme;
      themeButton.setAttribute('aria-pressed', String(isDark));
      themeButton.setAttribute('aria-label', isDark ? '切换到浅色模式' : '切换到深色模式');
      if (persist) localStorage.setItem('handbook-theme', theme);
    }
    themeButton.addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
    const savedTheme = localStorage.getItem('handbook-theme'); applyTheme(savedTheme || 'light', false);
    syncRoute();
    window.addEventListener('hashchange', syncRoute);
  </script>
</body>
</html>`;

await writeFile(outputPath, html, 'utf8');
await writeFile(agentIndexPath, `${JSON.stringify(agentIndex, null, 2)}\n`, 'utf8');
await writeFile(llmsPath, llms, 'utf8');
await mkdir(resolve(dirname(outputPath), 'content'), { recursive: true });
for (const article of articles) {
  await copyFile(resolve(sourceDir, article.file), resolve(dirname(outputPath), 'content', article.file));
}
console.log(`Built ${outputPath}`);
console.log(`Built ${agentIndexPath}`);
await writeFile(resolve(dirname(outputPath), 'training.html'), presentationDocument, 'utf8');
console.log(`Built ${llmsPath}`);
