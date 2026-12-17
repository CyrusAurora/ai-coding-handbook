# 项目规则

这个仓库是《AI 编程工作手册》：`content/` 中的 Markdown 是唯一内容源，`scripts/build.mjs` 生成 `site/index.html`、`site/agent-index.json` 和 `site/llms.txt`。

## 修改前

- 先读要改的 Markdown 和同类章节，做最小改动。不要直接改 `site/`。
- 提示词只放在 `content/04-任务模板.md`，术语只放在 `content/07-术语排错与边界.md`，工具差异只放在 `content/10-工具对比与快速上手.md`。
- 方法章节（01、02、03、04、05、07、09）不写具体工具名称。
- 工具功能、命令、版本、价格必须来自当天打开的官方文档或更新日志；改动后同步第 10 章的核对日期和第 06 章的资料来源。
- 不写入密钥、真实数据、个人信息或本机路径。

## 验证

```bash
npm test
git diff --check
```

`npm test` 会检查脚本语法、重新构建站点并运行 `scripts/verify.mjs`。改动页面样式或课件后，再在浏览器里检查桌面和手机宽度下的显示。
