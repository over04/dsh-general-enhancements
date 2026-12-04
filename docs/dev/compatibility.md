# 兼容性报告

适用版本：`dsh-general-enhancements 0.1.0` 的 `dev` 预览系列。本轮运行产物按临时分发提交 `8b44fe6fdf7b75951275a54dcc769ff1154ad7e6` 安装。测试日期：2026-12-04。系统：Ubuntu Linux x86_64；浏览器：Playwright 1.65.2 WebKit（构建 2388）。宿主仅安装到独立 Web profile。0.2.2-rc.5 上总计 35 项自动化用例通过，另单独运行 PTC 中断用例并通过。

## DSH 版本

版本清单取自 npm 的 `@deepseek-ai/dsh`；插件清单声明 `>=0.2.2-rc.5 <0.3.0-0`。

| DSH 版本 | 客户端 / 环境 | 安装与加载 | 功能回归 | 状态 / 证据 |
| --- | --- | --- | --- | --- |
| 0.2.0-rc.1 | Web | 清单不支持 | — | 未测试 |
| 0.2.0-rc.2 | Web | 清单不支持 | — | 未测试 |
| 0.2.1-alpha.1 | Web | 清单不支持 | — | 未测试 |
| 0.2.1-alpha.2 | Web | 清单不支持 | — | 未测试 |
| 0.2.1-alpha.3 | Web | 清单不支持 | — | 未测试 |
| 0.2.1-alpha.4 | Web | 清单不支持 | — | 未测试 |
| 0.2.1-alpha.5 | Web | 清单不支持 | — | 未测试 |
| 0.2.1-rc.1 | Web | 清单不支持 | — | 未测试 |
| 0.2.1-rc.2 | Web | 清单不支持 | — | 未测试 |
| 0.2.1-rc.3 | Web | 清单不支持 | — | 未测试 |
| 0.2.1-rc.4 | Web | 清单不支持 | — | 未测试 |
| 0.2.1-rc.5 | Web | 清单不支持 | — | 未测试 |
| 0.2.2-alpha.2 | Web | 清单不支持 | — | 未测试 |
| 0.2.2-alpha.3 | Web | 清单不支持 | — | 未测试 |
| 0.2.2-rc.1 | Web | 清单不支持 | — | 未测试 |
| 0.2.2-rc.2 | Web | 清单不支持 | — | 未测试 |
| 0.2.2-rc.3 | Web | 清单不支持 | — | 未测试 |
| 0.2.2-rc.4 | Web | 清单不支持 | — | 未测试 |
| 0.2.2-rc.5 | Web / 桌面 WebKit | 按哈希安装与卸载 | 放大编辑、软键盘以外的原生交互、双向流量和 Token 靠右；页面刷新、工具预览与分块加载 | 通过：编辑框、流量、刷新和工具呈现用例 |
| 0.2.2-rc.5 | Web / iPhone 13 WebKit 模拟 | 按哈希安装与卸载 | 放大编辑、模拟软键盘可见视口、双向流量和 Token；普通及 PTC 工具中断、工具预览 | 通过：编辑框、流量、中断和工具呈现用例（PTC 用 `DSH_TEST_PTC=1`） |
| 0.2.2-rc.5 | Web / iPhone Safari、Android 真机 | — | — | 未测试 |
| 0.2.2-rc.5 | DSH Desktop | 插件仅声明 Web 入口 | — | 未测试 |
| 0.2.3-alpha.1 | Web | — | — | 未测试 |
| 0.2.3-alpha.2 | Web / Linux | 本轮未安装 | 历史验证覆盖 PTC 与 SSH 命令组 | 未测试：本轮 |
| 0.2.3-alpha.3 | Web / 桌面及 iPhone 13 WebKit 模拟 | 按哈希安装，真实 Web 启动 | PTC 未能启动：宿主的 `dsh-ptc-runtime-node/lib/process.js` 缺失 | 受阻：中断验证在运行工具前停止；其余界面用例本轮未测 |

独立 DOM 夹具在桌面和 iPhone 13 WebKit 模拟上验证了三项统计靠右、Token 中间帧、重试与会话隔离；也覆盖了工具标题重绘、折叠、回退位置、短暂 503 和批次结束。命令：`npm run test:browser`；对应 `model-metrics-placement` 和 `interrupt-controls` 用例。

README 的放大编辑与流量实拍来自 DSH 0.2.2-rc.5 桌面 WebKit：使用独立测试会话、演示草稿和本地模拟模型响应，仅裁切无关区域并添加装饰外框。

## 插件兼容性

历史结果来自 [2026-12-03 的验证记录](https://github.com/over04/dsh-general-enhancements/blob/73ccb63/docs/dev/compatibility.md)。本轮启用通用增强及宿主默认插件，以下组合未复测。

| 同时启用的插件 | 插件版本 | DSH 版本 / 环境 | 验证场景 | 状态 / 证据 |
| --- | --- | --- | --- | --- |
| DSH 移动端优化、DSH 沙箱权限请求兼容 | 0.1.1-dev.8、0.2.1 | 0.2.2-rc.5 / WebKit | 三插件同装；打开编辑框、调用原生候选、保存草稿 | 未测试：历史通过 |
| @linxin666/dsh-ssh | 0.4.22 | 0.2.3-alpha.2 / Linux | SSH 专用控制通道；终止后核对命令进程 | 未测试：历史通过 |
| Better Sidebar | — | — | 侧栏刷新和菜单共存 | 未测试 |
| 机器翻译实验插件 | — | — | 思考标题的翻译与统计共存 | 未测试 |

## 复测

```sh
npm ci
npm run build
npm run check:build
npm run test:unit
npx playwright-core install webkit
DSH_BIN=/path/to/dsh DSH_PLUGIN_SPEC='git+https://github.com/over04/dsh-general-enhancements.git#提交哈希' npm run test:browser
```

`DSH_PLUGIN_SPEC` 省略时安装本地工作区；可用 `BROWSER_EXECUTABLE` 指定 WebKit，用 `DSH_TEST_STORE` 复用测试依赖缓存。浏览器测试使用独立会话、本地模拟模型和临时工作区；真机与桌面客户端单列。
