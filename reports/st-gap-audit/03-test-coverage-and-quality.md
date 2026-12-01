# 03 · 现有 ST 覆盖率与质量分析

> 提交：`ce1635631d44d127f1ae677180777a633624ca01`
> 分母：02 登记的 **167 个业务场景**（扣除 2 个产品未实现 → 有效分母 **165**）。
> 状态定义：`COVERED / PARTIAL / MISSING / WEAK / NOT_IN_CI / NOT_EXECUTED / BLOCKED / UNKNOWN`。
> **COVERED = 存在有效测试且断言足以证明目标行为，不等于本次审计重新运行并通过**（本机未执行任何测试，见 01 §0.1）。

---

## 1. 测试身份总账【实测】

| 层 | 身份数 | 证据 | 本机可执行性 |
|---|---:|---|---|
| L1 静态命令 | **4** | `shared.mjs list --slice l1` | 可（未跑） |
| UT（Node） | **8,251 / 8,308 收集** | `ut/tagged/node-catalog.json`（4.1 MB） | 部分可（未跑） |
| UT（Python） | **UNKNOWN（BLOCKED）** | `PYTHON_COLLECTION_FAILED`；静态函数 1,056 | 不可 |
| ST | **68 / 68 catalog** | `st/tagged/plan.json` | 部分可（未跑） |
| Web mocked / real | **196** / **70** | `playwright --list --project={mocked,real}` | 需栈 |
| Desktop mocked / real | **271** / **8**（`@ui-st` 14 ⊂ 271） | `apps/desktop/{e2e,e2e-real}` `--list` | 需 Vite/栈 |
| 非浏览器旅程 | **56 驱动 / 253 步骤 / 1,510 assert** | `test/api/*.mjs` | 需自起栈 |

### 1.1 "当前有效 ST 用例"（去重）

```
68 (category:st) + 196 (Web mocked) + 70 (Web real)
+ 271 (Desktop mocked) + 8 (Desktop real) + 1 (Desktop stack) = 614
```

> `@ui-st` 14 与 `@mocked` 15 都是 271 的子集，不重复计入。**614 才是本报告的 ST 口径**；项目 catalog 当前只有 68，因为 `category:st` 在本仓库是遗留 smoke 层（§5.1）。

### 1.2 候选但未接入任何计划

| 资产 | 数量 | 状态 |
|---|---:|---|
| `test/api/*.mjs` 无 CI 引用 | **55 / 56** | NOT_IN_CI |
| `test/api/embedded-swarm-*.py` | 2 | NOT_IN_CI |
| `apps/desktop/e2e-stack/custom-mcp.spec.ts` | 1 | NOT_IN_CI |
| `apps/desktop/tests/**` 缺 `category` 标签 | 16 文件 / **128 身份** | 收集器静默丢弃 |
| `application/test/**` | 34 文件 / **425 身份** | 仅 daily/release |

---

## 2. 覆盖率统计（按业务场景）

| 状态 | 数量 | 占有效分母(165) |
|---|---:|---:|
| COVERED | **93** | 56.4% |
| PARTIAL | **33** | 20.0% |
| WEAK | **7** | 4.2% |
| MISSING | **11** | 6.7% |
| NOT_IN_CI | **14** | 8.5% |
| NOT_EXECUTED | **0** | 0% |
| BLOCKED | **6** | 3.6% |
| UNKNOWN | **1** | 0.6% |
| N/A（产品未实现） | 2 | — |
| 合计 | 167 | — |

- 有验证（COVERED+PARTIAL+WEAK）= 133/165 = **80.6%**
- 无有效验证（MISSING+NOT_IN_CI+BLOCKED+UNKNOWN）= 32/165 = **19.4%**

> `NOT_EXECUTED = 0` 的口径说明：614 个身份全部是"本次审计未运行"（环境限制 → 记 BLOCKED），而不是"存在但任何流程都从未执行"。若混同，则 614 个全部命中，指标失去分辨力。本报告只把"存在测试但任何 CI 都不选它"记为 NOT_IN_CI。

### 2.1 按模块分布

| 模块 | 场景 | COVERED | PARTIAL | WEAK | MISSING | NOT_IN_CI | BLOCKED | UNKNOWN |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Web（J-W） | 28 | 21 | 3 | 0 | 4 | 0 | 0 | 0 |
| Desktop（J-D，含 2 N/A） | 18 | 9 | 3 | 3 | 0 | 0 | 1 | 0 |
| API（C-API） | 24 | 13 | 9 | 2 | 0 | 0 | 0 | 0 |
| Agent/Tool（A） | 17 | 9 | 2 | 1 | 3 | 2 | 0 | 0 |
| Runner/Sandbox（S） | 22 | 13 | 6 | 0 | 0 | 3 | 0 | 0 |
| Workflow（W） | 16 | 11 | 3 | 0 | 0 | 2 | 0 | 0 |
| 数据/Artifact（D） | 12 | 5 | 4 | 1 | 1 | 0 | 0 | 1 |
| 非浏览器旅程（N） | 12 | 4 | 1 | 0 | 0 | 7 | 0 | 0 |
| Python（P） | 5 | 0 | 0 | 0 | 0 | 0 | 5 | 0 |
| 可靠性/分发（R） | 13 | 8 | 2 | 0 | 3 | 0 | 0 | 0 |
| **合计** | **167** | **93** | **33** | **7** | **11** | **14** | **6** | **1** |

### 2.2 三个反直觉数字

1. **56.4% 场景有有效验证**——远高于"69 个 ST"给人的印象，因为真正的系统验证藏在 `category:ut`（Runner 442、API 2,687）与 `category:e2e`（545 浏览器）。
2. **8.5% 场景"有验证但不进任何门禁"**——14 个场景的全部验证都在 CI 外。
3. **6.7% 完全没有验证**，且集中在**安全与数据正确性**（跨会话隔离、allow→执行、上下文→wire、幂等、配额、性能）。

---

## 3. 场景 → 测试 逐项映射

### 3.1 Web 旅程

| ID | 实现 | 测试证据 | 状态 |
|---|---|---|---|
| J-W01 首启 | `App.tsx:5490-5526` | `journey-first-run.spec.ts` | COVERED |
| J-W02 项目 CRUD | `App.tsx:5426-5526` | 创建/描述有 spec；**删除仅 API**（`journey-session-titles.spec.ts:43`） | PARTIAL |
| J-W04 消息→流式 | `api/runs.ts:279` | `agent-run-componentization.spec.ts:226` | COVERED |
| J-W05 权限三态 | `Permissions.tsx` | `journey-permission-decisions.spec.ts:38`（loop 3 决策） | COVERED |
| J-W09 版本/provenance | `api/artifacts.ts` | `artifact-revision-mocked.spec.ts:27` | COVERED |
| J-W23 设置 19 组 | `App.tsx:6179-6343` | 多个 settings/proxy/model spec | COVERED |
| **J-W24 `/usage`** | `UsagePage.tsx:960` | **无 spec 导航到 `/usage`** | **MISSING** |
| **J-W25 `/login`** | `LoginPage.tsx:65` | 仅 1 处注释 + 1 处 SSH 字符串 | **MISSING** |
| **J-W26 全局搜索** | `WorkbenchNavigation.tsx:256` | 仅按钮存在性（`journey-sidebar-drawer.spec.ts:89`） | **MISSING** |
| **J-W27 权限撤销** | `Permissions.tsx:73` | 无 | **MISSING** |
| J-W28 服务不可达 | `App.tsx` 21 处吞异常 | `journey-local-token-onboarding.spec.ts`（部分） | PARTIAL |

### 3.2 API

| 能力 | 证据 | 状态 |
|---|---|---|
| 会话生命周期 | `server.test.ts`（135 身份，真实 HTTP） | COVERED |
| run 读取/SSE/取消 | `server.test.ts`、`test/run-cancel.test.ts`（20）、`session-run-api-queue-stop.spec.ts` | COVERED |
| artifact 读取/版本 | `server.test.ts` + `artifact-revision-mocked.spec.ts` | COVERED |
| **权限请求/授予** | `server.test.ts:6395` **只证明 allow-matching 记账** | **WEAK** |
| 模型/provider/settings | `configuration/http.integration.test.ts`（8 ST）+ 大量 UT | COVERED |
| Skill（含 git 导入） | `server.test.ts:10665-10674` **仅状态码** | PARTIAL |
| Memory graph | 77 身份 `status:external` | PARTIAL |
| Evolve | `evolution/routes.test.ts:157-185` **测试自制路由器** | PARTIAL |
| **鉴权/未知路由** | 332 路由中**仅约 8 条**有 401 证明 | **WEAK** |
| 消息提交 SSE | 帧有测试，**POST 重放/续传无** | PARTIAL |

### 3.3 Agent / Tool / 权限

| 场景 | 证据 | 状态 |
|---|---|---|
| 单轮/首步工具/多轮历史 | `test/api/agent_loop_smoke.ts`（真实 SSE stub + 真实 workspace 工具） | COVERED |
| **allow 后是否真的执行到 Runner** | 所有 API fixture Runner 只答 `/health`（`configuration/http.integration.test.ts:57-60`、`p1-runtime:95-97`、`agent-runtime:79-81`） | **MISSING** |
| 子代理派发/并发/截断 | `server.test.ts` 17 身份 `status:unreviewed` 被排除 | **NOT_IN_CI** |
| **上下文装配→provider wire** | `packages/context` 13 文件全注入式单测 | **MISSING** |
| Swarm 专有 | `test/contract/jw-only/live.mjs`（脚本，非计划身份） | **NOT_IN_CI** |
| **Token/预算限额** | 无端到端 | **MISSING** |
| 权限判定 | `packages/governance` 单测；无跨进程 | **WEAK** |

### 3.4 Runner / Sandbox（本项目最强）

`services/runner/src` 33 文件 / **442 身份**，26 文件 `sandbox:bubblewrap`，跑真实进程。

| 场景 | 证据 | 状态 |
|---|---|---|
| 任务提交/路由 | `server.test.ts`（127 KB） | COVERED |
| 环境创建/基线 | `environment-store.test.ts`（65 KB） | COVERED |
| fs 隔离/`/workspace` | `sandbox-launch.test.ts`、`workspace-links.test.ts` | COVERED |
| 网络隔离/egress | `sandbox-network*`、`egress-gateway`（28 KB）、`egress-proxy` | COVERED |
| 网络同意 | `test/api/sandbox-network-consent-journey.mjs` | **NOT_IN_CI** |
| env 过滤 | `sandbox-launch.test.ts` | COVERED |
| 超时/强杀/取消 | `execution-manager.test.ts`（48 KB） | COVERED |
| 失败清理/重启恢复 | `execution-recovery.test.ts`（26 KB） | COVERED |
| 嵌套 namespace | `sandbox-launch.test.ts`、`specialist-launch.test.ts` | COVERED |
| seccomp/探测 | `seccomp.test.ts`、`sandbox-capability`（13） | COVERED |
| 资源限制 | `resources.test.ts`（2.2 KB） | PARTIAL |
| 孤儿回收 / 并发上限 / 执行审计 | 无专门断言 / 部分 / 部分 | PARTIAL |
| **Docker 后端** | `remote-runner-docker.test.ts` → `status:external` | **NOT_IN_CI** |
| **macOS Seatbelt** | `macos-seatbelt.test.ts`（5，`os:macos`） | **NOT_IN_CI** |

### 3.5 Workflow / 数据 / 可靠性

| 场景 | 证据 | 状态 |
|---|---|---|
| 配置等待 5 类 | `configuration/p1-runtime.integration.test.ts`（12 ST，loop 生成） | COVERED |
| 审批恢复 / SIGKILL 恢复 | `agent-runtime.integration.test.ts`（CFG-T31） | COVERED |
| Evolve | journey + 未进 CI 的 `evolve-thinking-journey.mjs` | PARTIAL |
| 研究团队 | `science-research-team-real.spec.ts`（`@real`，L4） | PARTIAL |
| **基准（L4/L5）** | `biomnibench-da-swarm.spec.ts`（45 循环）、`deepresearchbench-*.spec.ts` | **NOT_IN_CI**（L2 不可达） |
| CAS | `packages/cas` 9 真实 fs 文件 / 63 身份 | COVERED |
| **Provenance** | 37 身份全单测（2/5 触真实 fs） | **WEAK** |
| **工作区配额** | 仅 manual-validation 设值，**无断言** | **MISSING** |
| **幂等/重复提交** | 两条 run 路由不读 `Idempotency-Key` | **MISSING** |
| **性能/soak** | 无 k6 / 无负载 / 无长稳 | **MISSING** |

---

## 4. 测试有效性分析（逐条核对任务清单）

### 4.1 只断言 HTTP 状态码
- `services/api/src/server.test.ts:10665-10674`（Git skill 校验）：4 个状态码断言，未验证"拒绝后技能库未变化"。
- `services/api/src/proxy-connectivity.test.ts`：2 个 ST 以错误码为主。
- 332 条路由仅约 8 条有 401 证明。

### 4.2 只断言元素存在
- 浏览器语料 `toBeVisible` **364** 次，裸 `toBeVisible()` **130** 处（Desktop）。
- journey 536 个 step 中 **24 个（4.5%）完全没有 `expect()`**、**65 个（12.1%）只断言可见性/几何/文案**。
- 典型：`journey-sidebar-drawer.spec.ts:89` 只验证搜索按钮存在 → J-W26 判 MISSING。

### 4.3 只验证 Mock / 过度 Mock
- 两个 mocked 旅程**伪造产品 API**，后端关掉也能过：`journey-npu-cards.spec.ts:96-108`、`journey-evolve-initialization.spec.ts:45-47`。
- API 侧所有 fixture Runner 只答 `/health` → "工具执行"在 API 层全是 mock。
- Desktop：`apps/desktop/e2e/fixtures.ts`（1,537 行）伪造整个控制面；**无任何测试启动 Electron**。

### 4.4 空断言 / 永不失败
- `configuration/http.integration.test.ts:180,271`：`expect(...).every(...)` 作用于空数组恒真。
- `packages/scheduler/src/plugin.test.ts:9-14`：`runSubagent` 从未被调用 → 调度接线未验证且测试无法失败。
- `packages/artifact-json/src/manifest.test.ts`：断言自己写的 manifest 字面量。
- `packages/model/src/sampling-fallback.test.ts`、`packages/schema/src/evolve-budget.test.ts`：`import { test } from "node:test"` **无标签** → 永不进入计划。

### 4.5 跳过 / 条件绕过

| 形式 | 实例 | 现状 |
|---|---|---|
| `status:external` | Neo4j 77、remote-runner-docker 1、adapter live 8 | 有意排除，但已无任何 CI 执行 |
| `status:unreviewed` | `server.test.ts` 18（子代理委派） | 排除 |
| `os:macos` | `macos-seatbelt.test.ts` 5、`environment.test.ts` 1 | 排除 |
| `npu:required` | `npu-smoke-test.py` 1 | 排除 |
| `model:real` | web 70 / desktop 8 / adapter 2 / st-real 1 | L3+ |
| `testInfo.skip` | desktop real `support.ts:80-84` 凭据缺失即 skip | 记 BLOCKED（合规） |
| `test.skip/fixme/only` | 浏览器与 Desktop 语料 **0 命中** | 良好 |

### 4.6 不稳定等待（18 处固定 sleep）
- `test/issue-44-session-stop.spec.ts:227`：`waitForTimeout(6000)` 用来**证明**任务卡住。
- `test/agent-run-componentization.spec.ts:635`：`waitForTimeout(3000).catch(() => undefined)`。
- `services/api/src/server.test.ts` 约 25 处 25–60 ms sleep（`:3754,8209`）。

### 4.7 共享状态 / 清理
- 多数 spec 用 `Date.now()` 后缀 + `finally` 清理（合规）。
- 例外：`services/api` 的 `.tmp/` 夹具仅 `context.after` 清理（进程被杀会残留）。
- **Desktop 重试掩蔽**：`retries: process.env.CI ? 1 : 0`（`apps/desktop/e2e/playwright.config.ts:45`）+ 结果取 `results.at(-1)`（`.ci/desktop-result.mjs:31-32`）→ 重试后通过记 PASS，永不因 `attempts===2` 失败。

### 4.8 缺少异常路径
run 提交输入校验、重复提交语义、跨会话隔离、artifact 下载响应头、压缩后 provider 合法性。

### 4.9 未验证最终业务结果
- `test/api/*.mjs` 是**唯一**严格验证最终状态的语料（executions 审计、artifact 存在、副作用一次），却不在任何计划内。
- 反例：`journey-npu-cards` / `journey-evolve-initialization` 用伪造 API 证明"卡片渲染"。

### 4.10 顺序 / 分片
- 分片器对每个身份分类，未分类即抛错（`execution.mjs:176-183`），矩阵上限 5（`mocked-matrix.mjs:50`），报告器再断言集合相等（`playwright-reporter.mjs:44-46`）——**分片不漏**。
- 但 `desktop-mocked` 的 `CI_DESKTOP_SPECS` 只匹配 `apps/desktop/e2e/[\w-]+\.spec\.ts`（`tier-policy.mjs:51-52`）→ **`apps/desktop/src/**` 变更触发 0 个 Desktop E2E**。

---

## 5. 三个结构性判断

### 5.1 `category:st` 不是"系统测试"，而是遗留 smoke 层
- `MIGRATION.md:42-44`：`ci:st` 曾经就是 `bash test/api/run_m1_smoke.sh`。
- 现状 69 个 ST：51 在 `services/api`，7 在 data-source，1 在 runner，其余为夹具/命令。
- **442 个真实进程/真实沙箱的 Runner 身份标为 `category:ut`**；**545 个浏览器身份标为 `category:e2e`**。
→ 讨论"ST 覆盖率"必须按**系统边界是否真实**，而不是按 `category:st` 标签。本报告 614 口径即为此。

### 5.2 最严重的覆盖错觉：API 层"工具执行"是假的
`services/api` 的 2,687 个 UT + 51 个 ST 中，凡涉及"工具被批准后真的执行"的，Runner 都只答 `/health`。真实沙箱只出现在两个 specialist ST（`codex.st.test.ts:43-47`、`process-adapters.st.test.ts:35`），且不经过 `/api/*`。
→ **"批准 → 沙箱执行 → 结果回会话"在 API 层从未被端到端验证**（P0 之首）。

### 5.3 最强的验证在 CI 之外
55 个 `test/api/*.mjs`（253 步骤 / 1,510 断言）启动真实 API/Runner CLI、验证最终状态与副作用次数——正是 §5.2 缺失的那一层，却没有任何 CI 入口。

---

## 6. 口径边界声明
1. COVERED 基于"断言内容 + 真实依赖程度"的静态判定，**未重新执行**。
2. Python 5 个服务未收集 → 5 个场景记 BLOCKED，不据此认为覆盖或未覆盖。
3. 167 个场景是按代码反推的清单，遗漏项在 05 中按 `UNKNOWN` 处理，不做乐观假设。
4. 循环生成的用例按 **收集到的身份数**计（196/70/271 为 Playwright 实际收集值），不按源码 `test(` 字面量（160）计。



## 9. Desktop 深度扩展后的覆盖判断

### 9.1 现有设置测试的真实范围

当前 46 个设置相关 UI ST 的分布为：`settings-interactions.spec.ts` 30 个（专家 4、MCP 8、超时 3、设置壳层 3、技能 8、模型 4），`settings.spec.ts` 2 个（默认模型 reload、语言持久化），`remote-hosts.spec.ts` 14 个（远程登记/连接/凭据/删除/allowlist/NPU）。这 46 个主要证明 Desktop 渲染层与 mock fixture 的交互；其中只有少数场景验证 mock state 的写后读取，不能证明真实 API store、Runner、Agent、Sandbox 或 Electron IPC。

`apps/desktop/tests/settings-pages.test.tsx` 的 46 个身份和 `api-settings.test.ts` 的 15 个身份是有价值的组件/请求契约证据，但不计入系统 ST 分母。它们不能替代“点击 → 真实 API → 持久化 → reload → 最终业务结果”。

### 9.2 新增缺口的状态分类

| 缺口类别 | 数量 | 状态解释 |
|---|---:|---|
| 当前 UI 已有但只覆盖部分状态 | 46 个设置 UI ST 对应的 31 个场景族 | PARTIAL/WEAK；需补错误、边界、恢复或真实后端 |
| API 已有、UI 未挂载 | 20 个设置 API 函数、197 个规划 ST | MISSING（客户端入口缺失）或 UNKNOWN（外部依赖未验证） |
| Electron 外壳 | IPC、safeStorage、下载、窗口/托盘 | MISSING/BLOCKED；当前无真实外壳 E2E 证据 |
| Agent/Runner/Sandbox | 真实执行、权限、网络、超时、资源清理 | PARTIAL；存在局部 UT/集成但没有闭合 Desktop 主链 |
| Web 应用 | 本轮不展开 | EXCLUDED；保留历史基线，不计入 728 |

### 9.3 质量风险

1. Desktop mock fixture 可以让页面与假 API 的契约通过，但无法发现 API store 未写入、服务重启丢失、Runner 未执行或 artifact 不存在。
2. 共享的 `LoadGate`、`SettingsModal`、`ListSelect`、`Select` 和 `Switch` 的失败/键盘/焦点行为被多个页面复用，现有测试没有形成一组跨页面系统回归。
3. 20 个 API-only 配置面没有当前 Desktop 导航入口；其 API wrapper tests 只覆盖请求方法、路径和 body 形状。
4. `settings.spec.ts` 只对语言和默认模型做 reload 级验证；网络、技能、MCP、专家、记忆、远程 Runner、超时没有同等粒度的 reload/跨窗口验证。
5. 真实 Runner、Electron shell、外部 Neo4j、真实 MCP OAuth、真实模型协议等依赖没有在本机执行，必须标为 BLOCKED/NOT_EXECUTED，不能写成 PASS。



---

## 10. 后端全量走读后的覆盖判断

后端现有测试数量多，但系统边界仍有明显断点：

| 后端域 | 现有测试证据 | 走读后的判断 |
|---|---|---|
| Reviewer | 13 个域测试、run-cancel/configuration 集成 | 规则和协调器局部覆盖；Reviewer HTTP route、真实 Agent executor、source Artifact→feedback 最终状态仍 PARTIAL |
| HTTP API | server.test.ts、http/*.test.ts、若干 domain integration | 路由存在性和部分状态覆盖；跨资源授权、错误矩阵、幂等、最终持久化仍 WEAK/PARTIAL |
| Evolve | 23 个域测试、routes test 使用自制路由器 | 编排函数覆盖较好；真实 HTTP→store→sidecar/runner、重启、SSE replay 仍 PARTIAL |
| Research Package | 多个 HTTP/trajectory/integrity 测试 | 导入导出局部闭合；跨 project/session 权限、CAS 共享、continuation 幂等仍 PARTIAL |
| MCP | broker/node/oauth/fetch 等测试 | 传输和 OAuth 局部覆盖；source route、artifact job、secret 生命周期和真实 invocation 仍 PARTIAL |
| Agent/Runner | agent-run 与 runner 大量测试 | 真实“批准→Runner→Sandbox→Artifact”经过 API 的链路仍 MISSING/P0 |
| 配置 | 51 个测试文件，以 adapter/integration 为主 | request revision、事务回滚、credential/outbox/runtime reload 的系统闭环仍 PARTIAL |
| Store/Artifact | store/artifact/provenance 测试 | 组件正确性较强；崩溃窗口、并发 CAS、跨进程恢复和 HTTP 最终读回仍 PARTIAL |

因此，前文 167 个业务场景的 56.4% 不能被解释为全后端覆盖率；本次后端新增 290 条是根据代码入口和状态边界补出的 MISSING/PARTIAL/WEAK 场景，且尚未执行。

