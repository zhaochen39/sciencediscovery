# ScienceDiscovery ST 用例与门禁归属报告

> 统计基线为当前工作区源码在 2026-12-01 的完整收集结果。报告按唯一测试身份统计，未把 UI-ST 子集重复计入 mocked suite。

## 1. 统计结论

| 测试集合 | 唯一用例数 | 说明 |
| --- | ---: | --- |
| 非浏览器 ST | 69 | 68 个 Node 测试身份，1 个命令型契约检查 |
| Web mocked E2E | 196 | Playwright mocked project 的完整收集结果 |
| Desktop mocked E2E | 271 | Desktop Chromium mocked suite 的完整收集结果 |
| Desktop real smoke | 8 | 真实 API、真实模型的 Desktop smoke |
| **去重合计** | **544** | UI-ST 子集不重复相加 |

补充子集统计如下。Web UI-ST 为 6 个，Desktop UI-ST 为 14 个。它们分别已经包含在 Web mocked E2E 和 Desktop mocked E2E 中。若按 CI 独立执行次数统计，会出现额外的 6 次 Web UI-ST 执行记录和 14 次 Desktop UI-ST 执行记录，但这不改变 544 个唯一用例。

## 2. 门禁定义

| 编号 | 门禁 | 执行与选择规则 |
| --- | --- | --- |
| G1 | 标准 ST 门禁 | `.github/workflows/ci.yml` 的 `st` job，执行 `pnpm ci:st -- --profile ...`。L2 PR、L3 Merge、L4 Daily、L5 Release 选择该层时执行。 |
| G2 | Web mocked E2E 门禁 | `.github/workflows/ci.yml` 的 `e2e` job，执行 `pnpm ci:e2e -- --profile ... --shard ...`。L2 PR 按变更路径和计划选择，L3 Merge、L4 Daily、L5 Release 进入对应 mocked E2E 计划。 |
| G3 | Desktop mocked E2E 门禁 | `.github/workflows/ci.yml` 的 `desktop-mocked` job，执行 `node .ci/run-desktop-e2e.mjs mocked`。PR 通过 `CI_DESKTOP_SPECS` 按变更 spec 选择，非 PR profile 按策略选择完整 Desktop suite。 |
| G4 | Desktop UI-ST 门禁 | 同一个 `desktop-mocked` job 中的 UI-ST 步骤，执行 `node .ci/run-desktop-e2e.mjs ui-st`，通过 `--grep @ui-st` 选择 14 个 Desktop 子集。该步骤在非 PR profile 执行，PR 跳过。 |
| G5 | Web UI-ST 补充门禁 | catalog 中的 `e2e.web-ui-st` 入口，执行 `test/support/tagged/shared.mjs ... --web-ui-st`。当前 6 个用例属于 Web mocked E2E 的子集，主要用于 PR 的 Web UI 关键旅程选择。 |
| G6 | L3 Desktop real smoke 门禁 | `.github/workflows/real-e2e.yml` 的 `desktop-real` job，名称为 `L3 Desktop real smoke`，执行 `node .ci/run-desktop-real-isolated.mjs`。只在 merge profile 且事件不是 pull request 时执行。 |

门禁归属表示该用例在哪个 CI 入口被执行。PR 事件可能因为 changed-path policy 只选择部分用例，报告中的归属表示可执行入口和适用 profile。

## 3. 非浏览器 ST 用例明细

| # | 来源 | 用例身份与验证目标 | 功能域 | 门禁 |
| ---: | --- | --- | --- | --- |
| 1 | `.ci/combination-real-fixture.test.mjs` | **GJ-01 executes real HTTP fixture requests and persists cross-feature side effects**<br>执行类型：Node | 跨功能组合旅程 | G1 |
| 2 | `.ci/combination-real-fixture.test.mjs` | **GJ-02 executes real HTTP fixture requests and persists cross-feature side effects**<br>执行类型：Node | 跨功能组合旅程 | G1 |
| 3 | `.ci/combination-real-fixture.test.mjs` | **GJ-03 executes real HTTP fixture requests and persists cross-feature side effects**<br>执行类型：Node | 跨功能组合旅程 | G1 |
| 4 | `.ci/combination-real-fixture.test.mjs` | **GJ-04 executes real HTTP fixture requests and persists cross-feature side effects**<br>执行类型：Node | 跨功能组合旅程 | G1 |
| 5 | `.ci/combination-real-fixture.test.mjs` | **GJ-05 executes real HTTP fixture requests and persists cross-feature side effects**<br>执行类型：Node | 跨功能组合旅程 | G1 |
| 6 | `.ci/combination-real-fixture.test.mjs` | **GJ-06 executes real HTTP fixture requests and persists cross-feature side effects**<br>执行类型：Node | 跨功能组合旅程 | G1 |
| 7 | `test/support/tagged/checks.mjs` | **check:swarm-sdk-contract**<br>执行类型：命令检查 | Swarm SDK 契约检查 | G1 |
| 8 | `packages/data-source/src/proxy/network-redirect-safety.test.ts` | **a cross-origin redirect strips authorization, cookie and proxy-authorization before the next hop**<br>执行类型：Node | Data Source 网络与代理安全 | G1 |
| 9 | `packages/data-source/src/proxy/network-redirect-safety.test.ts` | **an https→http redirect Location is refused by the protocol guard**<br>执行类型：Node | Data Source 网络与代理安全 | G1 |
| 10 | `packages/data-source/src/proxy/network-redirect-safety.test.ts` | **the eleventh redirect hop is refused with the redirect-limit error**<br>执行类型：Node | Data Source 网络与代理安全 | G1 |
| 11 | `packages/data-source/src/proxy/network-transport.test.ts` | **a 303 redirect drops the request body and framing headers on the next hop**<br>执行类型：Node | Data Source 网络与代理安全 | G1 |
| 12 | `packages/data-source/src/proxy/network-transport.test.ts` | **actual http proxy route handles download without target DNS**<br>执行类型：Node | Data Source 网络与代理安全 | G1 |
| 13 | `packages/data-source/src/proxy/network-transport.test.ts` | **actual socks5 proxy route handles download without target DNS**<br>执行类型：Node | Data Source 网络与代理安全 | G1 |
| 14 | `packages/data-source/src/proxy/network-transport.test.ts` | **routes preserve explicit policy, bypass loopback and never expose error credentials**<br>执行类型：Node | Data Source 网络与代理安全 | G1 |
| 15 | `services/api/src/configuration/agent-runtime.integration.test.ts` | **CFG Agent runtime: Stop invalidates a pending card and never resumes the stopped source run**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 16 | `services/api/src/configuration/agent-runtime.integration.test.ts` | **CFG Agent runtime: generic proposal blocks, approval resumes the same run, real MCP search executes once, queue follows**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 17 | `services/api/src/configuration/agent-runtime.integration.test.ts` | **CFG Agent runtime: refusing the selected option continues original history without enabling or replaying tools**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 18 | `services/api/src/configuration/agent-runtime.integration.test.ts` | **CFG-T31: SIGKILL after durable run-only approval recovers activation and the same original run exactly once**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 19 | `services/api/src/configuration/agent-runtime.integration.test.ts` | **CFG-T31: run-only uses real MCP tools after restart without changing session, frozen run or queued/later tasks**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 20 | `services/api/src/configuration/agent-runtime.integration.test.ts` | **CFG-T32: same task and unchanged need cannot repeatedly prompt after dismissal**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 21 | `services/api/src/configuration/agent-runtime.integration.test.ts` | **CFG-T32: verified Web alternative resumes the original task and invokes existing Web without enabling PubMed**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 22 | `services/api/src/configuration/agent-runtime.integration.test.ts` | **CFG-T36: a v3 choice cannot inherit the previous PubMed thirty-second authorization**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 23 | `services/api/src/configuration/http.integration.test.ts` | **CFG HTTP v3: credentials are unnecessary to close an incomplete proposal; unselected legacy apply is rejected**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 24 | `services/api/src/configuration/http.integration.test.ts` | **CFG HTTP: capability entry, ownership, revision, resource versions and archived sessions enforce the same safe boundary**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 25 | `services/api/src/configuration/http.integration.test.ts` | **CFG HTTP: failed isolated repair preserves a shared provider credential; successful repair affects only the selected model**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 26 | `services/api/src/configuration/http.integration.test.ts` | **CFG HTTP: first connection is preview-only until confirmation, applies once, and establishes the global default**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 27 | `services/api/src/configuration/http.integration.test.ts` | **CFG HTTP: invalid connection previews return a safe baseUrl field error before any provider request**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 28 | `services/api/src/configuration/http.integration.test.ts` | **CFG-X03a: removed security-consent route is unavailable**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 29 | `services/api/src/configuration/http.integration.test.ts` | **Manual settings HTTP false: strict receipt survives reload without probe or apply**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 30 | `services/api/src/configuration/http.integration.test.ts` | **Manual settings HTTP true: strict receipt survives reload without probe or apply**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 31 | `services/api/src/configuration/p1-runtime.integration.test.ts` | **CFG-R16-A/F Native /runs: idea_tree.configure waits, keeps the queue blocked and resumes the same task**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 32 | `services/api/src/configuration/p1-runtime.integration.test.ts` | **CFG-R16-A/F Native /runs: model.select waits, keeps the queue blocked and resumes the same task**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 33 | `services/api/src/configuration/p1-runtime.integration.test.ts` | **CFG-R16-A/F Native /runs: quotas.configure waits, keeps the queue blocked and resumes the same task**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 34 | `services/api/src/configuration/p1-runtime.integration.test.ts` | **CFG-R16-A/F Native /runs: review.configure waits, keeps the queue blocked and resumes the same task**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 35 | `services/api/src/configuration/p1-runtime.integration.test.ts` | **CFG-R16-A/F Native /runs: timeouts.configure waits, keeps the queue blocked and resumes the same task**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 36 | `services/api/src/configuration/p1-runtime.integration.test.ts` | **CFG-R16-B Native /runs: declining ordinary configuration returns the decision to the original task**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 37 | `services/api/src/configuration/p1-runtime.integration.test.ts` | **CFG-R16-C Native /runs: model.connect keeps waiting through credential failure then resumes after verified repair**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 38 | `services/api/src/configuration/p1-runtime.integration.test.ts` | **CFG-R16-C Native /runs: model.repair_credential keeps waiting through credential failure then resumes after verified repair**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 39 | `services/api/src/configuration/p1-runtime.integration.test.ts` | **CFG-R16-C/E Native /runs: collecting a model credential waits and Stop invalidates the decision**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 40 | `services/api/src/configuration/p1-runtime.integration.test.ts` | **CFG-R16-F Native /runs: restart retains the ordinary configuration checkpoint and resumes its original run**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 41 | `services/api/src/configuration/p1-runtime.integration.test.ts` | **CFG-T33 Native /runs: confirmed Skill/Library and thinking cards change actual next-run tool context and provider wire fields**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 42 | `services/api/src/configuration/p1-runtime.integration.test.ts` | **CFG-T33 Native /runs: queued quick and deep tasks consume their own frozen review policy while the global gate remains live**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 43 | `services/api/src/protocol-compatibility.test.ts` | **anthropic-messages: Swarm gateway and auxiliary callers complete actual protocol round trips without usage**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 44 | `services/api/src/protocol-compatibility.test.ts` | **client: reported native Responses errors preserve cause and existing bounded retry**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 45 | `services/api/src/protocol-compatibility.test.ts` | **invalid-shape: real Python clients preserve model classification and retry only what the stage contract allows**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 46 | `services/api/src/protocol-compatibility.test.ts` | **openai-chat-completions: Swarm gateway and auxiliary callers complete actual protocol round trips without usage**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 47 | `services/api/src/protocol-compatibility.test.ts` | **openai-responses: Swarm gateway and auxiliary callers complete actual protocol round trips without usage**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 48 | `services/api/src/protocol-compatibility.test.ts` | **server: reported native Responses errors preserve cause and existing bounded retry**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 49 | `services/api/src/protocol-compatibility.test.ts` | **server-exhausted: reported native Responses errors preserve cause and existing bounded retry**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 50 | `services/api/src/protocol-compatibility.test.ts` | **server-type: reported native Responses errors preserve cause and existing bounded retry**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 51 | `services/api/src/protocol-compatibility.test.ts` | **transient-provider-error: real Python clients preserve model classification and retry only what the stage contract allows**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 52 | `services/api/src/protocol-compatibility.test.ts` | **truncated-hidden-reasoning: real Python clients preserve model classification and retry only what the stage contract allows**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 53 | `services/api/src/protocol-compatibility.test.ts` | **truncated-idea-stage: real Python clients preserve model classification and retry only what the stage contract allows**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 54 | `services/api/src/protocol-compatibility.test.ts` | **unknown: reported native Responses errors preserve cause and existing bounded retry**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 55 | `services/api/src/proxy-connectivity.test.ts` | **proxy diagnostic rejects invalid policies before networking**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 56 | `services/api/src/proxy-connectivity.test.ts` | **proxy diagnostic reports authentication failures without credentials or external access**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 57 | `services/api/src/runs/mcp-configuration-registration.test.ts` | **API run registration exposes configuration recovery for frozen MCP on**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 58 | `services/api/src/runs/mcp-configuration-registration.test.ts` | **API run registration omits configuration recovery for frozen MCP off**<br>执行类型：Node | API、Agent 与配置运行链路 | G1 |
| 59 | `services/api/src/specialist-runtime/codex.st.test.ts` | **Runner outer sandbox and inner Codex full access complete a provider turn without nested userns**<br>执行类型：Node | Specialist、ACP 与沙箱运行时 | G1 |
| 60 | `services/api/src/specialist-runtime/process-adapters.st.test.ts` | **ACP cancellation kills a held transport without fallback**<br>执行类型：Node | Specialist、ACP 与沙箱运行时 | G1 |
| 61 | `services/api/src/specialist-runtime/process-adapters.st.test.ts` | **ACP native permission requests are denied rather than authorizing local exec**<br>执行类型：Node | Specialist、ACP 与沙箱运行时 | G1 |
| 62 | `services/api/src/specialist-runtime/process-adapters.st.test.ts` | **ACP native tool updates fail closed without runtime fallback**<br>执行类型：Node | Specialist、ACP 与沙箱运行时 | G1 |
| 63 | `services/api/src/specialist-runtime/process-adapters.st.test.ts` | **Claude cancellation kills a held transport without fallback**<br>执行类型：Node | Specialist、ACP 与沙箱运行时 | G1 |
| 64 | `services/api/src/specialist-runtime/process-adapters.st.test.ts` | **launch failure reports a failed sandbox probe with sanitized unavailability**<br>执行类型：Node | Specialist、ACP 与沙箱运行时 | G1 |
| 65 | `services/api/src/specialist-runtime/process-adapters.st.test.ts` | **real sandboxed Claude/ACP transports overlap with independent platform tool bindings and declared handoff**<br>执行类型：Node | Specialist、ACP 与沙箱运行时 | G1 |
| 66 | `services/runner/src/specialist-launch.test.ts` | **Specialist launch confines filesystem, filters environment, and rejects nested namespaces**<br>执行类型：Node | Runner 沙箱与执行 | G1 |
| 67 | `test/api/agent_loop_smoke.ts` | **native agent loop preserves first-step tools and multi-turn history**<br>执行类型：Node | Native Agent Loop | G1 |
| 68 | `test/api/evolve-distribution.test.ts` | **a user initializes the pinned release into an empty installation and completes a real Evolve task**<br>执行类型：Node | Evolve 分发与安装 | G1 |
| 69 | `test/fixtures/unavailable-runner.test.mjs` | **real E2E fault Runner stays manageable but rejects execution before dispatch**<br>执行类型：Node | Runner 故障处理 | G1 |

## 4. Web mocked E2E 用例明细

| # | 来源与位置 | 用例名称与验证功能 | 功能域 | 门禁 |
| ---: | --- | --- | --- | --- |
| 70 | `test/agent-run-componentization.spec.ts:226` | **S1 主对话正常一轮:发送→进行中反馈→流式完成→可复用**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | AgentRun / RequestExecution 组件化链路 | G2 |
| 71 | `test/agent-run-componentization.spec.ts:302` | **S2 权限卡出现在主对话最外层,批准 Once 后运行继续完成**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | AgentRun / RequestExecution 组件化链路 | G2 |
| 72 | `test/agent-run-componentization.spec.ts:380` | **S2b subagent 首个受控工具的权限卡也出现在主对话最外层**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | AgentRun / RequestExecution 组件化链路 | G2 |
| 73 | `test/agent-run-componentization.spec.ts:477` | **S3 检视缺口①:同轮并发两个 run_shell,同键 once 权限的用户可见行为**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | AgentRun / RequestExecution 组件化链路 | G2 |
| 74 | `test/agent-run-componentization.spec.ts:593` | **S4 检视缺口②:关闭页面不取消后台工作,重进状态可读,显式停止级联取消**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | AgentRun / RequestExecution 组件化链路 | G2 |
| 75 | `test/agent-run-componentization.spec.ts:688` | **S5 检视缺口④:subagent 超过 maxTurns 被截断,卡片终态与原因可读**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | AgentRun / RequestExecution 组件化链路 | G2 |
| 76 | `test/artifact-revision-mocked.spec.ts:27` | **AR-01 child edits a fixed artifact version without copying its text**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Artifact 版本与子任务编辑 | G2 |
| 77 | `test/e2e-auth.spec.ts:59` | **a configured token resolves for both the API fixtures and the browser**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | E2E 认证配置与服务地址一致性 | G2 |
| 78 | `test/e2e-auth.spec.ts:90` | **surrounding whitespace in the configured token is ignored**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | E2E 认证配置与服务地址一致性 | G2 |
| 79 | `test/e2e-auth.spec.ts:110` | **a missing token is reported as configuration, naming the variable and where to find the value**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | E2E 认证配置与服务地址一致性 | G2 |
| 80 | `test/e2e-auth.spec.ts:135` | **no retired product default is ever used as a credential**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | E2E 认证配置与服务地址一致性 | G2 |
| 81 | `test/e2e-auth.spec.ts:164` | **the seeded token gets the suite through the front door of both surfaces**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | E2E 认证配置与服务地址一致性 | G2 |
| 82 | `test/e2e-auth.spec.ts:202` | **E2E_BASE_URL alone points every surface at the same service**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | E2E 认证配置与服务地址一致性 | G2 |
| 83 | `test/e2e-auth.spec.ts:226` | **the legacy variable alone moves the browser too, instead of splitting the run**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | E2E 认证配置与服务地址一致性 | G2 |
| 84 | `test/e2e-auth.spec.ts:253` | **a conflict resolves to the authoritative variable rather than to two targets**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | E2E 认证配置与服务地址一致性 | G2 |
| 85 | `test/e2e-auth.spec.ts:282` | **padding, trailing slashes and blanks resolve to one normalized address**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | E2E 认证配置与服务地址一致性 | G2 |
| 86 | `test/e2e-network-guard.spec.ts:63` | **mocked browser traffic cannot leave localhost**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 浏览器网络出口隔离 | G2 |
| 87 | `test/gateway-token-recovery.spec.ts:85` | **a cold start with no token opens Connection settings without burying its footer**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Gateway Token 恢复与连接设置 | G2 |
| 88 | `test/gateway-token-recovery.spec.ts:115` | **a wrong token then the right one recovers without clearing notifications**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Gateway Token 恢复与连接设置 | G2 |
| 89 | `test/gateway-token-recovery.spec.ts:155` | **the recovery dialog stays operable on a narrow viewport**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Gateway Token 恢复与连接设置 | G2 |
| 90 | `test/issue-143-proxy-settings.spec.ts:141` | **proxy settings put defaults and registry first and expose one WebSearch policy**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 代理设置与 WebSearch 策略 | G2 |
| 91 | `test/issue-143-proxy-settings.spec.ts:249` | **proxy settings remain usable at a narrow viewport**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 代理设置与 WebSearch 策略 | G2 |
| 92 | `test/issue-143-proxy-settings.spec.ts:292` | **custom URL remains complete after refresh and is prefilled for editing**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 代理设置与 WebSearch 策略 | G2 |
| 93 | `test/issue-143-proxy-settings.spec.ts:361` | **footer Save keeps the opened sections expanded for a filled-in form**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 代理设置与 WebSearch 策略 | G2 |
| 94 | `test/issue-37-composer-height.spec.ts:405` | **S1 桌面空闲会话:消息区明显大于输入区**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Composer 高度、引用 Chip 与发送可达性 | G2 |
| 95 | `test/issue-37-composer-height.spec.ts:441` | **S2 长草稿触顶:textarea 受上限,消息区仍可读**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Composer 高度、引用 Chip 与发送可达性 | G2 |
| 96 | `test/issue-37-composer-height.spec.ts:478` | **S3 引用 chip 机制不变量:占比不随 chip 数量明显下降**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Composer 高度、引用 Chip 与发送可达性 | G2 |
| 97 | `test/issue-37-composer-height.spec.ts:533` | **S4 发送可达:多 chip 触顶时发送按钮在 composer 框内可点**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Composer 高度、引用 Chip 与发送可达性 | G2 |
| 98 | `test/issue-37-composer-height.spec.ts:577` | **S5 真实 isRunning:composer-compact 紧凑且可继续输入**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Composer 高度、引用 Chip 与发送可达性 | G2 |
| 99 | `test/issue-37-composer-height.spec.ts:652` | **S6 三档视口量测:空态 / 触顶 / 触顶+2chip / 触顶+6chip 均保持可读占比**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Composer 高度、引用 Chip 与发送可达性 | G2 |
| 100 | `test/issue-37-composer-height.spec.ts:727` | **S8 现场条件:工作区打开 + 矮视口,发送在卡片内且不叠专家/审批**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Composer 高度、引用 Chip 与发送可达性 | G2 |
| 101 | `test/issue-37-composer-height.spec.ts:793` | **S7 窄屏 sanity:500/600 宽发送与模型选择可达**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Composer 高度、引用 Chip 与发送可达性 | G2 |
| 102 | `test/issue-44-background-timeline.spec.ts:159` | **S0 前置：创建项目与两个会话**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 后台时间线与运行进度 | G2 |
| 103 | `test/issue-44-background-timeline.spec.ts:184` | **S5 A 运行中切到 B 并发起新任务，切回 A 仍能看到 A 的执行流**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 后台时间线与运行进度 | G2 |
| 104 | `test/issue-44-session-stop.spec.ts:186` | **S0 前置：用户创建项目与两个会话并选择模型**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 会话停止与后台运行 | G2 |
| 105 | `test/issue-44-session-stop.spec.ts:218` | **S1 运行中可见可点 Stop，停止后无需刷新可再 Run**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 会话停止与后台运行 | G2 |
| 106 | `test/issue-44-session-stop.spec.ts:267` | **S2 会话 A 卡住时，会话 B（含新建会话）可 Run**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 会话停止与后台运行 | G2 |
| 107 | `test/issue-44-session-stop.spec.ts:340` | **S3 重复 Stop / 无 active run 时不炸**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 会话停止与后台运行 | G2 |
| 108 | `test/issue-44-session-stop.spec.ts:388` | **S4 观感与可理解性（桌面 + 移动视口）**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 会话停止与后台运行 | G2 |
| 109 | `test/issue-67-34-inline-cards.spec.ts:336` | **workspace plan before waiting: visible gateway errors fail promptly**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 内联卡片与运行锚点 | G2 |
| 110 | `test/issue-67-34-inline-cards.spec.ts:336` | **workspace plan while waiting: visible gateway errors fail promptly**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 内联卡片与运行锚点 | G2 |
| 111 | `test/issue-77-wake-notice.spec.ts:50` | **后台执行完成后显示运行时提示，而不是伪装成用户消息**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 唤醒通知 | G2 |
| 112 | `test/issue-85-foreground-exec-inbox.spec.ts:121` | **全部前台执行的会话空闲后不会被已交付的结果再次唤醒**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 前台执行与 Inbox | G2 |
| 113 | `test/issue-85-foreground-exec-inbox.spec.ts:218` | **后台执行仍会唤醒一次，运行时提示是可读摘要并能跳到执行记录**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 前台执行与 Inbox | G2 |
| 114 | `test/issue-85-foreground-exec-inbox.spec.ts:299` | **已完成的助手仍会被它没看过的后台结果唤醒，且不改道给主 Agent**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 前台执行与 Inbox | G2 |
| 115 | `test/journey-approval-defaults.spec.ts:25` | **approval defaults are explicit and affect only new sessions**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 审批默认值与权限交互 | G2 |
| 116 | `test/journey-artifact-archive.spec.ts:68` | **J10 多份交付物可以打包成一个压缩包带走**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Artifact 归档与恢复 | G2 |
| 117 | `test/journey-artifact-source-preview.spec.ts:81` | **workspace Artifacts follow the current Session rather than its siblings**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Artifact 源文件预览 | G2 |
| 118 | `test/journey-artifact-source-preview.spec.ts:141` | **read source artifacts and preserve specialized previews**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Artifact 源文件预览 | G2 |
| 119 | `test/journey-artifact-source-preview.spec.ts:259` | **read workspace source without leaving the app**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Artifact 源文件预览 | G2 |
| 120 | `test/journey-artifact-viewer-large-screen.spec.ts:136` | **J309 大屏打开产物时查看器放大且正文保持可读宽度**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Artifact 查看器大屏布局 | G2 |
| 121 | `test/journey-codex-config.spec.ts:30` | **Show codex auth card and cancel pending setup**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Codex 配置与模型设置 | G2 |
| 122 | `test/journey-codex-config.spec.ts:30` | **Show claude-code auth card and cancel pending setup**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Codex 配置与模型设置 | G2 |
| 123 | `test/journey-codex-config.spec.ts:30` | **Show acp auth card and cancel pending setup**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Codex 配置与模型设置 | G2 |
| 124 | `test/journey-compact-process.spec.ts:44` | **完成的过程去框，运行卡片和文件操作保留**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 上下文压缩与进程状态 | G2 |
| 125 | `test/journey-compact-process.spec.ts:406` | **Skill 入口按自己的任务与草稿状态去框**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 上下文压缩与进程状态 | G2 |
| 126 | `test/journey-compute-readiness.spec.ts:26` | **查看实际计算状态后仍可浏览会话**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 计算资源就绪性 | G2 |
| 127 | `test/journey-compute-readiness.spec.ts:71` | **沙箱不可用提示、状态区分与修复恢复**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 计算资源就绪性 | G2 |
| 128 | `test/journey-conversation-column.spec.ts:68` | **transcript and composer share a centered column with right-aligned user bubbles**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 会话列布局与响应式界面 | G2 |
| 129 | `test/journey-custom-mcp.spec.ts:39` | **Custom MCP and Inspector user journey**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 自定义 MCP 配置与调用 | G2 |
| 130 | `test/journey-custom-mcp.spec.ts:203` | **Agent uses selected custom MCP servers across runs**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 自定义 MCP 配置与调用 | G2 |
| 131 | `test/journey-custom-provider-degraded-settings.spec.ts:135` | **无关设置接口失败时仍能配置自定义服务商**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 自定义 Provider 降级设置 | G2 |
| 132 | `test/journey-custom-provider-degraded-settings.spec.ts:223` | **没有预置服务商时连接卡片直接进入自定义模式**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 自定义 Provider 降级设置 | G2 |
| 133 | `test/journey-deepseek-web-settings.spec.ts:27` | **DeepSeek 设置可保存、关闭，密钥不回显**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | DeepSeek Web 设置 | G2 |
| 134 | `test/journey-delegate-subtask.spec.ts:51` | **J4 委派子任务后可核对过程与两份交付物**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 子任务委派与结果回传 | G2 |
| 135 | `test/journey-deliver-result.spec.ts:53` | **J2 交付的报告可预览下载并保留版本**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 研究结果交付 | G2 |
| 136 | `test/journey-deliver-result.spec.ts:291` | **declared output passes when the final reply only says done**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 研究结果交付 | G2 |
| 137 | `test/journey-deliver-result.spec.ts:337` | **run-chain polling retries a Playwright request timeout**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 研究结果交付 | G2 |
| 138 | `test/journey-desktop-configuration-migration.spec.ts:122` | **en: generic edit survives real legacy-triggered polling**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Desktop 配置迁移 | G2 |
| 139 | `test/journey-desktop-configuration-migration.spec.ts:223` | **en: historical request apply without generic companion**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Desktop 配置迁移 | G2 |
| 140 | `test/journey-desktop-configuration-migration.spec.ts:223` | **en: historical request dismiss without generic companion**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Desktop 配置迁移 | G2 |
| 141 | `test/journey-desktop-configuration-migration.spec.ts:122` | **zh-CN: generic edit survives real legacy-triggered polling**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Desktop 配置迁移 | G2 |
| 142 | `test/journey-desktop-configuration-migration.spec.ts:223` | **zh-CN: historical request apply without generic companion**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Desktop 配置迁移 | G2 |
| 143 | `test/journey-desktop-configuration-migration.spec.ts:223` | **zh-CN: historical request dismiss without generic companion**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Desktop 配置迁移 | G2 |
| 144 | `test/journey-desktop-configuration.spec.ts:135` | **en: review, save and refuse desktop configuration**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Desktop 配置 | G2 |
| 145 | `test/journey-desktop-configuration.spec.ts:135` | **zh: review, save and refuse desktop configuration**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Desktop 配置 | G2 |
| 146 | `test/journey-desktop-skill-import-edit.spec.ts:115` | **desktop: import, read, edit and remove a SKILL.md**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Desktop Skill 导入与编辑 | G2 |
| 147 | `test/journey-desktop-specialist-toggle.spec.ts:58` | **zh-CN: manage Specialist cards and trial drafts**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Desktop Specialist 开关 | G2 |
| 148 | `test/journey-desktop-specialist-toggle.spec.ts:58` | **en: manage Specialist cards and trial drafts**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Desktop Specialist 开关 | G2 |
| 149 | `test/journey-drop-pdf.spec.ts:61` | **Drop files parses PDFs and preserves ordinary attachments through failures**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | PDF 拖放与文件处理 | G2 |
| 150 | `test/journey-empty-state-actions.spec.ts:57` | **Empty-state en 1440x900 opens model settings and first Project**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 空状态操作 | G2 |
| 151 | `test/journey-empty-state-actions.spec.ts:57` | **Empty-state en 960x600 opens model settings and first Project**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 空状态操作 | G2 |
| 152 | `test/journey-empty-state-actions.spec.ts:57` | **Empty-state en 390x844 opens model settings and first Project**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 空状态操作 | G2 |
| 153 | `test/journey-empty-state-actions.spec.ts:57` | **Empty-state zh-CN 1440x900 opens model settings and first Project**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 空状态操作 | G2 |
| 154 | `test/journey-empty-state-actions.spec.ts:57` | **Empty-state zh-CN 960x600 opens model settings and first Project**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 空状态操作 | G2 |
| 155 | `test/journey-empty-state-actions.spec.ts:57` | **Empty-state zh-CN 390x844 opens model settings and first Project**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 空状态操作 | G2 |
| 156 | `test/journey-error-diagnostics.spec.ts:44` | **复制错误诊断并打开 Issue 草稿 en**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-error-diagnostics | G2 |
| 157 | `test/journey-error-diagnostics.spec.ts:44` | **复制错误诊断并打开 Issue 草稿 zh-CN**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-error-diagnostics | G2 |
| 158 | `test/journey-evolve-initialization.spec.ts:38` | **explicit Init and retry preserve the draft (en)**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言<br>Web UI-ST 子集 | Evolve 初始化与重试 | G2 + G5 |
| 159 | `test/journey-evolve-initialization.spec.ts:38` | **explicit Init and retry preserve the draft (zh-CN)**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言<br>Web UI-ST 子集 | Evolve 初始化与重试 | G2 + G5 |
| 160 | `test/journey-execution-management.spec.ts:46` | **执行日志、取消与一次性提醒可管理**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-execution-management | G2 |
| 161 | `test/journey-first-run.spec.ts:62` | **J1 首次进入即可完成并恢复两轮分析**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-first-run | G2 |
| 162 | `test/journey-governed-download-approval.spec.ts:153` | **researcher can allow a manual MCP download from its card**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-governed-download-approval | G2 |
| 163 | `test/journey-governed-download-approval.spec.ts:282` | **researcher can deny a manual MCP download from its card**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-governed-download-approval | G2 |
| 164 | `test/journey-governed-download-approval.spec.ts:371` | **a matching download grant spares the researcher a second approval**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-governed-download-approval | G2 |
| 165 | `test/journey-governed-download-approval.spec.ts:461` | **a pending download approval survives a reload of the Session**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-governed-download-approval | G2 |
| 166 | `test/journey-governed-download-approval.spec.ts:542` | **a second Session inherits neither the pending approval nor the matching grant**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-governed-download-approval | G2 |
| 167 | `test/journey-idea-tree-fixture.spec.ts:38` | **Idea Tree autonomous research can pause, resume and iterate**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言<br>Web UI-ST 子集 | Idea Tree 研究流程 | G2 + G5 |
| 168 | `test/journey-jiuwen-configuration-on-demand.spec.ts:30` | **configuration cards continue or stop the same Jiuwen task**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-jiuwen-configuration-on-demand | G2 |
| 169 | `test/journey-json-artifact-preview.spec.ts:114` | **J8 打开超长字段 JSON 产物时预览完整可读且契约不变**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-json-artifact-preview | G2 |
| 170 | `test/journey-local-token-onboarding.spec.ts:55` | **首次连接可理解且错误令牌可恢复 en**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-local-token-onboarding | G2 |
| 171 | `test/journey-local-token-onboarding.spec.ts:117` | **启动链接自动登录并持久保存 en**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-local-token-onboarding | G2 |
| 172 | `test/journey-local-token-onboarding.spec.ts:192` | **会话内令牌失效后只显示连接引导 en**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-local-token-onboarding | G2 |
| 173 | `test/journey-local-token-onboarding.spec.ts:55` | **首次连接可理解且错误令牌可恢复 zh-CN**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-local-token-onboarding | G2 |
| 174 | `test/journey-local-token-onboarding.spec.ts:117` | **启动链接自动登录并持久保存 zh-CN**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-local-token-onboarding | G2 |
| 175 | `test/journey-local-token-onboarding.spec.ts:192` | **会话内令牌失效后只显示连接引导 zh-CN**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-local-token-onboarding | G2 |
| 176 | `test/journey-mcp-oauth.spec.ts:39` | **Authorize MCP, inspect tools and recover from denied consent**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言<br>Web UI-ST 子集 | MCP OAuth 授权与恢复 | G2 + G5 |
| 177 | `test/journey-mcp-secret-edit.spec.ts:43` | **Preserve MCP env secrets while editing keys**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-mcp-secret-edit | G2 |
| 178 | `test/journey-mcp-secret-edit.spec.ts:43` | **Preserve MCP headers secrets while editing keys**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-mcp-secret-edit | G2 |
| 179 | `test/journey-model-compatibility.spec.ts:42` | **(zh-CN) Explicit compatibility consent preserves a manually chosen protocol**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-model-compatibility | G2 |
| 180 | `test/journey-model-compatibility.spec.ts:42` | **(en) Explicit compatibility consent preserves a manually chosen protocol**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-model-compatibility | G2 |
| 181 | `test/journey-model-connect-wizard.spec.ts:63` | **模型连接成功、失败与配置保护全流程**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-model-connect-wizard | G2 |
| 182 | `test/journey-model-draft-safety.spec.ts:57` | **T1 服务商草稿不会静默丢失**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-model-draft-safety | G2 |
| 183 | `test/journey-model-settings.spec.ts:48` | **J6 模型设置分组紧凑、可扫读且窄屏可用**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-model-settings | G2 |
| 184 | `test/journey-model-wizard-budget.spec.ts:42` | **(en) responses-min16 wizard preserves honest setup and rollback**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-model-wizard-budget | G2 |
| 185 | `test/journey-model-wizard-budget.spec.ts:42` | **(en) reasoning-limit wizard preserves honest setup and rollback**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-model-wizard-budget | G2 |
| 186 | `test/journey-model-wizard-budget.spec.ts:42` | **(zh-CN) reasoning-limit wizard preserves honest setup and rollback**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-model-wizard-budget | G2 |
| 187 | `test/journey-model-wizard-budget.spec.ts:42` | **(zh-CN) auth wizard preserves honest setup and rollback**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-model-wizard-budget | G2 |
| 188 | `test/journey-model-wizard-budget.spec.ts:42` | **(en) empty wizard preserves honest setup and rollback**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-model-wizard-budget | G2 |
| 189 | `test/journey-npu-cards.spec.ts:49` | **J7 Runner NPU 卡片：可选/不可用/本地与远端一致且窄屏可用**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-npu-cards | G2 |
| 190 | `test/journey-permission-decisions.spec.ts:38` | **researcher understands and chooses allow once for workspace code**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-permission-decisions | G2 |
| 191 | `test/journey-permission-decisions.spec.ts:38` | **researcher understands and chooses allow same type for workspace code**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-permission-decisions | G2 |
| 192 | `test/journey-permission-decisions.spec.ts:38` | **researcher understands and chooses deny for workspace code**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-permission-decisions | G2 |
| 193 | `test/journey-plan-workspace.spec.ts:48` | **Workspace projects main and Subagent Plans independently**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-plan-workspace | G2 |
| 194 | `test/journey-plugin-composition.spec.ts:36` | **项目组合、会话覆盖与审批后的候选应用**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-plugin-composition | G2 |
| 195 | `test/journey-prepare-environment.spec.ts:57` | **J3 准备命名环境后让 Agent 使用并留下溯源**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-prepare-environment | G2 |
| 196 | `test/journey-project-creation-dialog.spec.ts:39` | **New-project dialog defaults to name-only with folded advanced settings**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-project-creation-dialog | G2 |
| 197 | `test/journey-project-description.spec.ts:42` | **Read, revise and clear research descriptions in Project settings**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-project-description | G2 |
| 198 | `test/journey-project-panel-collapse.spec.ts:41` | **Projects collapse and restore with 1 project(s)**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-project-panel-collapse | G2 |
| 199 | `test/journey-project-panel-collapse.spec.ts:41` | **Projects collapse and restore with 3 project(s)**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-project-panel-collapse | G2 |
| 200 | `test/journey-provider-model-catalog.spec.ts:230` | **J7 Provider 模型目录、失败降级与对话思考选择**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-provider-model-catalog | G2 |
| 201 | `test/journey-proxy-settings.spec.ts:27` | **proxy drafts require Save and survive section changes**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-proxy-settings | G2 |
| 202 | `test/journey-proxy-settings.spec.ts:108` | **advanced proxy policies support save cancel inheritance and reference protection**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-proxy-settings | G2 |
| 203 | `test/journey-response-identity.spec.ts:135` | **调整审批后继续阅读完整响应，刷新和工具间隔保持一致**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-response-identity | G2 |
| 204 | `test/journey-restore-research.spec.ts:32` | **complete research package import restores a visible Session history**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言<br>Web UI-ST 子集 | 研究包恢复与分支 | G2 + G5 |
| 205 | `test/journey-restore-research.spec.ts:438` | **copy a user message and branch a completed research reply**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言<br>Web UI-ST 子集 | 研究包恢复与分支 | G2 + G5 |
| 206 | `test/journey-reviewer-auto-audit.spec.ts:36` | **研究员交付报告后可看到独立完成的自动审核**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-reviewer-auto-audit | G2 |
| 207 | `test/journey-reviewer-localization.spec.ts:43` | **中文界面保留 Reviewer Specialist 名称并本地化审核控制项**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-reviewer-localization | G2 |
| 208 | `test/journey-reviewer-result-matrix.spec.ts:43` | **研究员可区分 Quick 与 Deep 审核结果矩阵**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-reviewer-result-matrix | G2 |
| 209 | `test/journey-reviewer-upload-lifecycle.spec.ts:31` | **actual Jiuwen distinguishes MAIN consumption from skipped review**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-reviewer-upload-lifecycle | G2 |
| 210 | `test/journey-run-failure-copy.spec.ts:81` | **Run failure zh-CN classified guidance and recovery**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-run-failure-copy | G2 |
| 211 | `test/journey-run-failure-copy.spec.ts:81` | **Run failure zh-CN unclassified guidance and recovery**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-run-failure-copy | G2 |
| 212 | `test/journey-run-failure-copy.spec.ts:81` | **Run failure en classified guidance and recovery**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-run-failure-copy | G2 |
| 213 | `test/journey-run-failure-copy.spec.ts:81` | **Run failure en unclassified guidance and recovery**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | journey-run-failure-copy | G2 |
| 214 | `test/journey-runner-locations.spec.ts:30` | **R1 设置树按 Runner 集中管理机器、工作区和科学环境**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Runner 位置与连接 | G2 |
| 215 | `test/journey-sandbox-network-consent.spec.ts:37` | **researcher can deny sandbox hosts in the conversation**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 沙箱网络授权 | G2 |
| 216 | `test/journey-sandbox-network-consent.spec.ts:37` | **researcher can allow once sandbox hosts in the conversation**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 沙箱网络授权 | G2 |
| 217 | `test/journey-sandbox-network-settings.spec.ts:35` | **沙箱网络设置只推荐当前 Shell 工具**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 沙箱网络设置 | G2 |
| 218 | `test/journey-session-capabilities.spec.ts:55` | **Session checkboxes turn custom MCP and Web access on and off for the Agent**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 会话能力与权限 | G2 |
| 219 | `test/journey-session-titles.spec.ts:161` | **session titles follow topics and respect manual edits**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 会话标题 | G2 |
| 220 | `test/journey-session-titles.spec.ts:26` | **Unnamed Session ordinals follow Project-wide recent activity across filters**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 会话标题 | G2 |
| 221 | `test/journey-session-titles.spec.ts:85` | **Complete automatic titles survive reload and sidebar overflow**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 会话标题 | G2 |
| 222 | `test/journey-session-trajectory.spec.ts:54` | **查看多 Agent 轨迹、精确上下文并导出**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 会话轨迹与状态 | G2 |
| 223 | `test/journey-shell-cache-finalization.spec.ts:26` | **Python cache changes commit once and preserve the report**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Shell Cache 完成与持久化 | G2 |
| 224 | `test/journey-sidebar-drawer.spec.ts:49` | **窄屏侧栏收成抽屉，对话和输入框留在第一屏**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 侧栏抽屉 | G2 |
| 225 | `test/journey-skill-folder-import.spec.ts:62` | **J11 本地 Skill 文件夹可以直接导入**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Skill 文件夹导入 | G2 |
| 226 | `test/journey-ssh-remote-runner.spec.ts:51` | **F1 远程 Runner 机器目录与 Project/Session 允许名单**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | SSH 远程 Runner | G2 |
| 227 | `test/journey-ui-critical-gaps.spec.ts:104` | **Web and Desktop recover the same Run after a stream disconnect**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 关键 UI 缺口恢复 | G2 |
| 228 | `test/journey-ui-critical-gaps.spec.ts:184` | **Web rechecks a repaired Runner and completes the blocked Run once**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 关键 UI 缺口恢复 | G2 |
| 229 | `test/journey-ui-critical-gaps.spec.ts:260` | **Desktop denial skips the command and survives reopening**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 关键 UI 缺口恢复 | G2 |
| 230 | `test/journey-ui-critical-gaps.spec.ts:318` | **Desktop exports a real research package, imports it and continues in a new Session**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 关键 UI 缺口恢复 | G2 |
| 231 | `test/journey-workspace-csv-preview.spec.ts:83` | **工作区里的 CSV 直接在交互表格中打开**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 工作区 CSV 预览 | G2 |
| 232 | `test/journey-workspace-csv-preview.spec.ts:238` | **large numeric CSV opens and oversized CSV gives recoverable guidance**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 工作区 CSV 预览 | G2 |
| 233 | `test/literature-review-artifacts-mocked.spec.ts:27` | **LR-13 child file names and report versions remain isolated**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review Artifact 隔离与版本 | G2 |
| 234 | `test/literature-review-artifacts-mocked.spec.ts:27` | **LR-15 report survives reload with identical content and version**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review Artifact 隔离与版本 | G2 |
| 235 | `test/literature-review-context-mocked.spec.ts:25` | **LR-08 actual Swarm compression retains recoverable evidence**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 上下文压缩与证据 | G2 |
| 236 | `test/literature-review-context-mocked.spec.ts:25` | **LR-12 single-line output supports bounded search, character ranges and duplicate-read advice**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 上下文压缩与证据 | G2 |
| 237 | `test/literature-review-lifecycle-mocked.spec.ts:37` | **LR-16 upstream 503 cancellation leaves the same session and shared MCP usable**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 生命周期与并发 | G2 |
| 238 | `test/literature-review-lifecycle-mocked.spec.ts:109` | **LR-01 invalid arguments are never executed and the model re-issues the call**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 生命周期与并发 | G2 |
| 239 | `test/literature-review-lifecycle-mocked.spec.ts:109` | **LR-02 broken model stream does not execute a partial call**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 生命周期与并发 | G2 |
| 240 | `test/literature-review-lifecycle-mocked.spec.ts:109` | **LR-03 five children roll through two lifecycle permits**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 生命周期与并发 | G2 |
| 241 | `test/literature-review-lifecycle-mocked.spec.ts:109` | **LR-04 one failed child does not lose sibling results**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 生命周期与并发 | G2 |
| 242 | `test/literature-review-lifecycle-mocked.spec.ts:109` | **LR-05 child timeout releases the queued task**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 生命周期与并发 | G2 |
| 243 | `test/literature-review-lifecycle-mocked.spec.ts:109` | **LR-05 reversed dispatch: child timeout releases the queued task**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 生命周期与并发 | G2 |
| 244 | `test/literature-review-lifecycle-mocked.spec.ts:109` | **LR-06 parent cancellation removes queued work**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 生命周期与并发 | G2 |
| 245 | `test/literature-review-lifecycle-mocked.spec.ts:109` | **LR-06 reversed dispatch: parent cancellation removes queued work**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 生命周期与并发 | G2 |
| 246 | `test/literature-review-lifecycle-mocked.spec.ts:109` | **LR-17 repeated invalid arguments fail explicitly after bounded recovery**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 生命周期与并发 | G2 |
| 247 | `test/literature-review-lifecycle-mocked.spec.ts:109` | **LR-18 a clean EOF inside tool arguments recovers without executing the partial call**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 生命周期与并发 | G2 |
| 248 | `test/literature-review-sources-mocked.spec.ts:56` | **LR-09 offline literature source contract**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 文献源契约 | G2 |
| 249 | `test/literature-review-sources-mocked.spec.ts:56` | **LR-10 offline literature source contract**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 文献源契约 | G2 |
| 250 | `test/literature-review-sources-mocked.spec.ts:56` | **LR-11-html offline literature source contract**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 文献源契约 | G2 |
| 251 | `test/literature-review-sources-mocked.spec.ts:56` | **LR-11-broken offline literature source contract**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 文献源契约 | G2 |
| 252 | `test/literature-review-sources-mocked.spec.ts:56` | **LR-11-forbidden offline literature source contract**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 文献源契约 | G2 |
| 253 | `test/literature-review-sources-mocked.spec.ts:56` | **LR-14 offline literature source contract**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 文献源契约 | G2 |
| 254 | `test/literature-review.spec.ts:287` | **Connector 未启用时的失败反馈**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Literature Review 主流程 | G2 |
| 255 | `test/session-run-api-queue-stop.spec.ts:100` | **runs API queues a follow-up while preserving current cancel and replay sequence**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Runs API 排队、停止与重放 | G2 |
| 256 | `test/session-run-queue-stop.spec.ts:95` | **running Session keeps Stop visible while the next prompt can be queued**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 会话运行排队与停止 | G2 |
| 257 | `test/subagent-rename-and-align.spec.ts:271` | **用户可见 subagent 卡片：术语、观测、折叠展开与布局**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Subagent 命名、观测与布局 | G2 |
| 258 | `test/subagent-rename-and-align.spec.ts:416` | **subagent 超时路径：失败状态与可读提示**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Subagent 命名、观测与布局 | G2 |
| 259 | `test/swarm-research-mocked.spec.ts:28` | **Swarm child tool failure recovers and parent delivers report**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Swarm 研究与子任务失败恢复 | G2 |
| 260 | `test/swarm-specialist-mcp-mocked.spec.ts:34` | **Custom Specialist receives dedicated MCP and returns results through Swarm**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Swarm Specialist MCP | G2 |
| 261 | `test/swarm-tool-failure-mocked.spec.ts:30` | **Swarm validation child failure is visible after recovery**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Swarm 工具失败恢复 | G2 |
| 262 | `test/swarm-tool-failure-mocked.spec.ts:30` | **Swarm http503 child failure is visible after recovery**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Swarm 工具失败恢复 | G2 |
| 263 | `test/swarm-tool-failure-mocked.spec.ts:30` | **LR-07 Swarm disconnect child failure is visible after recovery**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | Swarm 工具失败恢复 | G2 |
| 264 | `test/timeouts-runtime-status-user.spec.ts:42` | **用户视角：默认超时策略与 Runtime Status 可读性**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 用户视角超时与 Runtime Status | G2 |
| 265 | `test/timeouts-runtime-status.spec.ts:61` | **用户可配置无限超时、查看运行状态并在会话中追溯超时原因**<br>验证该测试标题所描述的 Web 用户旅程、状态变化和断言 | 超时配置与运行状态追溯 | G2 |

## 5. Desktop mocked E2E 用例明细

| # | 来源与位置 | 用例名称与验证功能 | 功能域 | 门禁 |
| ---: | --- | --- | --- | --- |
| 266 | `apps/desktop/e2e/attachments.spec.ts:58` | **each chosen file is a card above the input, with its type and size**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 附件选择、上传与附件卡片 | G3 |
| 267 | `apps/desktop/e2e/attachments.spec.ts:79` | **a file the route refuses is a failed card, and 重试 sends it again**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 附件选择、上传与附件卡片 | G3 |
| 268 | `apps/desktop/e2e/attachments.spec.ts:105` | **a card's × takes it out of the tray and leaves the uploaded file alone**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 附件选择、上传与附件卡片 | G3 |
| 269 | `apps/desktop/e2e/attachments.spec.ts:124` | **a long press on a card's × offers 删除 and 清空附件**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 附件选择、上传与附件卡片 | G3 |
| 270 | `apps/desktop/e2e/attachments.spec.ts:151` | **删除 in that menu takes only the card it was opened on**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 附件选择、上传与附件卡片 | G3 |
| 271 | `apps/desktop/e2e/attachments.spec.ts:168` | **a selection over the ceiling says so and keeps the first 20**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 附件选择、上传与附件卡片 | G3 |
| 272 | `apps/desktop/e2e/attachments.spec.ts:181` | **sending the turn clears the cards, and only the cards**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 附件选择、上传与附件卡片 | G3 |
| 273 | `apps/desktop/e2e/boot.spec.ts:55` | **with no credential lands on the sign-in page, and a handed token opens the shell**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 启动、凭据与首次进入工作区 | G3 |
| 274 | `apps/desktop/e2e/boot.spec.ts:90` | **with a stored credential resumes the most recent session**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 启动、凭据与首次进入工作区 | G3 |
| 275 | `apps/desktop/e2e/boot.spec.ts:107` | **with an empty workspace asks for the inbox and shows the welcome page**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 启动、凭据与首次进入工作区 | G3 |
| 276 | `apps/desktop/e2e/boot.spec.ts:131` | **an unreachable service shows the offline screen and retries**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 启动、凭据与首次进入工作区 | G3 |
| 277 | `apps/desktop/e2e/boot.spec.ts:142` | **a refused credential is forgotten and the sign-in page returns**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 启动、凭据与首次进入工作区 | G3 |
| 278 | `apps/desktop/e2e/boot.spec.ts:155` | **a health probe ahead of the token gate does not need a credential**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 启动、凭据与首次进入工作区 | G3 |
| 279 | `apps/desktop/e2e/conversation.spec.ts:47` | **a message sent from the composer becomes the turn on screen**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话消息发送 | G3 |
| 280 | `apps/desktop/e2e/conversation.spec.ts:85` | **send stays disabled for whitespace and while the composer is empty**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话消息发送 | G3 |
| 281 | `apps/desktop/e2e/evolve.spec.ts:132` | **a search stays reachable after its turn and opens in the task tab**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果<br>Desktop UI-ST 子集 | Evolve 设计、运行与检查点 | G3 + G4 |
| 282 | `apps/desktop/e2e/evolve.spec.ts:230` | **a long goal reads back in full, and full screen leaves it where it was**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 283 | `apps/desktop/e2e/evolve.spec.ts:305` | **a search started in this window opens its task tab by itself**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 284 | `apps/desktop/e2e/evolve.spec.ts:349` | **the settings row starts a new design when the session's search has finished**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 285 | `apps/desktop/e2e/evolve.spec.ts:369` | **the settings row still opens the create dialog while a search runs, and says why it cannot start**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 286 | `apps/desktop/e2e/evolve.spec.ts:390` | **the create dialog collects the task and hands the whole command to the composer**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 287 | `apps/desktop/e2e/evolve.spec.ts:460` | **a short window scrolls the fields and keeps the start reachable**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 288 | `apps/desktop/e2e/evolve.spec.ts:484` | **the create dialog can send a design that does not pause at checkpoints**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 289 | `apps/desktop/e2e/evolve.spec.ts:515` | **a host with no sandbox asks for the no-isolation confirmation before sending**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 290 | `apps/desktop/e2e/evolve.spec.ts:558` | **a typed design command on a host with no sandbox detours through the confirmation**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 291 | `apps/desktop/e2e/evolve.spec.ts:604` | **a pasted --allow-direct does not answer the warning in the user's place**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 292 | `apps/desktop/e2e/evolve.spec.ts:641` | **picking the evolve skill from the slash palette opens the setup dialog**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 293 | `apps/desktop/e2e/evolve.spec.ts:691` | **a missing runtime greys out the start and is installed from the details**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 294 | `apps/desktop/e2e/evolve.spec.ts:727` | **opening the create dialog re-reads the runtime, so a sidecar that died after the app started blocks the design**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 295 | `apps/desktop/e2e/evolve.spec.ts:789` | **a checkpoint arrives as a card and its confirmation is sent as the reply**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 296 | `apps/desktop/e2e/evolve.spec.ts:828` | **an automatic checkpoint is shown but asks for nothing, and the flow carries on**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 297 | `apps/desktop/e2e/evolve.spec.ts:865` | **a second no-confirm design is pushed although the first one started a search**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 298 | `apps/desktop/e2e/evolve.spec.ts:920` | **a checkpoint's change button writes the note in the card and sends it from there**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 299 | `apps/desktop/e2e/evolve.spec.ts:963` | **the custom-parameter panel states the run limits and never rewrites a program field**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Evolve 设计、运行与检查点 | G3 |
| 300 | `apps/desktop/e2e/export-preview-states.spec.ts:83` | **zh: a stalled recalculation keeps the estimate but cannot authorize the export**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出预览状态 | G3 |
| 301 | `apps/desktop/e2e/export-preview-states.spec.ts:83` | **en: a stalled recalculation keeps the estimate but cannot authorize the export**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出预览状态 | G3 |
| 302 | `apps/desktop/e2e/export-preview-states.spec.ts:131` | **zh: a revision-change failure reaches the alert and the failed row in the interface language**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出预览状态 | G3 |
| 303 | `apps/desktop/e2e/export-preview-states.spec.ts:131` | **en: a revision-change failure reaches the alert and the failed row in the interface language**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出预览状态 | G3 |
| 304 | `apps/desktop/e2e/export-preview-states.spec.ts:176` | **zh: an acknowledged over-cap selection is warned about again after the file set changes**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出预览状态 | G3 |
| 305 | `apps/desktop/e2e/export-preview-states.spec.ts:176` | **en: an acknowledged over-cap selection is warned about again after the file set changes**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出预览状态 | G3 |
| 306 | `apps/desktop/e2e/failed-skill-cards.spec.ts:148` | **zh: 设置 › 技能 shows the skipped package as a failed card and keeps a healthy one intact**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 失败 Skill 卡片 | G3 |
| 307 | `apps/desktop/e2e/failed-skill-cards.spec.ts:181` | **zh: the / palette offers only the skills that loaded**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 失败 Skill 卡片 | G3 |
| 308 | `apps/desktop/e2e/failed-skill-cards.spec.ts:202` | **zh: the specialist skill drawer offers only the skills that loaded**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 失败 Skill 卡片 | G3 |
| 309 | `apps/desktop/e2e/failed-skill-cards.spec.ts:148` | **en: 设置 › 技能 shows the skipped package as a failed card and keeps a healthy one intact**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 失败 Skill 卡片 | G3 |
| 310 | `apps/desktop/e2e/failed-skill-cards.spec.ts:181` | **en: the / palette offers only the skills that loaded**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 失败 Skill 卡片 | G3 |
| 311 | `apps/desktop/e2e/failed-skill-cards.spec.ts:202` | **en: the specialist skill drawer offers only the skills that loaded**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 失败 Skill 卡片 | G3 |
| 312 | `apps/desktop/e2e/failure-cards.spec.ts:53` | **failure cards merge timeout records and remain readable after reload**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果<br>Desktop UI-ST 子集 | 失败卡片与错误记录 | G3 + G4 |
| 313 | `apps/desktop/e2e/failure-cards.spec.ts:178` | **standalone runner_exec timeout does not mark a completed run as timed out**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 失败卡片与错误记录 | G3 |
| 314 | `apps/desktop/e2e/failure-cards.spec.ts:178` | **standalone kernel_idle timeout does not mark a completed run as timed out**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 失败卡片与错误记录 | G3 |
| 315 | `apps/desktop/e2e/failure-cards.spec.ts:178` | **standalone legacy timeout does not mark a completed run as timed out**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 失败卡片与错误记录 | G3 |
| 316 | `apps/desktop/e2e/failure-cards.spec.ts:217` | **a model without a saved API key is explained in both languages**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 失败卡片与错误记录 | G3 |
| 317 | `apps/desktop/e2e/failure-cards.spec.ts:329` | **tool results localize runner, egress and proxy diagnostics without changing English**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 失败卡片与错误记录 | G3 |
| 318 | `apps/desktop/e2e/guide.spec.ts:63` | **a new user is walked through the composer, 设置 and the panel, once**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 引导页与入门操作 | G3 |
| 319 | `apps/desktop/e2e/guide.spec.ts:111` | **跳过 counts as having read it**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 引导页与入门操作 | G3 |
| 320 | `apps/desktop/e2e/guide.spec.ts:127` | **Escape ends it too, and the panel it opened goes back**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 引导页与入门操作 | G3 |
| 321 | `apps/desktop/e2e/guide.spec.ts:142` | **the composer it points at is the welcome page's, not a transcript's**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 引导页与入门操作 | G3 |
| 322 | `apps/desktop/e2e/guide.spec.ts:174` | **设置 › 通用 replays it for someone who dismissed it**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 引导页与入门操作 | G3 |
| 323 | `apps/desktop/e2e/mcp-catalog.spec.ts:32` | **MCP 服务器 catalog filters, partial bulk retry, linked enablement and Try it**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | MCP Catalog | G3 |
| 324 | `apps/desktop/e2e/mcp-controls.spec.ts:33` | **MCP card menus and details keep keyboard, authorization recovery and busy actions usable**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | MCP 控制项 | G3 |
| 325 | `apps/desktop/e2e/mcp-controls.spec.ts:125` | **MCP service switches and edits stay synchronized while defaults remain independent**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | MCP 控制项 | G3 |
| 326 | `apps/desktop/e2e/mcp-import.spec.ts:48` | **MCP 服务器 JSON typing preserves its caret after every valid parse**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | MCP 导入 | G3 |
| 327 | `apps/desktop/e2e/mcp-import.spec.ts:117` | **one Add menu opens the same drawer for manual and JSON configuration**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | MCP 导入 | G3 |
| 328 | `apps/desktop/e2e/mcp-import.spec.ts:179` | **file prefilling keeps each edited entry and exact STDIO arguments**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | MCP 导入 | G3 |
| 329 | `apps/desktop/e2e/mcp-import.spec.ts:225` | **invalid and oversized files recover without premature writes**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | MCP 导入 | G3 |
| 330 | `apps/desktop/e2e/mcp-import.spec.ts:262` | **hidden validation, busy guards and partial retry preserve successful entries**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | MCP 导入 | G3 |
| 331 | `apps/desktop/e2e/mcp-layout.spec.ts:32` | **MCP 服务器 cards, read-only details and responsive bilingual dialogs**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | MCP 布局 | G3 |
| 332 | `apps/desktop/e2e/network-allowlist.spec.ts:185` | **无网络 keeps the saved allowlist and 开放网络 is the only mode that clears it**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | network-allowlist | G3 |
| 333 | `apps/desktop/e2e/network-allowlist.spec.ts:189` | **No network keeps the saved allowlist and only Open network clears it (English UI)**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | network-allowlist | G3 |
| 334 | `apps/desktop/e2e/onboarding-account.spec.ts:258` | **step one can be skipped, and step two cannot**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 账户与 Onboarding | G3 |
| 335 | `apps/desktop/e2e/onboarding-account.spec.ts:320` | **a HUAWEI callback shows the success panel, then enters the workspace**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 账户与 Onboarding | G3 |
| 336 | `apps/desktop/e2e/onboarding-account.spec.ts:355` | **one save writes the nickname, and a reload reads the server copy**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 账户与 Onboarding | G3 |
| 337 | `apps/desktop/e2e/onboarding-account.spec.ts:405` | **signing out asks first, and the credits model turns unavailable**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 账户与 Onboarding | G3 |
| 338 | `apps/desktop/e2e/onboarding-account.spec.ts:453` | **the content is a centred reading column, not the full window**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 账户与 Onboarding | G3 |
| 339 | `apps/desktop/e2e/onboarding-account.spec.ts:473` | **available + spent = earned**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 账户与 Onboarding | G3 |
| 340 | `apps/desktop/e2e/onboarding-account.spec.ts:494` | **the ledger stops at the 1000-row ceiling**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 账户与 Onboarding | G3 |
| 341 | `apps/desktop/e2e/panel-interactions.spec.ts:133` | **every Session's group folds on its own, the open one first and open**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 面板交互 | G3 |
| 342 | `apps/desktop/e2e/panel-interactions.spec.ts:172` | **the search matches the name and the folder, and says when nothing does**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 面板交互 | G3 |
| 343 | `apps/desktop/e2e/panel-interactions.spec.ts:201` | **the workspace tree narrows to the matching files and their folders**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 面板交互 | G3 |
| 344 | `apps/desktop/e2e/panel-interactions.spec.ts:225` | **a row opens the newest version and the picker replaces it in the same tab**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 面板交互 | G3 |
| 345 | `apps/desktop/e2e/panel-interactions.spec.ts:278` | **a version written in another Session names that Session, not the reader's**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 面板交互 | G3 |
| 346 | `apps/desktop/e2e/panel-interactions.spec.ts:312` | **Escape closes the picker and hands focus back to its trigger**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 面板交互 | G3 |
| 347 | `apps/desktop/e2e/panel-interactions.spec.ts:335` | **a document that could not be read says why, and clicking the row again retries it**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 面板交互 | G3 |
| 348 | `apps/desktop/e2e/panel-interactions.spec.ts:442` | **the line opens its record, a second press keeps it, and the panel's own control closes it**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 面板交互 | G3 |
| 349 | `apps/desktop/e2e/panel-interactions.spec.ts:467` | **a long record opens at once, and each folded step is mounted when it is opened**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 面板交互 | G3 |
| 350 | `apps/desktop/e2e/panel-interactions.spec.ts:546` | **a finished shell step shows its output once and keeps audit metadata folded**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 面板交互 | G3 |
| 351 | `apps/desktop/e2e/panel-interactions.spec.ts:618` | **a running child shows the steps the catalog has flushed, not only its own stream**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 面板交互 | G3 |
| 352 | `apps/desktop/e2e/panel-interactions.spec.ts:667` | **an opened fold stays with its child when another record is opened**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 面板交互 | G3 |
| 353 | `apps/desktop/e2e/panel-interactions.spec.ts:719` | **a child with no steps says so once its timeline is opened**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 面板交互 | G3 |
| 354 | `apps/desktop/e2e/panel-interactions.spec.ts:736` | **the divider is a separator the arrow keys resize, and the way back when the document closes**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 面板交互 | G3 |
| 355 | `apps/desktop/e2e/panel-performance.spec.ts:147` | **a 2 MB record opens with no long task on the main thread**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 面板性能与响应 | G3 |
| 356 | `apps/desktop/e2e/previews.spec.ts:140` | **a Python file is a numbered, coloured source page**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 文件与结果预览 | G3 |
| 357 | `apps/desktop/e2e/previews.spec.ts:162` | **a CSV file is a table with a gutter, a numeric column and a row count**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 文件与结果预览 | G3 |
| 358 | `apps/desktop/e2e/previews.spec.ts:173` | **a PNG is drawn from its bytes and toggles between fit and actual size**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 文件与结果预览 | G3 |
| 359 | `apps/desktop/e2e/previews.spec.ts:192` | **a PDF is the browser's viewer, with a download beside it**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 文件与结果预览 | G3 |
| 360 | `apps/desktop/e2e/previews.spec.ts:205` | **a workbook is a table per sheet, with the workbook's own tabs**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 文件与结果预览 | G3 |
| 361 | `apps/desktop/e2e/previews.spec.ts:223` | **a workbook this build cannot read says so instead of drawing an empty sheet**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 文件与结果预览 | G3 |
| 362 | `apps/desktop/e2e/projects.spec.ts:50` | **a Project renamed by double-clicking its name is written through**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 项目管理 | G3 |
| 363 | `apps/desktop/e2e/projects.spec.ts:81` | **a Project name too long for the column ends in … and still leaves room for its controls**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 项目管理 | G3 |
| 364 | `apps/desktop/e2e/projects.spec.ts:135` | **deleting a Project asks first, then removes its fold**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 项目管理 | G3 |
| 365 | `apps/desktop/e2e/projects.spec.ts:183` | **deleting the Project of the open Session leaves a draft in the inbox**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 项目管理 | G3 |
| 366 | `apps/desktop/e2e/remote-hosts.spec.ts:145` | **an SSH machine is registered with its port, login and executable**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 远程 Runner 主机 | G3 |
| 367 | `apps/desktop/e2e/remote-hosts.spec.ts:172` | **a self-deployed Runner is registered with its endpoint and token**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 远程 Runner 主机 | G3 |
| 368 | `apps/desktop/e2e/remote-hosts.spec.ts:195` | **an incomplete form cannot be registered**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 远程 Runner 主机 | G3 |
| 369 | `apps/desktop/e2e/remote-hosts.spec.ts:214` | **an unknown host key is a question with its fingerprint, answered once**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 远程 Runner 主机 | G3 |
| 370 | `apps/desktop/e2e/remote-hosts.spec.ts:244` | **an ssh_config entry prefills the form from the API's own file**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 远程 Runner 主机 | G3 |
| 371 | `apps/desktop/e2e/remote-hosts.spec.ts:271` | **a generated key pair fills the path and shows only the public half**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 远程 Runner 主机 | G3 |
| 372 | `apps/desktop/e2e/remote-hosts.spec.ts:286` | **connect and disconnect are one write each, and the card follows**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 远程 Runner 主机 | G3 |
| 373 | `apps/desktop/e2e/remote-hosts.spec.ts:300` | **a failed connect keeps the reason and the last lines of its log**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 远程 Runner 主机 | G3 |
| 374 | `apps/desktop/e2e/remote-hosts.spec.ts:321` | **a connected machine shows its disk only once its details are opened**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 远程 Runner 主机 | G3 |
| 375 | `apps/desktop/e2e/remote-hosts.spec.ts:343` | **explicit forgetting clears stored credentials and a later password can be saved**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 远程 Runner 主机 | G3 |
| 376 | `apps/desktop/e2e/remote-hosts.spec.ts:380` | **empty fields keep what is stored; a filled one replaces it**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 远程 Runner 主机 | G3 |
| 377 | `apps/desktop/e2e/remote-hosts.spec.ts:405` | **deleting asks first and removes the machine once confirmed**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 远程 Runner 主机 | G3 |
| 378 | `apps/desktop/e2e/remote-hosts.spec.ts:427` | **all catalog machines have details without changing project availability**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果<br>Desktop UI-ST 子集 | 远程 Runner 主机 | G3 + G4 |
| 379 | `apps/desktop/e2e/remote-hosts.spec.ts:459` | **a ticked card is saved as a list, not one write per card**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 远程 Runner 主机 | G3 |
| 380 | `apps/desktop/e2e/research-package.spec.ts:24` | **continuation recovers from a durable failure with a fresh request and a visible sidebar row**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果<br>Desktop UI-ST 子集 | 研究包导出、导入与恢复 | G3 + G4 |
| 381 | `apps/desktop/e2e/research-package.spec.ts:24` | **branch recovers from a durable failure with a fresh request and a visible sidebar row**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果<br>Desktop UI-ST 子集 | 研究包导出、导入与恢复 | G3 + G4 |
| 382 | `apps/desktop/e2e/research-package.spec.ts:77` | **unavailable snapshot {"role":"imported_snapshot","state":"ready","continuationAvailable":false} offers no rejected actions**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出、导入与恢复 | G3 |
| 383 | `apps/desktop/e2e/research-package.spec.ts:77` | **unavailable snapshot {"role":"imported_snapshot","state":"ready"} offers no rejected actions**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出、导入与恢复 | G3 |
| 384 | `apps/desktop/e2e/research-package.spec.ts:77` | **unavailable snapshot {"role":"imported_snapshot","state":"importing","continuationAvailable":true} offers no rejected actions**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出、导入与恢复 | G3 |
| 385 | `apps/desktop/e2e/research-package.spec.ts:77` | **unavailable snapshot {"role":"research_copy","state":"failed","continuationAvailable":true} offers no rejected actions**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出、导入与恢复 | G3 |
| 386 | `apps/desktop/e2e/research-package.spec.ts:91` | **a missing project reports a recoverable export error and stacked Escape only closes the top dialog**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出、导入与恢复 | G3 |
| 387 | `apps/desktop/e2e/research-package.spec.ts:116` | **review states: read-only import and export preparing/failure (zh-CN)**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出、导入与恢复 | G3 |
| 388 | `apps/desktop/e2e/research-package.spec.ts:116` | **review states: read-only import and export preparing/failure (en)**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出、导入与恢复 | G3 |
| 389 | `apps/desktop/e2e/research-package.spec.ts:159` | **a stalled evidence package download explains how to retry (body, zh-CN)**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出、导入与恢复 | G3 |
| 390 | `apps/desktop/e2e/research-package.spec.ts:159` | **a stalled evidence package download explains how to retry (body, en)**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出、导入与恢复 | G3 |
| 391 | `apps/desktop/e2e/research-package.spec.ts:159` | **a stalled evidence package download explains how to retry (headers, zh-CN)**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出、导入与恢复 | G3 |
| 392 | `apps/desktop/e2e/research-package.spec.ts:159` | **a stalled evidence package download explains how to retry (headers, en)**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出、导入与恢复 | G3 |
| 393 | `apps/desktop/e2e/research-package.spec.ts:214` | **session menu exports research with two scope cards**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出、导入与恢复 | G3 |
| 394 | `apps/desktop/e2e/research-package.spec.ts:253` | **the import action defaults to no project and allows an existing project**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出、导入与恢复 | G3 |
| 395 | `apps/desktop/e2e/research-package.spec.ts:323` | **reply menu branches at the selected reply without its later conversation**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 研究包导出、导入与恢复 | G3 |
| 396 | `apps/desktop/e2e/reviewer.spec.ts:162` | **a confirmed delivery is green, and its checks are one press away**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Reviewer 审阅流程 | G3 |
| 397 | `apps/desktop/e2e/reviewer.spec.ts:192` | **a checkpoint over two artifacts names both, in separate sections**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Reviewer 审阅流程 | G3 |
| 398 | `apps/desktop/e2e/reviewer.spec.ts:238` | **a review that never verified delivery is grey, not green**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Reviewer 审阅流程 | G3 |
| 399 | `apps/desktop/e2e/reviewer.spec.ts:256` | **a structure-only review is green because it never claimed delivery**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Reviewer 审阅流程 | G3 |
| 400 | `apps/desktop/e2e/reviewer.spec.ts:271` | **a delivery that was checked and found incomplete is red**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Reviewer 审阅流程 | G3 |
| 401 | `apps/desktop/e2e/reviewer.spec.ts:304` | **a verdict on a replaced version says it is history, and offers a re-run**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Reviewer 审阅流程 | G3 |
| 402 | `apps/desktop/e2e/reviewer.spec.ts:320` | **the built-in Review Specialist is always listed and carries no switch**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Reviewer 审阅流程 | G3 |
| 403 | `apps/desktop/e2e/reviewer.spec.ts:355` | **the session's automatic review and level are written and survive a reload**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Reviewer 审阅流程 | G3 |
| 404 | `apps/desktop/e2e/reviewer.spec.ts:402` | **会话设置 asks for a review now, and automatic review being off does not stop it**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Reviewer 审阅流程 | G3 |
| 405 | `apps/desktop/e2e/reviewer.spec.ts:448` | **a review already under way is stopped from the same row**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Reviewer 审阅流程 | G3 |
| 406 | `apps/desktop/e2e/reviewer.spec.ts:478` | **the artifact dialog's 审查 tab shows the version's verdict and can queue a re-run**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Reviewer 审阅流程 | G3 |
| 407 | `apps/desktop/e2e/reviewer.spec.ts:561` | **the outcome matrix keeps Quick and Deep apart, and a skip says why**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Reviewer 审阅流程 | G3 |
| 408 | `apps/desktop/e2e/reviewer.spec.ts:775` | **an automatic review's card arrives when the coordinator finishes, with no click**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Reviewer 审阅流程 | G3 |
| 409 | `apps/desktop/e2e/reviewer.spec.ts:825` | **a reviewer switched off on the server still says why the session cannot review**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Reviewer 审阅流程 | G3 |
| 410 | `apps/desktop/e2e/scientific-memory.spec.ts:357` | **a report's evidence chip opens its details and provenance**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Scientific Memory | G3 |
| 411 | `apps/desktop/e2e/scientific-memory.spec.ts:421` | **a citation card deletes one evidence record and the report keeps working (zh-CN)**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Scientific Memory | G3 |
| 412 | `apps/desktop/e2e/scientific-memory.spec.ts:421` | **a citation card deletes one evidence record and the report keeps working (en)**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Scientific Memory | G3 |
| 413 | `apps/desktop/e2e/scientific-memory.spec.ts:477` | **a report's artifact chip opens the artifact itself, in a dialog over the report**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Scientific Memory | G3 |
| 414 | `apps/desktop/e2e/scientific-memory.spec.ts:553` | **Escape closes the card opened over a report's dialog, not the dialog under it**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Scientific Memory | G3 |
| 415 | `apps/desktop/e2e/scientific-memory.spec.ts:601` | **a chip press draws the dialog's frame before the version's bytes land**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Scientific Memory | G3 |
| 416 | `apps/desktop/e2e/scientific-memory.spec.ts:633` | **a provenance tab opens at its first line, not where the preview was left**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Scientific Memory | G3 |
| 417 | `apps/desktop/e2e/scientific-memory.spec.ts:668` | **a 上游文件 link opens the dependency beside the dialog, not in place of it**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Scientific Memory | G3 |
| 418 | `apps/desktop/e2e/scientific-memory.spec.ts:723` | **the card names a rejected credential instead of blaming a timeout**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Scientific Memory | G3 |
| 419 | `apps/desktop/e2e/scientific-memory.spec.ts:747` | **a disabled memory graph says so in the card instead of an empty story**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Scientific Memory | G3 |
| 420 | `apps/desktop/e2e/scientific-memory.spec.ts:775` | **the card retries a citation after memory_graph_unreachable and shows it once the graph answers**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Scientific Memory | G3 |
| 421 | `apps/desktop/e2e/scientific-memory.spec.ts:775` | **the card retries a citation after memory_graph_query_limit and shows it once the graph answers**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Scientific Memory | G3 |
| 422 | `apps/desktop/e2e/scientific-memory.spec.ts:813` | **the card retries a citation when the query request itself fails**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Scientific Memory | G3 |
| 423 | `apps/desktop/e2e/scientific-memory.spec.ts:839` | **a provenance hop that cannot reach the graph is an error, not an empty story**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Scientific Memory | G3 |
| 424 | `apps/desktop/e2e/scientific-memory.spec.ts:868` | **a provenance hop that is refused for its credential offers the settings route**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Scientific Memory | G3 |
| 425 | `apps/desktop/e2e/scientific-memory.spec.ts:903` | **the memory state reads beside the switch, and only while the switch is on**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Scientific Memory | G3 |
| 426 | `apps/desktop/e2e/search-dialog.spec.ts:104` | **the title row's magnifier opens 搜索, and 全部 groups the hits newest first**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 搜索对话框 | G3 |
| 427 | `apps/desktop/e2e/search-dialog.spec.ts:135` | **Ctrl+K opens the same dialog, the arrows walk it, and Enter opens the hit**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 搜索对话框 | G3 |
| 428 | `apps/desktop/e2e/search-dialog.spec.ts:168` | **a kind shows only its own hits, and the answer withholds its count**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 搜索对话框 | G3 |
| 429 | `apps/desktop/e2e/search-dialog.spec.ts:191` | **a hit for an archived Session is not drawn**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 搜索对话框 | G3 |
| 430 | `apps/desktop/e2e/search-dialog.spec.ts:220` | **Escape closes from the footer's kinds, and the magnifier takes the focus back**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 搜索对话框 | G3 |
| 431 | `apps/desktop/e2e/search-dialog.spec.ts:251` | **an archived hit disappears when its listing lands after the answer**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 搜索对话框 | G3 |
| 432 | `apps/desktop/e2e/search-dialog.spec.ts:282` | **a click on the overlay closes 搜索, and the magnifier keeps the focus**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 搜索对话框 | G3 |
| 433 | `apps/desktop/e2e/session-import-drop.spec.ts:38` | **a package dropped on the import dialog is not also uploaded as an attachment**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话导入与拖放 | G3 |
| 434 | `apps/desktop/e2e/session-import-drop.spec.ts:67` | **a package dropped on the dialog itself, not on its dashed zone, is not uploaded either**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话导入与拖放 | G3 |
| 435 | `apps/desktop/e2e/session-import-drop.spec.ts:92` | **a package the dialog could not read leaves no error behind when the import is cancelled**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话导入与拖放 | G3 |
| 436 | `apps/desktop/e2e/session-import-drop.spec.ts:114` | **a drag over an open palette promises nothing, and releasing uploads nothing**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话导入与拖放 | G3 |
| 437 | `apps/desktop/e2e/session-import-drop.spec.ts:134` | **a package dropped on the import dialog and then cancelled leaves the composer empty**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话导入与拖放 | G3 |
| 438 | `apps/desktop/e2e/session-menu-flyout.spec.ts:56` | **the session menu's flyouts end inside a 1280px window**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话菜单浮层 | G3 |
| 439 | `apps/desktop/e2e/session-menu-flyout.spec.ts:56` | **the session menu's flyouts end inside a 1024px window**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话菜单浮层 | G3 |
| 440 | `apps/desktop/e2e/session-menu-flyout.spec.ts:56` | **the session menu's flyouts end inside a 960px window**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话菜单浮层 | G3 |
| 441 | `apps/desktop/e2e/sessions.spec.ts:56` | **a title renamed in the bar is written through and survives a reload**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话管理 | G3 |
| 442 | `apps/desktop/e2e/sessions.spec.ts:89` | **a Session cannot be renamed to the sentinel that means it has no name**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话管理 | G3 |
| 443 | `apps/desktop/e2e/sessions.spec.ts:108` | **deleting the open Session asks first, then returns to a draft**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话管理 | G3 |
| 444 | `apps/desktop/e2e/sessions.spec.ts:151` | **新建会话 writes no row until the first message names it**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话管理 | G3 |
| 445 | `apps/desktop/e2e/sessions.spec.ts:175` | **the first message names the bar as soon as it names the sidebar row**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话管理 | G3 |
| 446 | `apps/desktop/e2e/sessions.spec.ts:204` | **a run's replayed record cannot undo a newer name**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话管理 | G3 |
| 447 | `apps/desktop/e2e/sessions.spec.ts:272` | **a draft left in one Project is not carried to the next**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 会话管理 | G3 |
| 448 | `apps/desktop/e2e/settings-interactions.spec.ts:392` | **Skills toolbar stays right-aligned before load and after a load error**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 449 | `apps/desktop/e2e/settings-interactions.spec.ts:430` | **catalog toolbars keep search and add together at narrow widths (zh-CN)**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 450 | `apps/desktop/e2e/settings-interactions.spec.ts:430` | **catalog toolbars keep search and add together at narrow widths (en)**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 451 | `apps/desktop/e2e/settings-interactions.spec.ts:170` | **create a specialist on a full page, discard a draft, then persist examples**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 452 | `apps/desktop/e2e/settings-interactions.spec.ts:201` | **drawer cancellation preserves the draft and confirmation configures separate skills and MCP**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 453 | `apps/desktop/e2e/settings-interactions.spec.ts:237` | **keeps an explicit specific selection with nothing listed**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 454 | `apps/desktop/e2e/settings-interactions.spec.ts:259` | **a refused save retains all fields and retry succeeds**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 455 | `apps/desktop/e2e/settings-interactions.spec.ts:277` | **custom cards use Try and Delete while editing is in details**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 456 | `apps/desktop/e2e/settings-interactions.spec.ts:312` | **built-in details are read-only and disabling prevents Try**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 457 | `apps/desktop/e2e/settings-interactions.spec.ts:335` | **a partial bulk failure reloads the rows already saved**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 458 | `apps/desktop/e2e/settings-interactions.spec.ts:346` | **catalog source tabs and search filter the cards**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 459 | `apps/desktop/e2e/settings-interactions.spec.ts:359` | **a prompt example opens a new bound session without submitting a Run**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 460 | `apps/desktop/e2e/settings-interactions.spec.ts:371` | **Try reports a concurrent disable rejected by the API**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 461 | `apps/desktop/e2e/settings-interactions.spec.ts:534` | **creates and tests a custom server from an empty list**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 462 | `apps/desktop/e2e/settings-interactions.spec.ts:592` | **a custom server is written whole, with its env and transport**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 463 | `apps/desktop/e2e/settings-interactions.spec.ts:628` | **a server can be tested from its card and stopped or started in its edit form**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 464 | `apps/desktop/e2e/settings-interactions.spec.ts:659` | **default source selection survives reopening without changing permissions or service state**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 465 | `apps/desktop/e2e/settings-interactions.spec.ts:705` | **bulk enablement preserves unlisted defaults and unrelated overrides**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 466 | `apps/desktop/e2e/settings-interactions.spec.ts:720` | **a rejected default selection keeps the saved value and allows retry**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果<br>Desktop UI-ST 子集 | 设置面板交互 | G3 + G4 |
| 467 | `apps/desktop/e2e/settings-interactions.spec.ts:740` | **a failed test shows the provider's own reason**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 468 | `apps/desktop/e2e/settings-interactions.spec.ts:753` | **a blank secret key is refused before a request is made**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 469 | `apps/desktop/e2e/settings-interactions.spec.ts:771` | **deleting a custom server asks first**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 470 | `apps/desktop/e2e/settings-interactions.spec.ts:800` | **states the ordering rule and writes a value in milliseconds when its field is left**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 471 | `apps/desktop/e2e/settings-interactions.spec.ts:834` | **a sub-second timeout can be typed through its leading zero**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 472 | `apps/desktop/e2e/settings-interactions.spec.ts:869` | **refuses a turn limit below the idle limit at the field, without a write**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 473 | `apps/desktop/e2e/settings-interactions.spec.ts:896` | **keeps the reader's edits when the service refuses the write**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 474 | `apps/desktop/e2e/settings-interactions.spec.ts:932` | **the ordering note keeps its own line and leaves the hint its width (zh-CN)**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 475 | `apps/desktop/e2e/settings-interactions.spec.ts:932` | **the ordering note keeps its own line and leaves the hint its width (en)**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 476 | `apps/desktop/e2e/settings-interactions.spec.ts:986` | **a refused write says why and keeps the draft**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 477 | `apps/desktop/e2e/settings-interactions.spec.ts:1001` | **leaving a pane keeps what was written, because there is no draft to drop**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 478 | `apps/desktop/e2e/settings-interactions.spec.ts:1017` | **Escape and the rail's 会话 both leave it, and 设置 opens it again**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 479 | `apps/desktop/e2e/settings-interactions.spec.ts:1037` | **a category folds without losing the pane on screen**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 480 | `apps/desktop/e2e/settings-interactions.spec.ts:1050` | **there is no footer to save or close with, because every pane writes on its press**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 481 | `apps/desktop/e2e/settings-interactions.spec.ts:1073` | **JiuwenSwarm built-in and local switches work without ScienceDiscovery skills**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 482 | `apps/desktop/e2e/settings-interactions.spec.ts:1105` | **a bulk press moves every row before the write answers**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 483 | `apps/desktop/e2e/settings-interactions.spec.ts:1155` | **same-named skills use separate switches and bulk actions include built-ins**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 484 | `apps/desktop/e2e/settings-interactions.spec.ts:1184` | **a refused built-in switch keeps its saved state and reports the failure**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 485 | `apps/desktop/e2e/settings-interactions.spec.ts:1213` | **a bundled skill defaults on and its first disable survives a reload**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 486 | `apps/desktop/e2e/settings-interactions.spec.ts:1239` | **bulk enable continues after one skill fails and shows the saved state**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 487 | `apps/desktop/e2e/settings-interactions.spec.ts:1260` | **a card opens to the skill's source and instructions**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 488 | `apps/desktop/e2e/settings-interactions.spec.ts:1281` | **switching back paints the remembered list before the refresh answers**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 489 | `apps/desktop/e2e/settings-interactions.spec.ts:1317` | **a refresh that fails keeps the remembered list under the failure**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 490 | `apps/desktop/e2e/settings-interactions.spec.ts:1342` | **a failed probe says what to fix and keeps the endpoint's own reason**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 491 | `apps/desktop/e2e/settings-interactions.spec.ts:1356` | **an unreachable address is explained in Chinese with the API's sentence under it**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 492 | `apps/desktop/e2e/settings-interactions.spec.ts:1381` | **a category this client does not know keeps the API's own sentence**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 493 | `apps/desktop/e2e/settings-interactions.spec.ts:1399` | **the add form creates the provider, its model and the default in one chain**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 494 | `apps/desktop/e2e/settings-interactions.spec.ts:1423` | **a fetched model list opens over the dialog and scrolls to every entry**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 495 | `apps/desktop/e2e/settings-interactions.spec.ts:1505` | **the provider chooser picks a preset and closes one Escape at a time**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 496 | `apps/desktop/e2e/settings-interactions.spec.ts:1545` | **a profile that fails its test is saved but never becomes the default**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 497 | `apps/desktop/e2e/settings-interactions.spec.ts:1576` | **a row's delete asks first, and the row leaves only with the request**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 498 | `apps/desktop/e2e/settings-interactions.spec.ts:1652` | **运行环境 paints Runner cards first, then the remembered catalog on a revisit**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 499 | `apps/desktop/e2e/settings-interactions.spec.ts:1692` | **模型用量 paints its metric and table skeleton first, then the remembered summary on a revisit**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板交互 | G3 |
| 500 | `apps/desktop/e2e/settings-keyboard.spec.ts:86` | **打开设置后键盘在对话框里，一次 Tab 也不会落到被遮住的页面上**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板键盘可访问性 | G3 |
| 501 | `apps/desktop/e2e/settings-keyboard.spec.ts:108` | **Tab 走到面板末尾会绕回起点，焦点始终不出对话框**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板键盘可访问性 | G3 |
| 502 | `apps/desktop/e2e/settings-keyboard.spec.ts:143` | **Escape 关闭设置后焦点回到打开它的「设置」按钮**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板键盘可访问性 | G3 |
| 503 | `apps/desktop/e2e/settings-keyboard.spec.ts:169` | **嵌套的添加模型对话框里 Tab 也不会走到被遮住的页面上**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板键盘可访问性 | G3 |
| 504 | `apps/desktop/e2e/settings-keyboard.spec.ts:195` | **背板盖住页面但留出侧栏：鼠标的出口在侧栏，键盘的出口在 Escape**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板键盘可访问性 | G3 |
| 505 | `apps/desktop/e2e/settings-keyboard.spec.ts:223` | **技能抽屉自己折返：Tab 从抽屉的「确定」不会落到它背后的表单**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 设置面板键盘可访问性 | G3 |
| 506 | `apps/desktop/e2e/settings.spec.ts:58` | **a default model chosen in 设置 is still the default after a reload**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 基础设置与持久化 | G3 |
| 507 | `apps/desktop/e2e/settings.spec.ts:105` | **the interface language is applied at once and remembered on this device**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 基础设置与持久化 | G3 |
| 508 | `apps/desktop/e2e/setup.spec.ts:34` | **a workspace with no model opens the gate, and the shell waits for a tested model**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 工作区初始化与模型配置 | G3 |
| 509 | `apps/desktop/e2e/shell-interactions.spec.ts:79` | **the panel control opens the panel and hands over to its own collapse**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Shell、Toast、确认框与侧栏交互 | G3 |
| 510 | `apps/desktop/e2e/shell-interactions.spec.ts:106` | **the rename prompt refuses an empty name and Escape keeps the old one**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Shell、Toast、确认框与侧栏交互 | G3 |
| 511 | `apps/desktop/e2e/shell-interactions.spec.ts:130` | **a category opens its topics, a topic fills the composer, and the chip clears**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Shell、Toast、确认框与侧栏交互 | G3 |
| 512 | `apps/desktop/e2e/shell-interactions.spec.ts:153` | **a notice leaves on its own, an error stays long enough to be read**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Shell、Toast、确认框与侧栏交互 | G3 |
| 513 | `apps/desktop/e2e/shell-interactions.spec.ts:168` | **a failure is still on screen when a notice would have gone**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Shell、Toast、确认框与侧栏交互 | G3 |
| 514 | `apps/desktop/e2e/shell-interactions.spec.ts:186` | **a toast can be dismissed before its timer runs out**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Shell、Toast、确认框与侧栏交互 | G3 |
| 515 | `apps/desktop/e2e/shell-interactions.spec.ts:199` | **Escape answers the confirmation and does not accept it**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Shell、Toast、确认框与侧栏交互 | G3 |
| 516 | `apps/desktop/e2e/shell-interactions.spec.ts:234` | **开放网络 asks before it is written, and cancelling keeps the mode**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Shell、Toast、确认框与侧栏交互 | G3 |
| 517 | `apps/desktop/e2e/shell-interactions.spec.ts:268` | **pressing the mode that is already active asks nothing and writes nothing**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Shell、Toast、确认框与侧栏交互 | G3 |
| 518 | `apps/desktop/e2e/shell-interactions.spec.ts:291` | **the count is fetched once and then read from its cache**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Shell、Toast、确认框与侧栏交互 | G3 |
| 519 | `apps/desktop/e2e/shell-interactions.spec.ts:313` | **an offline machine shows the link without a number**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Shell、Toast、确认框与侧栏交互 | G3 |
| 520 | `apps/desktop/e2e/shell-interactions.spec.ts:324` | **a folded sidebar is still folded after a reload**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | Shell、Toast、确认框与侧栏交互 | G3 |
| 521 | `apps/desktop/e2e/stopped-run-files.spec.ts:141` | **a cancelled run lists the files it left behind and publishes one on request**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 停止运行后的文件处理 | G3 |
| 522 | `apps/desktop/e2e/structure-viewer.spec.ts:72` | **a structure file opens the viewer, and the box is the way into full screen**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 结构文件查看器 | G3 |
| 523 | `apps/desktop/e2e/structure-viewer.spec.ts:105` | **a file that is not a structure is shown as text, with no viewer**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 结构文件查看器 | G3 |
| 524 | `apps/desktop/e2e/ui-st-smoke.spec.ts:163` | **GJ-03 report artifact opens memory evidence and provenance in one continuous UI flow**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果<br>Desktop UI-ST 子集 | 跨功能 UI 状态连续性 | G3 + G4 |
| 525 | `apps/desktop/e2e/ui-st-smoke.spec.ts:234` | **the sidebar fold names the older Sessions it holds and reveals exactly those**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果<br>Desktop UI-ST 子集 | 跨功能 UI 状态连续性 | G3 + G4 |
| 526 | `apps/desktop/e2e/ui-st-smoke.spec.ts:29` | **GJ-02 session rename survives a reload**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果<br>Desktop UI-ST 子集 | 跨功能 UI 状态连续性 | G3 + G4 |
| 527 | `apps/desktop/e2e/ui-st-smoke.spec.ts:43` | **GJ-03 memory setting writes through and remains visible after refresh**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果<br>Desktop UI-ST 子集 | 跨功能 UI 状态连续性 | G3 + G4 |
| 528 | `apps/desktop/e2e/ui-st-smoke.spec.ts:62` | **GJ-01 first-run setup carries model, approval-ready state and the first workspace**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果<br>Desktop UI-ST 子集 | 跨功能 UI 状态连续性 | G3 + G4 |
| 529 | `apps/desktop/e2e/ui-st-smoke.spec.ts:82` | **GJ-04 remote Runner connection can be retried and disconnected from its details**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果<br>Desktop UI-ST 子集 | 跨功能 UI 状态连续性 | G3 + G4 |
| 530 | `apps/desktop/e2e/ui-st-smoke.spec.ts:115` | **GJ-05 parallel Session outputs stay separated when the panel is refreshed**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果<br>Desktop UI-ST 子集 | 跨功能 UI 状态连续性 | G3 + G4 |
| 531 | `apps/desktop/e2e/ui-st-smoke.spec.ts:146` | **GJ-06 two Sessions keep their titles and selected conversation separate after reload**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果<br>Desktop UI-ST 子集 | 跨功能 UI 状态连续性 | G3 + G4 |
| 532 | `apps/desktop/e2e/workspace.spec.ts:57` | **a chosen file is uploaded to the open session and held in the composer's tray**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 工作区文件上传与会话隔离 | G3 |
| 533 | `apps/desktop/e2e/workspace.spec.ts:90` | **a file over the health-reported ceiling is refused without a request**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 工作区文件上传与会话隔离 | G3 |
| 534 | `apps/desktop/e2e/workspace.spec.ts:110` | **a file dragged over the window is announced, and dropping it uploads it**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 工作区文件上传与会话隔离 | G3 |
| 535 | `apps/desktop/e2e/workspace.spec.ts:132` | **a dropped file with path segments uploads only its basename**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 工作区文件上传与会话隔离 | G3 |
| 536 | `apps/desktop/e2e/workspace.spec.ts:160` | **an archived session opens from 会话管理 read-only and refuses the drop**<br>验证该测试标题所描述的 Desktop UI 行为、状态变化和持久化结果 | 工作区文件上传与会话隔离 | G3 |

## 6. Desktop real smoke 用例明细

| # | 来源与位置 | 用例名称与验证功能 | 功能域 | 门禁 |
| ---: | --- | --- | --- | --- |
| 537 | `apps/desktop/e2e-real/conversation.real.spec.ts:60` | **a real model answer streams into the turn and is persisted**<br>验证真实 API、真实模型或真实 Runner 条件下的 Desktop 用户流程 | 真实模型会话与停止 | G6 |
| 538 | `apps/desktop/e2e-real/conversation.real.spec.ts:83` | **Stop ends the live run, and the service records it as cancelled**<br>验证真实 API、真实模型或真实 Runner 条件下的 Desktop 用户流程 | 真实模型会话与停止 | G6 |
| 539 | `apps/desktop/e2e-real/models.real.spec.ts:65` | **a model profile is tested against the real endpoint**<br>验证真实 API、真实模型或真实 Runner 条件下的 Desktop 用户流程 | 真实模型配置与端点 | G6 |
| 540 | `apps/desktop/e2e-real/permission.real.spec.ts:62` | **approving a real tool call lets the same run finish**<br>验证真实 API、真实模型或真实 Runner 条件下的 Desktop 用户流程 | 真实工具调用审批 | G6 |
| 541 | `apps/desktop/e2e-real/runner.real.spec.ts:73` | **the real Runner catalog opens local machine details**<br>验证真实 API、真实模型或真实 Runner 条件下的 Desktop 用户流程 | 真实 Runner 本地与远程资源 | G6 |
| 542 | `apps/desktop/e2e-real/runner.real.spec.ts:91` | **a connected remote Runner reports its real resources**<br>验证真实 API、真实模型或真实 Runner 条件下的 Desktop 用户流程 | 真实 Runner 本地与远程资源 | G6 |
| 543 | `apps/desktop/e2e-real/setup.real.spec.ts:48` | **the first-run entry tests a real provider before unlocking the workspace**<br>验证真实 API、真实模型或真实 Runner 条件下的 Desktop 用户流程 | 真实 Provider 首次设置 | G6 |
| 544 | `apps/desktop/e2e-real/workspace.real.spec.ts:58` | **an uploaded file is stored, listed and previewed from the real workspace**<br>验证真实 API、真实模型或真实 Runner 条件下的 Desktop 用户流程 | 真实工作区文件上传与预览 | G6 |

## 7. 去重与范围说明

- 计数单位是测试身份。非浏览器 ST 使用 shared runner 冻结的 plan identity，Playwright 用例使用源码文件、位置和标题构成的测试身份。
- Desktop UI-ST 通过同一 Desktop suite 的 `--grep @ui-st` 选出 14 个用例，因此不再加到 271 中。
- Web UI-ST 通过 shared runner 从 Web mocked 旅程中选择 6 个用例，因此不再加到 196 中。
- 报告范围严格对应前面确认的 544 个用例。仓库中另有独立的 opt-in real Web E2E 和 native agent real smoke，它们不属于本报告的 544 个集合。
- 本报告没有按文件数估算用例数。每个展开后的 `test()`、参数化实例或命令型检查均单独列出。

## 8. webapp-testing 复核与缺失统计

本节记录 2026-12-01 使用 `webapp-testing` 的 Playwright collection/list 模式对当前源码进行的复核。由于本次目标是核对测试身份，收集阶段不需要启动 Web 应用。

| 对比项 | 数量 | 说明 |
| --- | ---: | --- |
| 报告中的明细 | 544 | 本报告第 3 至第 6 节的全部明细 |
| 当前源码实际收集到的用例 | 544 | 非浏览器 ST 69、Web mocked E2E 196、Desktop mocked E2E 271、Desktop real smoke 8 |
| 当前源码有、报告没有 | 0 | 缺失 ST 用例数量 |
| 报告有、当前源码没有 | 0 | 没有发现过期明细 |
| 报告重复身份 | 0 | 按源码路径、测试位置、标题或 shared runner identity 去重后统计 |
| 当前收集结果重复身份 | 0 | 按相同测试身份统计 |

测试身份比对使用源码路径、Playwright 测试行号、用例标题，以及非浏览器 ST 的 shared runner identity。Web UI-ST 6 个用例和 Desktop UI-ST 14 个用例已经分别包含在 Web mocked E2E 与 Desktop mocked E2E 的统计中，没有重复加到 544 中。

因此，按“当前源码实际收集到但报告未收录”的口径，当前仓库**缺失的 ST 用例数量为 0 个**。

仓库 source inventory 另外报告了 31 个高风险行为源码文件缺少测试证据映射。这是源码与测试证据的映射缺口，不代表报告漏列了 31 个 ST 用例，也不改变上述 544 个测试身份的完整比对结果。
