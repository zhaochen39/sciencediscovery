# ScienceDiscovery 全项目 ST Gap Audit：执行摘要

审计日期：2026-12-01。审计为只读，报告目录最终保留 7 个指定 Markdown 文件。

## 1. 最终判断

ScienceDiscovery 的测试体系很厚，但系统层分散在 tagged Node、Web/Desktop Playwright、API journey、contract、Runner/sandbox 和 Python external suites 中。当前可发现的候选身份为 614 个：536 个 hermetic 候选（68 Node ST、196 Web mocked、271 Desktop mocked、1 Desktop stack）和 78 个 real/opt-in 候选（70 Web real、8 Desktop real）。它们是候选身份，不是执行通过数。

本次没有运行完整 real E2E、付费模型、Neo4j、NPU、压力测试或完整 Python shared plan。Windows 环境缺少 uv，python3 是 shim，JiuwenSwarm 启动脚本不可用，tagged selftest 和 test:list 因 collection/harness 前提受阻。因此所有未实际运行的层均标为 NOT_EXECUTED、BLOCKED 或 NOT_VERIFIED。

## 2. 业务场景覆盖

业务矩阵按实际代码和测试证据登记 167 个场景，其中 2 个为产品尚未实现的 N/A，覆盖分母为 165：

| 状态 | 数量 | 解释 |
| --- | ---: | --- |
| COVERED | 93 | 有足够的系统边界和结果断言；不代表本次重跑通过 |
| PARTIAL | 33 | 只覆盖部分链路、角色、状态或依赖 |
| WEAK | 7 | 主要验证中间状态、HTTP 或可见性，缺最终业务结果 |
| MISSING | 11 | 未发现足够测试证据 |
| NOT_IN_CI | 14 | 有资产但没有进入预期门禁 |
| NOT_EXECUTED | 0 | 运行期未执行的候选统一记录为 BLOCKED/NOT_VERIFIED，不把静态审计伪装成通过 |
| BLOCKED | 6 | 依赖 uv、Neo4j、real runner、sidecar 或外部服务 |
| UNKNOWN | 1 | 证据不足，无法判断 |
| N/A | 2 | 当前产品实现不存在 |
| 合计 | 167 | 165 个有效场景 + 2 个 N/A |

有效分母上的代码审计覆盖为 93/165 = 56.4%；PARTIAL 和 WEAK 不计入 COVERED，NOT_IN_CI、BLOCKED、UNKNOWN 不当作 MISSING。该比例是场景级审计指标，不是代码行覆盖率。

## 3. 主要领域

| 领域 | 结论 |
| --- | --- |
| Web/Desktop 前端 | 196 Web mocked、271 Desktop mocked 和少量 real 候选覆盖了大量页面状态；登录、Usage、全局搜索、权限撤销、Idea Tree、WebSearch、部分 settings/reload 仍有缺口 |
| 后端 API | Project/Session/Run、SSE、artifact、设置和配置路由证据丰富；跨资源授权、幂等、事务回滚、最终数据状态仍偏弱 |
| Agent/Tool/Sandbox | Native/Jiuwen、工具注册、workspace bindings、Runner 和 sandbox 有大量局部测试；“批准后工具是否真实执行到 Runner”仍是 P0 断点 |
| Workflow | 会话、研究、Reviewer、Evolve 和 research package 有分散覆盖，完整科研链路与失败恢复未闭合 |
| 数据/Artifact | CAS、revision、viewer、provenance 有测试；下载、hash、版本链、删除级联、重启恢复需要真实 round trip |
| E2E 与 CI | L1-L5、冻结 plan、summary、coverage 和 Playwright report 机制完整；real/external 依赖和未接入 CI 的 API journey 造成覆盖盲区 |

## 4. 最严重的 10 个缺口

1. 权限允许后，工具是否真的在 sandbox/Runner 执行并产生最终 artifact。
2. Project→Session→Run→Tool→Artifact→reload/download 完整工作流。
3. Native 与 JiuwenSwarm 执行器的事件、上下文和 provenance 一致性。
4. Permission deny、grant epoch 过期、队列失败时的 fail-closed 行为。
5. Runner timeout、cancel、restart、remote disconnect 和资源清理。
6. CAS 双进程提交、崩溃窗口、版本头和 lease 一致性。
7. 跨项目/会话/Runner/artifact 的授权和 IDOR 负向矩阵。
8. 55/56 个 API journey driver 未进入默认 CI 计划。
9. Desktop/Electron shell 启动、导出字节正确性和凭据存储。
10. Idea Tree/Evolve、MCP OAuth/secret、WebSearch native 和 memory-graph 的真实外部边界。

## 5. P0/P1/P2/P3 与 2,000 目标

详细缺口表的首轮跨项目统计仍为 P0 11 项、P1 18 项、P2 14 项、P3 8 项；本轮客户端深度审计先得到 728 个唯一 ST；二次全代码走读又确认 815 个遗漏，当前客户端完整新增池为 1,543 个唯一 ST，并保留 56 个 API journey 作为独立激活项；后端全量走读又新增 290 条。按客户端范围计算的 1,947 是阶段值，当前全量规划身份更新为 2,237；Web 不进入这一口径。

2,000 是长期建设目标，不是本轮要凑出的缺口数量。1,947 只是后端复核前的阶段性 Desktop/API 规划量；后端全量走读后当前规划身份为 2,237，仍需实现、执行并接入 CI。不能用重复参数组合、纯 mock 或只断言 HTTP 200 的测试填充目标。

## 6. 下一阶段先做的 10 个 ST

优先落地：权限→真实 Runner→artifact；Project→Session→Run→reload；跨执行器 contract；Runner recovery；CAS/版本一致性；跨资源授权；API journey 接入 CI；Electron shell 启动和导出；MCP OAuth/secret 生命周期；Idea Tree/Evolve/WebSearch 的失败恢复。每个用例需有唯一 ID、代码入口、成功/失败条件、环境前提、CI profile、最终状态断言和可收集报告。

## 7. 已验证和受限区域

已验证静态结果：ci:catalog:check PASS（11 cases、20 tags、4 layers）、ci:selftest PASS（55 tests，37 pass、18 skipped）、E2E metadata PASS（141 spec files、0 errors）、Playwright discovery 完成。受限区域：Python shared plan、JiuwenSwarm real、Neo4j、NPU、real model、完整 Actions 运行期和压力测试。

## 8. 本轮客户端深度审计结论（覆盖此前 251/279 的客户端估算）

用户提出的两个例子——“创建项目→创建会话→发送消息”以及“登录→设置→通用→切换语言”——应按完整业务旅程计数，并在同一个场景内验证成功、最终状态和 reload；中英文两个选项不应机械拆成两个低价值用例。

本轮重新走读 apps/desktop/src/views/SystemSettingsDialog.tsx、apps/desktop/src/views/settings/**、ModelForm.tsx、Desktop API 封装、schema、API 路由、Runner/Agent/Sandbox 相关入口后，得到以下新口径：

| 指标 | 数量 | 说明 |
|---|---:|---|
| Desktop 设置导航实际分组 | **9** | 通用、模型、技能、MCP、专家、科学记忆、网络、远程、超时 |
| 设置相关静态控件声明 | **142** | 不含动态数据项展开 |
| 设置 API 总函数 | **49** | api/settings.ts |
| 当前设置源码直接使用 | **29** | 其余 20 个 API-only |
| 当前设置相关 UI ST | **46** | mock 为主，另有少量 reload/Remote Runner |
| 当前 Desktop/API 有效候选 | **348** | 68 Node ST + 271 Desktop mocked + 8 Desktop real + 1 Desktop stack；Web 排除 |
| 首轮客户端新增唯一 ST | **728** | 可见设置 375 + API-only 197 + 主链 156 |
| 激活但未进 CI 的 API journey | **56** | 单独计入，不重复算入 728 |
| 后端复核前 Desktop/API 规划量 | **1,947** | 348 + 1,543 + 56；阶段值 |
| 后端全量走读后的当前规划量 | **2,237** | 348 + 1,543 + 56 + 290；待实现/待执行 |

因此，之前的 251/279 只能代表首轮跨项目缺口，不能代表客户端完整补测量。本轮建议至少新增 1,543 个独立 Desktop/Electron/API/Agent/Runner ST；其中 375 个覆盖当前可见设置页，197 个覆盖客户端已有 API 但未挂载的配置面，156 个覆盖登录、项目/会话/消息、运行、artifact 和真实 Runner 主链。

### 8.1 当前设置页面缺口

| 页面 | 当前 UI ST | 建议新增 | 主要缺口 |
|---|---:|---:|---|
| 通用 | 1 | 10 | 语言双向切换、非法 locale、引导重放、reload、键盘 |
| 模型 | 5 | 46 | provider/model 多协议、发现、token、测试分类、默认模型、删除/重试 |
| 技能 | 8 | 55 | 三类来源、同名、批量部分失败、创建/详情/刷新/reload |
| MCP | 8 | 65 | STDIO/HTTP/SSE、OAuth/secret、timeout、启停、测试/删除 |
| 专家 | 4 | 38 | runtime、能力选择、内置保护、长度限制、失败恢复 |
| 网络 | 0 | 28 | none/allowlist/open、域名边界、权限 epoch、回滚 |
| 远程/Runner | 14 | 68 | SSH/直连、known-host、凭据、连接、资源/NPU/allowlist |
| 科学记忆 | 0 | 20 | local/Neo4j、健康状态、凭据、关闭/恢复 |
| 超时 | 3 | 25 | 每个字段的边界、unlimited、并发、reload |

### 8.2 结论边界

Web 客户端不进入本轮新增量；Web 历史基线仍保留在旧章节以便审计追溯。当前本机没有执行完整 real E2E、付费模型、Neo4j、NPU、Electron 外壳和压力测试，因此这些结果不能标为 PASS。1,543 是基于代码和现有测试证据生成的完整补测规划，不是已执行通过数；其中首轮 728 条和二次走读 815 条均需按代码入口执行验证。

### 8.3 最先落地的 10 条链路

1. Project→Session→Message→SSE→最终标题/reload。
2. 模型新增→连接测试→保存→设为默认→新会话读取。
3. Allow once/Allow same type/Deny→真实 Runner→Sandbox→artifact。
4. 沙箱 none/allowlist/open→域名、私网、权限 epoch 和 kernel 清理。
5. MCP secret 保留/清空/替换及 OAuth 过期/重试。
6. Electron safeStorage/token 失效/损坏恢复。
7. 技能批量启停部分失败及刷新失败旧列表。
8. Remote Runner known-host、连接重试、断开和 Project allowlist。
9. Artifact/CAS/provenance/download/cancel/delete 真实 round trip。
10. API-only 的 Runtime/Proxy/Quota/Environment/Idea Tree/Web Search 配置持久化。



## 9. 本次“全部链路”复核后的明确结论

728 条不能代表当前客户端代码的全部补测量。逐项展开 728 后，再按实际文件清单复核了所有 Desktop 视图、客户端 API 封装、Electron preload/main IPC、API 路由、Agent/Runner/Sandbox 入口和已有 Desktop/Electron 测试，确认另外 **815 条**独立路径没有进入 728。当前代码的完整新增 ST 清单为 **1,543 条**，另有 **56 个已存在但未进 CI 的 API journey**需要激活。

完整逐条清单位于 [05-prioritized-st-gaps.md](D:/work/agent/ci_bench/st-analysis/sciencediscovery/reports/st-gap-audit/05-prioritized-st-gaps.md) 第 9、10 节；每条均有唯一 ID 和代码锚点。当前 Electron 外壳目录是 `application/`，旧报告中的 `win_desktop/` 已统一更正。


---

## 10. 后端全量走读后的最终修正

用户质疑 1,947 是否已经代表全量前后端走读后的最终数量，这个质疑成立。1,947 只是后端复核前的阶段性规划量，不能作为最终结论。

本轮实际继续走读了 services/api/src 473 个 TypeScript 文件、services/runner/src、services/launcher/src，并核对 HTTP 路由、Reviewer、Evolve、Research Package、MCP、Agent Run、Configuration、Store/Artifact/CAS 和 Runs/Runner health 等代码与测试。后端确认还有 **290 条**去重后的独立 ST 缺口：P0 **228** 条，P1 **62** 条。完整清单见 05 第 11 节。

| 口径 | 数量 | 说明 |
|---|---:|---|
| 当前已有有效候选 | 348 | Desktop/API/Agent/Runner 候选；不是本次执行通过数 |
| 客户端/Electron/Agent/Runner 新增规划 | 1,543 | 第 9、10 节，已去重 |
| 已存在但未接入 CI 的 API journey | 56 | 激活项，不重复算入新增 |
| 后端全量走读新增 | 290 | 第 11 节，P0/P1 |
| **当前完整规划身份** | **2,237** | 348 + 1,543 + 56 + 290 |

因此，当前代码证据支持的结论是：**2,237 是现阶段全量代码走读后得到的规划总量，仍不是已执行通过的 ST 数量。** 不能再声称 1,947 已覆盖全部前后端链路。Web 端仍按要求不计入本轮规划口径。

### 10.1 后端最严重的新增缺口

1. Reviewer 审查的真实 HTTP→Artifact→evidence→feedback→checkpoint 链路。
2. 权限 allow 后经 API 真实进入 Runner/Sandbox 并留下最终 Artifact。
3. 跨 project/session/run/artifact 的授权和 IDOR 负向矩阵。
4. Evolve sidecar 断连、stop/retry、SSE replay 和重启恢复。
5. Research Package import/export 的 CAS、snapshot、trajectory 和 continuation 幂等。
6. MCP OAuth/secret/source/invocation/artifact job 的完整生命周期。
7. Agent/model gateway 的 token、tool-call streaming、usage、deadline 和 cancellation。
8. 配置 request revision、credential、outbox、runtime reload 与事务回滚。
9. Store/CAS/artifact 并发、崩溃窗口、hash/size 和删除级联。
10. Runner health、scheduler recovery、workspace event replay 和 remote disconnect。

### 10.2 2,000 目标的修正判断

2,000 已经低于当前代码走读得出的 2,237 个规划身份，但 2,237 仍是“需要建设/激活的场景身份”，不是现有有效 ST 已经通过。现有有效候选仍只有 348 个，另有 56 个已有 journey 尚未接入 CI；后续必须按 P0→P1 落地并执行验证，不能把规划项直接计为有效 ST。



