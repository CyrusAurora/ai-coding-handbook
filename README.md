# AI 编程工作手册

一本按任务组织的中文手册，讲怎样用 AI 编程工具把一次需求做成可以验证、可以恢复的软件变更。

方法章节与具体工具无关：先写清任务，再看计划，再用独立证据验收，最后决定能不能继续。工具之间的差别集中在一章里，覆盖 Grok Build（原 Cursor）、Claude Code、OpenAI Codex、Google Antigravity 和 GitHub Copilot，内容按官方文档核对，并标明核对日期。

## 适合谁

- 产品、测试、运维和管理岗位：第一次用 AI 编程工具，想知道怎样提要求、怎样验收。
- 开发人员：想把 Agent 放进现有的分支、测试、审查和发布流程。
- 团队负责人：准备在团队里做一次 AI 编程试点，或者需要一份培训课件。

## 内容

| 章节 | 讲什么 |
|---|---|
| 开始开发 | 判断任务能不能交给 Agent，读懂项目，写任务说明和计划。 |
| 示例：完成第一个本地页面 | 用假数据做一个本地页面，完整走一遍计划、实现、验收和记录。 |
| 工具对比与快速上手 | 五款工具的入口、项目规则文件、MCP、权限与审查、近期更新和上手步骤。 |
| 验证与交付 | 验收证据、验收记录、PR、CI、部署和恢复。 |
| Agent 工作环境与项目资料 | 规则文件、Skill、MCP、Hooks 等部件怎样评估，成本和排错。 |
| 复制提示词 | 35 条按场景整理的提示词，各款工具都能直接使用。 |
| 检查清单 | 开始前、看计划、交付前的逐项检查。 |
| 术语、排错与边界 | 常见术语和常见问题。 |
| 资源与更新 | 官方文档、方法参考和全部资料来源。 |
| 培训回看 | 30 页课件，带每页备注，可直接用于团队培训。 |

## 在线阅读与本地预览

在线版：<https://cyrusaurora.github.io/ai-coding-handbook/>

站点是一个不依赖外部资源的静态页面，`site/_headers` 只在 Netlify 和 Cloudflare Pages 上生效，GitHub Pages 会忽略它；构建产物在 `site/`。本地预览：

```bash
npm test
python3 -m http.server 4173 --bind 127.0.0.1 --directory site
```

然后打开 `http://127.0.0.1:4173/`。需要 Node.js 22 或更高版本，没有其他依赖。

部署到任意静态托管服务时，把 `site/` 作为发布目录。构建时默认把上面的在线地址写进 `llms.txt`、`agent-index.json` 和“复制给 Agent”提示词；部署到其他地址时，设置 `HANDBOOK_URL` 环境变量换成那个地址。

## 给 Agent 使用

- `site/agent-index.json`：每篇文章和每个小节的标题、锚点、摘要和来源文件。每篇文章和每个小节都有 `url` 字段，是可以直接打开的线上地址；每篇文章还有 `markdown` 字段，指向该篇的 Markdown 原文。
- `site/llms.txt`：站点用途和主要入口。
- `content/`：逐篇 Markdown 正文。线上发布在 `<站点>/content/<文件名>`，例如 <https://cyrusaurora.github.io/ai-coding-handbook/content/01-开始开发.md>。

把站点地址交给你的 Agent，再说明当前任务，它可以先查索引，再引用相关章节。

## 目录结构

```text
content/   正文 Markdown，唯一内容源
scripts/   build.mjs 生成站点，verify.mjs 做静态检查
source/    培训课件（HTML 幻灯片）和课件图示
site/      生成的静态站点，不直接编辑
```

## 参与贡献

欢迎提交 Issue 和 PR：修正过时的工具信息、补充排错经验、改进提示词或课件。提交前请读 [CONTRIBUTING.md](CONTRIBUTING.md)，并运行 `npm test`。

## 许可证

- 正文、提示词、课件和图示（`content/`、`source/` 以及由它们生成的 `site/` 内容）采用 [CC BY 4.0](LICENSE-CONTENT) 许可：可以自由使用、修改和再分发，包括商业用途，需注明出处。
- 构建与检查脚本（`scripts/`）采用 [MIT](LICENSE) 许可。

手册中提到的产品名称和商标归各自所有者。
