# 开发

客户端沿用 DSH 的原生编辑器和发送按钮。编辑弹窗沿用同一个原生编辑器。回车走原生换行路径；中文输入法和草稿由 DSH 编辑器处理。移动端弹窗按键盘上方的可见视口布局。弹窗仅显示编辑区和「保存」；发送操作留在原输入框。触屏活跃会话的原生输入区与任务栏一起固定在会话滚动区底部。

工具行统计模型 API 到 DSH 主机的响应体：对 DeepSeek Messages 与 OpenAI Responses 未压缩 SSE，从工具调用开始帧到参数结束帧（含边界）累计字节。各调用独立，超过 1 秒才显示 B / KB，完成后仅在当前页面保留。计数不包含 HTTP / TLS 封装。思考和正文从各自的原生增量估算 token，标记为 ≈，与计费用量分开。

运行 `npm ci` 和 `npm test`。浏览器回归测试使用 Playwright WebKit 和真实 DSH Web 服务；通过 `BROWSER_EXECUTABLE` 指定 WebKit 可执行文件。

[兼容性报告](compatibility.md)
