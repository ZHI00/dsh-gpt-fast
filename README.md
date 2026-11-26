# DSH GPT Fast

DeepSeek Harness 的实验性插件，为指定供应商和模型的 OpenAI 兼容 HTTP 请求设置 `service_tier: "priority"`。提供全局 Fast 开关、状态、计数和斜杠命令。

## 工作方式与安全边界

Fast 每次都使用 DSH 为当前模型选定的 HTTPS 地址。切换供应商的中转地址后，后续请求会自动跟随，无需再配置一份地址。旧版本的插件配置如果还留有 `baseURL`，可以删除该项。

插件通过 pi-ai 的 `llm-pi-ai/request-headers` 事件读取当前请求的地址，并使用 `llm/stream`、异步上下文和 `fetch` 包装设置请求参数。

- 已在 DSH 0.2.2-rc.5 的 pi-ai HTTP 请求路径上验证。需要支持 `llm-pi-ai/request-headers` 的 DSH 版本。
- 仅处理选中供应商和模型的 HTTPS Responses 与 Chat Completions 请求。WebSocket、自定义或预先缓存的 `fetch` 以及其他进程可能绕过拦截。
- 因此，**开关显示开启不保证每次请求都注入参数**，注入计数也不能证明中转站或上游实际采用了 Fast。是否接受、实际服务等级、额度和价格以供应商为准。
- 启用时，已识别但无法安全改写的目标请求会失败，而不是猜测如何修改；例如非标准序列化 JSON、重复键、某些数字形式和已识别的签名请求会被拒绝。某些自定义签名格式无法可靠识别，不应在签名请求中使用。其他请求保持透传。
- 作用域依赖异步上下文：目标流派生的独立异步任务，若在流结束前访问同一地址和模型，也可能被注入 Fast；这可能产生额外费用。
- `fetch` 是进程级共享对象；插件尽量限定作用域并在卸载时保留后安装的包装器，但与其他插件或未来宿主实现仍可能冲突。DSH 插件共享宿主权限，不是彼此隔离的安全沙箱。仅安装可信插件。

## 安装与配置

需要支持本地 Cordis 插件、`llm-pi-ai/request-headers` 和 `connection.fetch` 的 DeepSeek Harness、Node.js，以及支持 `service_tier` 的 OpenAI 兼容中转。

```bash
git clone https://github.com/ZHI00/dsh-gpt-fast.git
cd dsh-gpt-fast
dsh plugin --profile desktop add "$(pwd)"
```

将 `desktop` 换成实际配置档；桌面发行版使用其自带的 `dsh` 命令。安装是本地目录链接，后续不要移动或删除该目录；本项目不发布 npm 包。

插件默认未配置。在对应 profile 的 Cordis patch 中加入如下条目，修改前备份原文件并保留已有配置：

```yaml
- id: dsh-gpt-fast-local
  config:
    provider: your-provider-id
    models:
      - your-exact-gpt-model-id
```

`provider` 必须是 DSH 中的精确供应商 ID。初始 `models` 使用精确模型 ID。中转地址请在 DSH 的模型设置里配置。

在插件详情的 **Fast 适用模型** 中，可勾选配置的供应商提供的模型，也可逐行填写模型 ID 关键词。勾选使用精确匹配，关键词使用不区分大小写的包含匹配，满足任一条件即可。保存后立即作用于后续请求，设置保存在当前配置档的 `dsh-gpt-fast-models.json`，重启后保留。若模型列表暂时无法加载，仍可填写关键词。已有配置的模型会作为首次使用时的默认选择。

根据桌面版要求重新加载 profile 或重启 DSH。客户端模块和运行时钩子是否已加载，需在实际插件详情中核验；文件存在不代表已生效。

## 使用

配置完成后，每次启动 DSH 或重新加载插件都会自动开启 Fast。可以在插件详情用 **Fast 模式** 开关，也可以在对话框执行：

- `/gpt-fast on`：开启 Fast。
- `/gpt-fast off`：关闭 Fast，直到下次加载插件。
- `/gpt-fast status`：查看运行状态与计数。

详情开关和命令共用同一状态，适用于所有会话。整个插件可以在插件管理页停用。

## 测试

```bash
npm test
```

常规测试使用合成输入和模拟 fetch，不访问真实中转。`adapter.integration.test.js` 可以在本机安装的 DSH Electron Node 环境中，通过设置 `DSH_ASAR_NODE_MODULES` 运行，使用假凭据、假 fetch 和假 SSE 验证真实 pi-ai Responses 适配器，包括中途更换中转地址后的请求。

已覆盖开关、并发、嵌套、取消、卸载、目标匹配和认证控制逻辑。当前尚未对所有 DSH 版本、其他插件组合、真实中转或上游计费进行端到端验证。

## 许可证

[MIT](LICENSE)
