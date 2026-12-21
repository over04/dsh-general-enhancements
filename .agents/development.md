# 通用增强开发

- **流量**：[请求观察器](../src/features/model-metrics/model-wire.ts)通过 Undici 诊断通道记录 HTTP 实体字节，排除首部、WebSocket 和后台命名。重试替换同一步骤读数，工具调用后的新请求独立计数。
- **Token**：[计数器](../src/features/model-metrics/token-counter.ts)按模型匹配本地词表，未识别时用 o200k 估算；最终文本覆盖流式累计。思考、正文、顶层工具调用分开统计，PTC 子调用不重复计数。词表来源与许可证见[分发目录](../lib/tokenizers/)。
- **超时**：[预算解析](../src/features/tools/tool-deadline.ts)读取宿主已生效的限制，取不到就只显示已等时间；`job_output` 仅在 `wait: true` 且任务运行中显示等待上限。
- **中断**：[宿主实现](../src/features/tools/tool-interrupt.ts)按会话、模型步骤和顶层调用 ID 归属批次；停止仍在运行的工具并阻止同批未调度调用。SSH 单独确认对应远端进程组结束后再返回。
- **回归入口**：`test:unit` 跑快速回归，`test:browser` 含真实 WebKit 场景；宿主通过共享测试台注入 `DSH_CLI`。

- **插件更新**：「已安装」原生工具栏 `data-plugin-toolbar` 是唯一入口；不改 Discover。队列驻留 Host 的 owner-only Connection 路由；前端仅保留标签页 ID 和弹窗状态。Host 只接受自己生成的确认票据，不能从客户端提交来源、包名或构建批准；依次调用官方插件管理器。刷新网页只重连，不重派安装。Host 重启不自动恢复旧批次。
- **插件更新回归**：`node --test tests/plugin-updates.browser.test.mjs` 实测真实 DSH Web 的桌面和 iPhone 13 模拟视口。设 `DSH_UPDATES_NATIVE=1` 后在独立临时 profile、本机测试注册表中验证确认前、安装中、完成后的网页刷新，核对安装与回退结果，以及每项只有一次安装请求；不发送模型请求，不动真实 profile。
