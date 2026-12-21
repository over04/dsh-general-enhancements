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
| **插件更新** | 在「插件 → 发现」使用原生刷新，旁边可批量更新插件；也可从「已安装」的添加插件菜单进入。<br><a href="docs/screenshots/plugin-updates-discover.jpg"><img src="docs/screenshots/plugin-updates-discover.jpg" alt="Discover 原生工具栏实拍" width="300"></a> |

### 插件更新

- 「发现」右侧原生刷新按钮会跳过 DSH 本地缓存，重读当前自定义索引。它不会清除 HTTP 上游 CDN 缓存。支持 Git 索引的 DSH 可在「索引源」中使用 `git+https://github.com/over04/plugin-index.git?path=dsh-index-dev.json&ref=main` 来读取开发索引的远端 Git 引用；这里不会自动更改配置。
- 「全部更新」打开原生样式的确认弹窗，按列表调用 DSH 官方更新。只处理同来源、同发布通道的兼容版本。宿主在适用时尝试回退，回退失败、状态不明或遇到构建脚本审批时停止后续操作，不自动批准脚本。
- 也可从「已安装」的添加插件菜单检查更新。通用增强本身、内置插件和本地插件不进入批量队列。关闭或刷新浏览器不会自动续跑，已交给宿主的单项由宿主完成。

## Git 安装

```sh
dsh plugin --profile web add git+https://github.com/over04/dsh-general-enhancements.git#dev
```

[兼容性报告](https://github.com/over04/dsh-general-enhancements/blob/dev/docs/compatibility.md) · [插件图标](https://github.com/over04/dsh-general-enhancements/blob/main/docs/icon.svg)
