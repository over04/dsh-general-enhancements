# 开发

客户端沿用 DSH 的原生编辑器和发送按钮。编辑弹窗沿用同一个原生编辑器。回车走原生换行路径；中文输入法和草稿由 DSH 编辑器处理。移动端弹窗按键盘上方的可见视口布局。弹窗仅显示编辑区和「保存」；发送操作留在原输入框。

运行 `npm ci` 和 `npm test`。浏览器回归测试使用 Playwright WebKit 和真实 DSH Web 服务；通过 `BROWSER_EXECUTABLE` 指定 WebKit 可执行文件。

[兼容性报告](compatibility.md)
