<h1 align="center">DSH 通用增强</h1>

<p align="center">适用于桌面和移动浏览器的 DSH 通用增强。</p>

<p align="center">
  <a href="#功能"><img alt="平台：DSH Web" src="https://img.shields.io/badge/DSH-Web-2563eb"></a>
  <a href="#git-安装"><img alt="安装方式：Git" src="https://img.shields.io/badge/%E5%AE%89%E8%A3%85-Git-047857"></a>
  <a href="https://github.com/over04/dsh-general-enhancements/blob/dev/docs/dev/compatibility.md"><img alt="兼容性报告" src="https://img.shields.io/badge/%E5%85%BC%E5%AE%B9%E6%80%A7-%E6%B5%8B%E8%AF%95%E6%8A%A5%E5%91%8A-6d28d9"></a>
</p>

<p align="center"><a href="#功能">功能</a> · <a href="#git-安装">Git 安装</a> · <a href="#界面示例">界面示例</a></p>

## 功能

| 功能 | 说明 |
| :--- | :--- |
| **消息编辑** | 放大对话输入框，在弹窗内多行编辑，保留 `/` 指令和 `@` 引用。回车换行，「保存」将草稿带回原输入框。 |
| **页面刷新** | 从展开的左侧栏顶部刷新页面，首页和会话页均可使用。 |
| **模型响应统计** | 逐请求显示累计下行量；思考、正文和模型生成的工具名及参数分别显示 Token 估算。 |
| **工具卡片** | 折叠时预览输出或错误；连续成功的只读调用可合并展开；运行中显示已等时间和可读取的超时上限，结束后保留实际耗时。 |
| **终止工具** | 一键终止当前批次的工具，Agent 继续当前轮。支持普通模式与 PTC。 |
| **待发送消息** | 插话和排队消息共用 DSH 原生队列面板，送达前可编辑或撤回。 |

## Git 安装

安装 Web profile 的开发预览：

```sh
dsh plugin --profile web add git+https://github.com/over04/dsh-general-enhancements.git#dev
```

[兼容性报告](https://github.com/over04/dsh-general-enhancements/blob/dev/docs/dev/compatibility.md) · [插件图标](https://github.com/over04/dsh-general-enhancements/blob/main/docs/icon.svg)

## 界面示例

**工具卡片** · 批量读取自动归组；命令折叠时显示输出摘要，右侧显示耗时和 Token 估算。

[![DSH 工具卡片显示文件读取分组、输出预览、耗时和累计下行量](docs/screenshots/tool-cards.webp)](docs/screenshots/tool-cards.webp)

<details>
<summary>展开查看多行消息编辑</summary>

[![DSH 消息编辑弹窗支持多行输入，下方为保存按钮](docs/screenshots/composer.webp)](docs/screenshots/composer.webp)

</details>

<sub>实拍：DSH Web 0.2.3-alpha.3 · 通用增强 0.1.0-dev.24 · 本地演示会话</sub>
