# DSH 通用增强

[![DSH 通用增强图标](https://raw.githubusercontent.com/over04/dsh-general-enhancements/main/docs/icon.svg)](https://github.com/over04/dsh-general-enhancements/blob/main/docs/icon.svg)

## 功能

- **消息编辑**：放大对话输入框，在弹窗内多行编辑，保留 `/` 指令和 `@` 引用。回车换行，「保存」将草稿带回原输入框。
- **页面刷新**：从展开的左侧栏顶部刷新页面，首页和会话页均可使用。
- **模型响应统计**：逐请求显示累计下行量；思考、正文和模型生成的工具名及参数分别显示 Token 估算。
- **工具卡片**：折叠时预览输出或错误；连续成功的只读调用可合并展开；运行中显示已等时间和可读取的超时上限，结束后保留实际耗时。
- **终止工具**：一键终止当前批次的工具，Agent 继续当前轮。支持普通模式与 PTC。
- **待发送消息**：插话和排队消息共用 DSH 原生队列面板，送达前可编辑或撤回。

## Git 安装

安装 Web profile 的开发预览：

```sh
dsh plugin --profile web add git+https://github.com/over04/dsh-general-enhancements.git#dev
```

[兼容性报告](https://github.com/over04/dsh-general-enhancements/blob/dev/docs/dev/compatibility.md)
