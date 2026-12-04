# 兼容性报告

| 插件版本 | 分发提交 | 测试日期 | 安装方式 | 运行时 |
| --- | --- | --- | --- | --- |
| 0.1.0 | fdf6b58 | 2026-12-04 | 源码目录安装 | Node.js 24.20.0，Linux x86_64 |

| 客户端 | 操作系统 | 版本与环境 | 证据 |
| --- | --- | --- | --- |
| Web | Windows | 0.2.2-rc.5 默认通过，0.2.3-alpha.3 默认通过 | 只用 DSH 内部接口 |
| Web | macOS | 0.2.2-rc.5 默认通过，0.2.3-alpha.3 默认通过 | 只用 DSH 内部接口 |
| Web | Linux | 0.2.2-rc.5 通过，0.2.3-alpha.3 通过，headless 启动 | 模板仓库 scripts/compat-matrix.mjs，结果 compat-results.jsonl |
| Desktop | Windows | 0.2.2-rc.5 默认通过，0.2.3-alpha.3 默认通过 | 只用 DSH 内部接口 |
| Desktop | macOS | 0.2.2-rc.5 默认通过，0.2.3-alpha.3 默认通过 | 只用 DSH 内部接口 |

| 同时启用的插件 | 插件版本 | 版本与环境 | 证据 |
| --- | --- | --- | --- |
| DSH 移动端增强 | 0.1.0 | 0.2.2-rc.5 不兼容，未联测 | 未联测 |
| DSH 访问网关 | 0.1.0 | 0.2.2-rc.5 不兼容，未联测 | 未联测 |
| 无 | 无 | 0.2.2-rc.5 通过，仅启用本插件 | 模板仓库 scripts/compat-matrix.mjs，结果 compat-results.jsonl |