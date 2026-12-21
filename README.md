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
| **插件更新** | 在「插件 → 已安装 → 更新」打开更新窗口，可强制刷新、勾选插件、收起进度。<br><a href="docs/screenshots/plugin-updates.webp"><img src="docs/screenshots/plugin-updates.webp" alt="插件更新窗口" width="300"></a> |

### 插件更新

- 点「更新」查看候选或[暂无更新提示](docs/screenshots/plugin-updates-empty.webp)。宿主按来源缓存 10 分钟，点击「强制刷新」可立即重新检查。[检查失败](docs/screenshots/plugin-updates-failed.webp)时可点「重试」，未核实的旧候选不能安装。
- 点「更新所选」才开始。刷新保留未变化项的勾选，新增、变更目标须重新勾选。只处理同来源、同发布通道的兼容版本，构建脚本仍由用户在 DSH 原生页面批准。
- 关闭窗口后任务仍会继续，同一标签页可重新查看[更新进度](docs/screenshots/plugin-updates-reconnect.webp)。「完成当前项后停止」会跳过余项。网页重载会找回任务，断线后只查询原任务。重启宿主不会自动重试安装。
- 若网页和宿主的插件版本不一致，请重新加载 DSH。
- 「发现」保留顶部刷新图标，点击时对当前 HTTP 索引请求上游重新验证；对可识别的公开 GitHub Raw 分支索引，先读取 GitHub 的分支提交，再按提交读取索引，避开分支地址的旧缓存；查询不可用时尝试无缓存请求。不改索引配置，仍由 DSH 校验并显示索引。不保证未同步的版本能提前出现；Git 索引仍由 DSH 重新读取所选引用。

## Git 安装

```sh
dsh plugin --profile web add git+https://github.com/over04/dsh-general-enhancements.git#dev
```

[兼容性报告](https://github.com/over04/dsh-general-enhancements/blob/dev/docs/compatibility.md) · [插件图标](https://github.com/over04/dsh-general-enhancements/blob/main/docs/icon.svg)
