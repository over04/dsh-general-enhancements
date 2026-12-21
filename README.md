# DSH 通用增强

适用于桌面和移动浏览器的 DSH 通用增强。

[![DSH Web](https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-Web-2563eb)](#功能)
[![Git 安装](https://img.shields.io/badge/%E5%AE%89%E8%A3%85-Git-047857)](#git-安装)
[![DSH >=0.2.2-rc.5 <0.3.0-0 || 0.3.0-rc.4](https://img.shields.io/badge/DSH-%3E%3D0.2.2--rc.5%20%3C0.3.0--0%20%7C%7C%200.3.0--rc.4-6d28d9)](docs/compatibility.md)

## 功能

| 功能 | 说明与实拍 |
| :--- | :--- |
| **消息编辑** | 展开原生对话输入框，多行编辑时保留 `/` 指令和 `@` 引用。回车换行，「保存」收起输入框并保留草稿。<br><a href="docs/screenshots/composer.webp"><img src="docs/screenshots/composer.webp" alt="消息编辑实拍" width="300"></a> |
| **页面刷新** | 从展开的左侧栏顶部刷新页面，首页和会话页均可使用。<br><a href="docs/screenshots/page-refresh.webp"><img src="docs/screenshots/page-refresh.webp" alt="页面刷新实拍" width="300"></a> |
| **模型响应统计** | 逐请求统计上行（↑）和下行（↓）流量，与输出 Token 估算一起靠右显示并平滑更新。思考、正文和工具调用分别估算 Token；已完成的读数在刷新后清除。<br><a href="docs/screenshots/response-metrics.webp"><img src="docs/screenshots/response-metrics.webp" alt="模型响应统计实拍" width="300"></a> |
| **工具卡片** | 折叠时预览输出或错误；连续成功的只读调用可合并展开；运行中显示已等时间和可读取的超时上限。完成后的耗时按 DSH 工具记录计算，刷新后可重新显示。<br><a href="docs/screenshots/tool-presentation.webp"><img src="docs/screenshots/tool-presentation.webp" alt="工具卡片实拍" width="300"></a> |
| **终止工具** | 一键终止当前批次的工具，Agent 继续当前轮。普通工具和 PTC 的 `run_code` 均从对应工具卡片的标题栏右侧终止。<br><a href="docs/screenshots/tool-interrupt.webp"><img src="docs/screenshots/tool-interrupt.webp" alt="终止工具实拍" width="300"></a> |
| **待发送消息** | 插话和排队消息共用 DSH 原生队列面板，送达前可编辑或撤回。<br><a href="docs/screenshots/pending-messages.webp"><img src="docs/screenshots/pending-messages.webp" alt="待发送消息实拍" width="300"></a> |
| **插件更新** | 「已安装」顶部支持全部更新，刷新网页会恢复同一个进度窗口。<br><a href="docs/screenshots/plugin-updates-installed.jpg"><img src="docs/screenshots/plugin-updates-installed.jpg" alt="已安装页的全部更新实拍" width="300"></a> |

### 插件更新

- 在「已安装」顶部点击「全部更新」，确认列表后由 DSH 逐项处理。只更新同来源、同发布通道的兼容插件；宿主在适用时尝试回退，构建脚本仍需在原生界面批准。
- 在「已安装 → 全部更新」里逐个勾选、全选或清空选择。点击「开始更新（N）」才执行，只更新勾选的插件。
- 更新状态保留在运行中的 DSH 宿主。同一个浏览器标签页刷新后会自动恢复原来的确认、进度或结果窗口，尚未确认的勾选也会保留，已确认的队列继续运行，不会重新开始。重启 DSH 宿主不会自动重试旧队列。[测试中刷新后恢复进度的窗口](docs/screenshots/plugin-updates-reconnect.jpg)。
- 「发现」仍使用原生刷新按钮：它跳过 DSH 本地索引缓存，但不清除 HTTP 上游 CDN 缓存。支持 Git 的 DSH 可将公开的 Git 索引配为仓库引用，例如 `git+https://github.com/over04/plugin-index.git?path=dsh-index-dev.json&ref=main`；本功能不修改索引配置。

## Git 安装

```sh
dsh plugin --profile web add git+https://github.com/over04/dsh-general-enhancements.git#dev
```

[兼容性报告](https://github.com/over04/dsh-general-enhancements/blob/dev/docs/compatibility.md) · [插件图标](https://github.com/over04/dsh-general-enhancements/blob/main/docs/icon.svg)
