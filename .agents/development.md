# 通用增强开发

- **停止后发送与继续**：[主按钮](../src/features/composer/continue.ts)只认末轮 `aborted → user`。草稿和附件优先走原生发送，空输入只核对草稿版本。Claude 主题会用 `::after` 覆盖原生 SVG；仅在「继续」时恢复播放图标，发送和排队保留主题外观。
- **续跑与队列**：[宿主入口](../src/features/composer/send-queue.ts)使用仅所有者可访问的 POST。`resume` 检查停止事件序号、轮次和实时队列，再通过 `followup` 投递空内容的 `manual-resume` 信号；聊天区只隐藏带插件专属 ID 前缀的触发行。`send-queue` 校验首条用户消息 ID，直接唤醒原队列。DSH 提供 `resumeQueue()` 时，普通排队消息由原生按钮发送，插件不接管禁用状态。仅剩插话或旧版没有原生入口时，插件优先通过 `wake()` 唤醒，旧版使用 `wakeDriver()`；若在首步开始前再次停止，复用退回队列的信号。
- **停止回归**：`tests/tool-rate.browser.test.mjs` 的 `queue`、`queue-desktop`、`stop` 和 `stop-desktop` 在真实 DSH Web 上验证模拟手机和桌面，覆盖按钮实际可见图形、模型请求、手输「继续」、重复点击和历史重放。`DSH_TEST_CLAUDE_STYLE` 可指定本机主题包目录，在临时配置中一起启用。
- **流量**：[请求观察器](../src/features/model-metrics/model-wire.ts)通过 Undici 诊断通道记录 HTTP 实体字节，排除首部、WebSocket 和后台命名。重试替换同一步骤读数，工具调用后的新请求独立计数。
- **Token**：[计数器](../src/features/model-metrics/token-counter.ts)按模型匹配本地词表，未识别时用 o200k 估算；最终文本覆盖流式累计。思考、正文、顶层工具调用分开统计，PTC 子调用不重复计数。词表来源与许可证见[分发目录](../lib/tokenizers/)。
- **超时**：[预算解析](../src/features/tools/tool-deadline.ts)读取宿主已生效的限制，取不到就只显示已等时间；`job_output` 仅在 `wait: true` 且任务运行中显示等待上限。
- **中断**：[宿主实现](../src/features/tools/tool-interrupt.ts)按会话、模型步骤和顶层调用 ID 归属批次；停止仍在运行的工具并阻止同批未调度调用。SSH 单独确认对应远端进程组结束后再返回。
- **回归入口**：`test:unit` 跑快速回归，`test:browser` 含真实 WebKit 场景；宿主通过共享测试台注入 `DSH_CLI`。

- **插件更新**：「已安装」原生工具栏 `data-plugin-toolbar` 是批量更新的唯一入口。Discover 沿用原生按钮。显式刷新丢弃所选来源的旧文档，隔离已在途请求的写入，保留 DSH 的来源检查、解析和整份写回。HTTP 请求使用 no-store，公开 GitHub Raw 分支优先按提交读取。队列驻留 Host 的 owner-only Connection 路由；前端只保存标签页 ID、窗口状态和候选身份摘要对应的勾选。Host 只接受自己生成的确认票据及该预览内的位置编号，不能从客户端提交来源、包名或构建批准；依次调用官方插件管理器。刷新网页只重连，不重派安装。Host 重启不自动恢复旧批次。
- **插件更新回归**：`node --test tests/plugin-updates.browser.test.mjs` 实测真实 DSH Web 的桌面和 iPhone 13 模拟视口。设 `DSH_UPDATES_NATIVE=1` 后在独立临时 profile、本机测试注册表中验证确认前、安装中、完成后的网页刷新，核对勾选、安装与回退结果，以及每项只有一次安装请求；同时对比上游故意缓存旧版时的原生与增强刷新，覆盖子路径、版本不匹配以及重试；不发送模型请求，不动真实 profile。

- **更新窗口**：协议 4 在 JSON 请求体传递窗口标识，重连只发送 status 查询。宿主缓存可复用的版本信息，确认票据和队列按窗口隔离。普通预览、强制刷新和失败项重试分别使用 cached、force、failed。选择身份包含安装来源、版本、目标及提交，不能用旧位置套新清单。进度查询不缓存，超时重连只读。0.3.0-rc.4 只在单次读取时覆盖 HTTP 读取器，0.2 兼容路径限于同步调用窗口。
