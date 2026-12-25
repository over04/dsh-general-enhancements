# DSH 通用增强

适用于桌面和移动浏览器的 DSH 通用增强插件。

[![DSH Web](https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-Web-2563eb)](#功能)
[![Git 安装](https://img.shields.io/badge/%E5%AE%89%E8%A3%85-Git-047857)](#git-安装)
[![DSH >=0.2.2-rc.5 <=0.4.0-alpha.1](https://img.shields.io/badge/DSH-%3E%3D0.2.2--rc.5%20%3C%3D0.4.0--alpha.1-6d28d9)](docs/compatibility.md)

## 功能

| 功能 | 说明与实拍 |
| :--- | :--- |
| **消息编辑与继续** | 原生输入框支持展开编辑，保留 `/` 指令和 `@` 引用。回车换行，保存后收起并保留草稿。手动停止后，留空输入框，点击「▶ 继续」即可接着执行，不会替你发送「继续」。有排队消息时，按钮改为按原顺序发送队列。输入文字或添加附件后照常发送。<br><a href="docs/screenshots/composer.webp"><img src="docs/screenshots/composer.webp" alt="消息编辑实拍" width="300"></a> |
| **页面刷新** | 左侧栏顶部提供页面刷新入口，适用于首页和会话页。<br><a href="docs/screenshots/page-refresh.webp"><img src="docs/screenshots/page-refresh.webp" alt="页面刷新实拍" width="300"></a> |
| **模型响应统计** | 每次请求分别显示上行（↑）、下行（↓）流量和 Token 估算值。刷新页面后清除已完成请求的读数。<br><a href="docs/screenshots/response-metrics.webp"><img src="docs/screenshots/response-metrics.webp" alt="模型响应统计实拍" width="300"></a> |
| **工具卡片** | 折叠时显示输出或错误摘要。连续成功的只读调用支持合并展开。运行中显示等待时间和已知时限，完成后显示耗时。<br><a href="docs/screenshots/tool-presentation.webp"><img src="docs/screenshots/tool-presentation.webp" alt="工具卡片实拍" width="300"></a> |
| **终止工具** | 普通工具和 PTC 内部工具的卡片均提供终止按钮。终止当前批次后，Agent 继续下一步。<br><a href="docs/screenshots/tool-interrupt.webp"><img src="docs/screenshots/tool-interrupt.webp" alt="终止工具实拍" width="300"></a> |
| **待发送消息** | 插话和排队消息共用原生队列面板，送达前支持编辑与撤回。<br><a href="docs/screenshots/pending-messages.webp"><img src="docs/screenshots/pending-messages.webp" alt="待发送消息实拍" width="300"></a> |
| **插件更新** | 「插件 → 已安装 → 更新」支持强制刷新、批量选择和查看更新进度。<br><a href="docs/screenshots/plugin-updates.webp"><img src="docs/screenshots/plugin-updates.webp" alt="插件更新实拍" width="300"></a> |

### 插件更新

- **检查更新**：候选版本来自同一来源和发布通道，并符合当前 DSH 版本。检查结果缓存 10 分钟。「强制刷新」立即重新检查。[无可用更新](docs/screenshots/plugin-updates-empty.webp)和[检查失败](docs/screenshots/plugin-updates-failed.webp)分别显示，失败项支持重试。
- **批量安装**：「更新所选」只安装已勾选且通过校验的版本。目标版本变化后需重新勾选，构建脚本由 DSH 原生页面审批。
- **进度恢复**：关闭窗口不影响当前任务。同一标签页刷新后恢复[更新进度](docs/screenshots/plugin-updates-reconnect.webp)，断线重连不会重复安装。「完成当前项后停止」跳过剩余项目。
- **索引刷新**：「发现」页的刷新按钮重新下载并校验索引。公开 GitHub 分支优先按最新提交读取，查询失败时回退到原地址。

## Git 安装

```sh
dsh plugin --profile web add git+https://github.com/over04/dsh-general-enhancements.git#dev
```

[兼容性报告](https://github.com/over04/dsh-general-enhancements/blob/dev/docs/compatibility.md) · [插件图标](https://github.com/over04/dsh-general-enhancements/blob/dev/docs/icon.svg) · [插件索引](https://github.com/over04/plugin-index)
