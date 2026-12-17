import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '..');
const contentDir = resolve(repoRoot, 'content');
const siteDir = resolve(repoRoot, 'site');
const presentationAssetDir = resolve(repoRoot, 'source/assets');
const presentationAssetNames = [
  'ai-coding-flow.svg',
  'ai-coding-pipeline.svg',
  'ai-coding-harness.svg',
];

const sourceFiles = (await readdir(contentDir)).filter((name) => name.endsWith('.md') && /^\d{2}-/.test(name)).sort();
const sourceContents = await Promise.all(sourceFiles.map((name) => readFile(resolve(contentDir, name), 'utf8')));
const contentByFile = new Map(sourceFiles.map((name, index) => [name, sourceContents[index]]));
const html = await readFile(resolve(siteDir, 'index.html'), 'utf8');
const agentIndex = JSON.parse(await readFile(resolve(siteDir, 'agent-index.json'), 'utf8'));
const llms = await readFile(resolve(siteDir, 'llms.txt'), 'utf8');
const presentation = await readFile(resolve(repoRoot, 'source/AI编程方法论课件.html'), 'utf8');
const presentationControls = (presentation.match(/<script id="presentation-controls">([\s\S]*?)<\/script>/) || ['', ''])[1];
const presentationAssetStats = await Promise.all(presentationAssetNames.map(async (name) => {
  try {
    return { name, size: (await stat(resolve(presentationAssetDir, name))).size };
  } catch {
    return { name, size: 0 };
  }
}));
const readerHtml = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
const renderedTableCells = [...html.matchAll(/<(?:th|td)\b([^>]*)>/g)].map((match) => match[1]);

const failures = [];
const requireCheck = (condition, message) => { if (!condition) failures.push(message); };

sourceContents.forEach((content, index) => {
  const name = sourceFiles[index];
  requireCheck(/^---\n[\s\S]*?last_verified:\s*\d{4}-\d{2}-\d{2}[\s\S]*?---/m.test(content), `${name} 缺少 last_verified 元数据`);
  requireCheck(/^#\s+.+/m.test(content), `${name} 缺少一级标题`);
});

const promptSource = contentByFile.get('04-任务模板.md') || '';
const taskSource = contentByFile.get('01-做一个任务.md') || '';
const checklistSource = contentByFile.get('05-检查清单.md') || '';
const resourceSource = contentByFile.get('06-资源与更新.md') || '';
const glossarySource = contentByFile.get('07-术语排错与边界.md') || '';
const nonPromptTextBlocks = sourceFiles
  .filter((name) => name !== '04-任务模板.md')
  .filter((name) => /^```text$/m.test(contentByFile.get(name) || ''));
const promptCount = (promptSource.match(/^```text$/gm) || []).length;
const promptCategories = [
  '开始前：先把任务说清楚',
  '新建或改造：让 Agent 先给计划',
  '排错：先收集事实',
  '验证与交付：留下能复查的证据',
  '资料与协作：让后续的人能接上',
];
const promptHeadingNumbers = [...promptSource.matchAll(/^###\s+(\d+)\.\s+/gm)].map((match) => Number(match[1]));
const officialSection = resourceSource.split('## 主要参考')[0] || '';
const toolsSource = contentByFile.get('10-工具对比与快速上手.md') || '';
const methodFiles = ['01-做一个任务.md', '02-把任务交付出去.md', '03-工具模板与资料.md', '04-任务模板.md', '05-检查清单.md', '07-术语排错与边界.md', '09-示例-完成第一个本地页面.md'];
const officialDocs = ['https://docs.grok.com/build', 'https://code.claude.com/docs/zh-CN/overview', 'https://learn.chatgpt.com/docs/codex/cli', 'https://antigravity.google/docs', 'https://docs.github.com/en/copilot'];
const identifierPattern = /\/workspace\/|\/Users\/[A-Za-z]|\/home\/[a-z]|C:\\Users\\[A-Za-z]/;
const humanizerPatterns = [
  [/不是[\s\S]{0,80}?而是/, '正文仍有公式化“不是……而是……”表达'],
  [/不仅[\s\S]{0,80}?而且/, '正文仍有公式化“不仅……而且……”表达'],
  [/——/, '正文仍有中文长破折号'],
];

requireCheck(/^title:\s*复制提示词\s*$/m.test(promptSource), '提示词文章没有改为“复制提示词”');
requireCheck(promptCount >= 28, `复制提示词数量不足：当前 ${promptCount} 条，至少需要 28 条`);
requireCheck(promptCategories.every((title) => promptSource.includes(`## ${title}`)), '复制提示词缺少约定的场景分类');
requireCheck(promptHeadingNumbers.length === promptCount && promptHeadingNumbers.every((number, index) => number === index + 1), '复制提示词编号不连续或存在未编号提示词');
requireCheck(nonPromptTextBlocks.length === 0, `可复制提示词仍分散在：${nonPromptTextBlocks.join('、')}`);
requireCheck(!checklistSource.includes('## 词语速查'), '检查清单仍重复完整术语表');
requireCheck(taskSource.includes('### 面向 Agent 的资料格式') && taskSource.includes('Markdown') && taskSource.includes('HTML') && taskSource.includes('CSV、JSON'), '开始开发缺少面向 Agent 的资料格式说明');
requireCheck(glossarySource.includes('## 常见术语'), '术语页缺少唯一的术语解释表');
const glossaryTable = glossarySource.split('## 先做排错')[0] || '';
requireCheck(glossaryTable.includes('| Harness |') && glossaryTable.includes('| Loop |') && glossaryTable.includes('| Hooks |'), '术语页缺少 Harness、Loop 或 Hooks 的通用定义');
requireCheck(!/\| (?:Prompt|Context|Harness|Loop) \|[^\n]*Cursor/.test(glossaryTable), 'Prompt、Context、Harness、Loop 的术语解释仍绑定 Cursor');
requireCheck(officialSection.includes('## 官方文档') && officialDocs.every((url) => officialSection.includes(url)), '资源页顶部缺少五款工具的官方文档');
requireCheck(resourceSource.includes('## 资料来源'), '资源页缺少资料来源清单');
requireCheck((toolsSource.match(/核对日期 2026-\d{2}/g) || []).length >= 6 && toolsSource.includes('## 最近两个月的更新'), '工具对比章节缺少逐个工具的核对日期或近期更新');
methodFiles.forEach((name) => {
  requireCheck(!/Grok Build|Cursor|Claude Code|Codex|Antigravity|Copilot|Gemini|GPT-/.test(contentByFile.get(name) || ''), `${name} 是方法章节，不应写具体工具名；工具差异放在“工具对比与快速上手”`);
});
requireCheck(!/book\.aibuzhiyu\.com|huasheng\.ai\/orange-books|waytoagi\.feishu\.cn\/wiki\/Pxj8wsMmOii7ZSkN0mYc8xdtnHb/.test(resourceSource), '阅读资料仍保留已移除链接');
requireCheck(resourceSource.includes('https://free-for.dev/#/'), '阅读资料缺少 free-for.dev');
requireCheck(/\|.*gstack.*\|/i.test(resourceSource) && /\|.*ponytail.*\|/i.test(resourceSource) && /\|.*Agent-Reach.*\|/i.test(resourceSource), '谨慎评估资源没有收进下方表格');
humanizerPatterns.forEach(([pattern, message]) => {
  requireCheck(!pattern.test(sourceContents.join('\n')) && !pattern.test(presentation), message);
});
requireCheck(!identifierPattern.test(sourceContents.join('\n')) && !identifierPattern.test(html) && !identifierPattern.test(presentation), '正文、站点或课件仍含本机路径');

requireCheck(agentIndex.articles.length === sourceFiles.length, 'agent-index.json 与 Markdown 篇数不一致');
requireCheck(agentIndex.sections.length > 0, 'agent-index.json 没有可定位的小节');
requireCheck(agentIndex.articles.some((article) => article.id === 'first-page-example'), 'Agent 索引缺少本地页面示例');
requireCheck(agentIndex.sections.every((section) => section.id && section.source && section.lastVerified), 'Agent 索引存在缺少锚点、来源或核验日期的小节');
requireCheck(llms.includes('agent-index.json') && llms.includes('第一个本地页面示例'), 'llms.txt 缺少 Agent 入口或新手示例');
requireCheck(html.includes('agent-index.json') && html.includes('llms.txt'), 'HTML 缺少机器可读入口');
requireCheck(html.includes('data-search-link') && html.includes('targetElement?.closest') && html.includes('scrollIntoView'), 'HTML 缺少精确搜索或深链接逻辑');
requireCheck(html.includes('id="primary-nav-toggle"') && html.includes('id="toc-toggle"') && html.includes('is-primary-collapsed') && html.includes('is-toc-collapsed'), '目录缺少左右两侧的折叠状态和控制按钮');
requireCheck(html.includes('id="toc-content"') && html.includes('tocContent.innerHTML') && html.includes("toc { display:block; }"), '正文右侧目录没有在桌面窄屏中保留或无法动态更新');
requireCheck(html.includes('id="copy-handbook-prompt"') && html.includes('handbookQueryPrompt'), '首页缺少手册检索提示词的一键复制入口');
requireCheck(html.includes('handbookPromptForPublicSite') && html.includes('location.origin') && !promptSource.includes('[当前任务]'), '首页手册检索提示词必须自动带上站点地址且不能要求用户填充任务占位符');
requireCheck(!resourceSource.includes('让 Cursor 帮你查手册'), '资源页仍重复展示手册检索提示词入口');
requireCheck((html.match(/class="article-nav"/g) || []).length === sourceFiles.length && html.includes('上一章') && html.includes('下一章'), '正文页缺少完整的上一章/下一章导航');
requireCheck(html.includes('用 AI 编程工具完成开发任务') && !html.includes('从当前任务开始，查到能执行为止。'), '首页标题没有改为清晰的任务导向表达');
requireCheck(html.includes("layout.classList.remove('is-home')") && html.includes("layout.classList.add('is-home')"), '首页没有切换独立的阅读布局状态');
requireCheck(html.includes('@media (max-width:1500px)') && html.includes('.layout.is-home .toc'), '桌面阅读布局没有在窄屏或首页让出正文宽度');
requireCheck(html.includes('table-cell-compact') && html.includes('table-cell-regular') && html.includes('table-cell-prose'), '表格没有按内容长度输出列宽类型');
requireCheck(html.includes('white-space:nowrap') && html.includes('min-width:28ch') && html.includes('max-width:42ch'), '表格没有为短值与说明文字提供不同的阅读宽度');
requireCheck(renderedTableCells.length > 0 && renderedTableCells.every((attributes) => /table-cell-(?:compact|regular|prose)/.test(attributes)), '存在没有明确阅读宽度类型的表格单元格');
requireCheck(!/CURSOR\.md/.test(readerHtml), '读者页面仍包含未支持的 CURSOR.md 约定');
requireCheck(readerHtml.includes('AGENTS.md') && readerHtml.includes('.cursor/rules') && readerHtml.includes('CLAUDE.md'), '读者页面缺少项目规则文件说明');
requireCheck(html.includes('training-frame') && html.includes('presentationBase64'), 'HTML 缺少嵌入式培训回看');
requireCheck(html.includes('id="training-review"') && html.includes("event.currentTarget.open") && !html.includes("if (id === 'training') loadTrainingPresentation();"), '培训回看没有保持按需加载');
requireCheck(!/fonts\.googleapis|fonts\.gstatic/.test(html), 'HTML 仍依赖外部字体');
requireCheck(!/unpkg\.com\/lucide|lucide\.createIcons/.test(presentation), '培训 PPT 仍依赖未固定版本的远程脚本');
presentationAssetNames.forEach((name) => {
  requireCheck(presentation.includes(`src="assets/${name}"`), `培训 PPT 缺少 ${name} 图片引用`);
});
presentationAssetStats.forEach(({ name, size }) => {
  requireCheck(size > 2_000, `培训 PPT 图片 ${name} 不存在或文件异常`);
});
requireCheck(!/openSpeaker|演讲者备注窗|numberBuffer|openJump|id="nav"/.test(presentation), '培训 PPT 仍保留演讲者或页码跳转功能');
requireCheck(presentation.includes('class="deck-hint"') && presentation.includes('← / →') && presentation.includes('切换页面'), '培训 PPT 缺少左右方向键提示');
requireCheck(presentationControls.includes("document.querySelector('.deck-modal.open')") && presentationControls.includes("if (modalOpen)"), '培训 PPT 的备注层没有隔离翻页操作');
const embeddedPresentationMatch = html.match(/const presentationBase64 = "([A-Za-z0-9+/=]+)";/);
const embeddedPresentation = embeddedPresentationMatch ? Buffer.from(embeddedPresentationMatch[1], 'base64').toString('utf8') : '';
requireCheck(Boolean(embeddedPresentationMatch), 'HTML 缺少可解码的嵌入式培训内容');
requireCheck(!/unpkg\.com\/lucide|lucide\.createIcons/.test(embeddedPresentation), '嵌入式培训 PPT 仍依赖未固定版本的远程脚本');
requireCheck(!/github\.com\/(?:tanweai\/pua|Panniantong\/Agent-Reach|asgeirtj\/system_prompts_leaks)/.test(embeddedPresentation), '嵌入式培训 PPT 仍含未推荐资源链接');
requireCheck(!/openSpeaker|演讲者备注窗|numberBuffer|openJump|id="nav"/.test(embeddedPresentation), '嵌入式培训 PPT 仍保留演讲者或页码跳转功能');
requireCheck(!/src="assets\/ai-coding-(?:flow|pipeline|harness)\.svg"/.test(embeddedPresentation), '嵌入式培训 PPT 的图片没有离线内嵌');
requireCheck(html.includes('aspect-ratio:16 / 9') && html.includes('id="training-present"') && html.includes('id="training-lightbox"'), '培训回看没有提供 16:9 放映体验');
requireCheck(!/来源与维护/.test(readerHtml), '读者页面仍出现来源维护噪音');

if (failures.length) {
  console.error('手册静态验收失败：');
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log(`手册静态验收通过：${sourceFiles.length} 篇文章、${agentIndex.sections.length} 个可定位小节。`);
