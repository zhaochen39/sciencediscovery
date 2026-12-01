# 06 · ST 补全技术方案（下一阶段可执行路线）

> 提交：`ce1635631d44d127f1ae677180777a633624ca01`
> 立场：**不为用工具而用工具**。每项说明"为什么用/为什么不用"，优先复用仓库已有机制（tagged 计划、钉版 Playwright、journey 夹具、四套对账器）。

---

## 1. 现有能力复用

### 1.1 直接复用（无需改造）

| 资产 | 位置 | 复用于 |
|---|---|---|
| 标签计划机制（冻结/选择/对账） | `test/support/tagged/{profiles,schema,tags,plan,shared}.mjs` | 所有新增 Node/Driver/Playwright 身份 |
| `tagged-summary.mjs`（`planned==executed==passed` 失败语义） | `.ci/tagged-summary.mjs` | 新层完成判定，**不要另写** |
| `journey` 夹具 + 自动报告 | `test/helpers/{e2e,journeys,journey-report}.ts` | 所有新浏览器旅程（step/截图/脱敏/report.md 已实现） |
| `scriptedModel()` 本地 stub | `test/helpers/journeys.ts` | 需要可编排模型行为的旅程 |
| 网络守卫 | `test/helpers/e2e.ts` + `test/e2e-network-guard.spec.ts` | 浏览器用例 egress 安全 |
| 隔离栈启动 | `.ci/run-e2e.sh` | Web E2E 新用例 |
| Desktop runner | `.ci/run-desktop-e2e.mjs`、`run-desktop-real-isolated.mjs` | Desktop 与 Electron 外壳用例 |
| 真实 Runner 编程启动范例 | `.ci/run-desktop-real-isolated.mjs:26-47` | GAP-P0-01（API↔Runner 真实链路） |
| 分层路由与门禁 | `.ci/tier-policy.mjs`（route/gate） | 新用例进入 L2/L3 的唯一入口 |
| e2e-testing / ci / frontend-quality Skill | `.agents/skills/*/SKILL.md` | 写法契约、接线规范、UI 验收 |

### 1.2 需要增强

| 资产 | 现状 | 增强 | 理由 |
|---|---|---|---|
| `checks.mjs` | 4 个 L1 + 5 个 UT 命令 | 增加驱动身份族（见 §1.3） | 否则只能在 YAML 手写 `node xxx.mjs` |
| `test/support/tagged/tests/*` | 被包成一个命令身份 | 拆成 7 个身份或输出子结果 | 失败无法定位 |
| `desktop-result.mjs` | 取 `results.at(-1)` | 记录 `attempts`，`>1` 单列 flaky | 消除 flake 掩蔽 |
| `source-test-map.mjs`/`changed-path-check.mjs` | 只覆盖 workspace 源 | 增加 `apps/desktop/src/**`→spec 映射 | 修 GAP-P0-09 |
| `.ci/run-e2e.sh` | Web 栈 + 旅程 | 增加驱动批次（复用同一栈） | 让 56 驱动复用隔离栈 |
| `real-report.mjs` | 读被投影删除的字段 | 修字段或加白名单 | CI 缺陷 |

### 1.3 需要新建（必须极薄）

| 新建物 | 形态 | 理由 | 规模 |
|---|---|---|---|
| `test/support/tagged/driver.mjs` | 读 `test/api/*.mjs` 的 E2E-META + `Run:` 行 → 1 身份/驱动 → 子进程执行 → 解析 `report.md` 的 `Result:` → 输出同 schema | 现有机制只认 `node:test` 与 Playwright | ~250 行 |
| `application/e2e-shell/` | Playwright `_electron` 配置 + 6 spec | 现有两套浏览器配置都不启动 Electron | 7 文件 |
| `.agents/skills/st-journey/SKILL.md` | 把浏览器契约扩展到 API/CLI/Shell/故障注入四类，规定身份命名与分层标签 | e2e-testing 未强制"每类旅程必须进计划" | ~200 行文档 |
| CI 接线 | `windows-desktop` 中加一步 | 边际成本最低 | 3 行 YAML |

**不新建**：任何新测试框架、断言库、报告格式、第二套选择器。

---

## 2. 是否需要统一全栈 ST Skill

**需要，但只作为契约文档，不是新框架。**

作用：把现状的 4 套机制（Node tagged / Web Playwright / Desktop Playwright / 无框架 .mjs）在"标识 + 分层标签 + 结果格式"三件事上统一，这正是 55 个驱动"写了没人跑"的根因。

建议 8 条硬约束：
1. 唯一身份 `module.capability.dimension`（如 `api.permission.allow-once-executes`）。
2. 必须声明 `category:st`、`os/arch`、`model:none|mock|real`、`sandbox:*`、`isolation:*`、`tier:l2..l5`。
3. 必须验证**最终业务结果**，不得只断言状态码/元素存在/请求已发出。
4. 必须能在无凭据环境运行，或显式 `status:external` 并说明 opt-in。
5. 必须写 `CI_RESULTS_DIR/<layer>/tagged/`，或（脚本层）写 `report.md` 且被 `driver.mjs` 解析。
6. 失败必须使所在层失败（禁 `|| true`、禁吞异常、禁只打印）。
7. 清理在 `finally`，只清自己创建的数据。
8. 新增前先查 `test/source-test-map.json` 与 05 的缺口 ID，避免重复。

---

## 3. 工具选型（用 / 不用，附理由）

| 工具 | 结论 | 理由（基于本仓库实际） |
|---|---|---|
| **Playwright（已钉版）** | ✅ 继续 | `test/e2e.package.json` 钉版 + `.e2e` fail-closed + journey 夹具成熟 |
| **`node:test` + tagged harness** | ✅ 继续 | 8,251 身份已在跑；API/集成用例直接放这里 |
| **pytest（5 项目）** | ✅ 继续 | 但必须先解决 5 个 venv 的收集（本次 BLOCKED 根因） |
| **Electron `_electron`** | ✅ 新增 | 唯一能验证 `application/` 的手段；复用已装 Electron workspace |
| **axe-core** | ⚠️ 新增依赖 | 目前 0 个 a11y 断言；仅 Web/Desktop 各 1 个扫描用例，成本低 |
| **Schemathesis** | ❌ **不适用** | 仓库**没有** OpenAPI/Swagger/GraphQL（全仓 0 命中）；API 是 `http/index.ts` 里 271 个 `if` 分支，无机器可读契约 |
| **Pact** | ❌ **不适用** | 单进程本地产品，无独立部署服务契约管理需求 |
| **Testcontainers** | ❌ **不需要** | 隔离已由 bubblewrap + 端口块 + 独立数据目录解决；容器与现有 userns/AppArmor 假定冲突 |
| **k6** | 🟡 可选（P3） | 只有性能/负载是真实空白；建议先用 `autocannon`/`perf_hooks` 建基线，确需外部压测再引 |
| **gRPC/WebSocket 工具** | ❌ 不适用 | 全仓无 gRPC、无 WebSocket（5 个 SSE、0 WS） |
| **新 MCP server / DSH 插件** | ❌ 不需要 | 补测所需一切在仓库内可编程调用，无外部系统需桥接 |

---

## 4. 避免重复框架

| 措施 | 做法 |
|---|---|
| 单一身份来源 | 所有新用例必须能被 `test/support/tagged` 计划看到；脚本经 `driver.mjs` 适配，**不许**在 YAML 写 `node xxx.mjs` |
| 单一完成判定 | 只允许 `tagged-summary.mjs` 判层通过；新层不得自写 `if grep -q PASS` |
| 单一报告格式 | 复用 `summary.json`（planned/executed/passed/failed/skipped/problems）；驱动层归一化到同 schema |
| 禁止第二份清单 | 不改 `.ci/test-catalog.mjs` 的 `layers`；新层经 `shared.mjs --slice` 派生 |
| 去重进 CI | `.ci/ci-contract.mjs` 增加断言：新标签必须能被某 slice 选中；同 `(source,title)` 不得重复 |
| 历史重复清理 | 先合并 GAP-P2-15 的 10 个重复身份 |

---

## 5. 接入 L1–L5

### 5.1 分层映射

| 新增内容 | 层 | 标签 | 触发 |
|---|---|---|---|
| packages 跨包 ST（P0-05、P1-01…13） | **L2 / `st` 切片** | `category:st, model:mock, sandbox:none` | PR |
| API↔真实 Runner（P0-01） | **L2** | `category:st, sandbox:bubblewrap, model:mock, isolation:fresh` | PR |
| API 错误/授权矩阵（P0-02、P1-14/15） | **L2** | `category:st, model:none` | PR |
| 非浏览器驱动（P0-10） | **L2 起，高成本项 L3** | `category:st, sandbox:bubblewrap`（真实项 `tier:l3`） | 12 个高频→PR；其余→merge |
| Electron 外壳（P0-06/07/08） | **L2 新作业 `desktop-shell`** | 不走 tagged 计划（Windows-only） | 仅 `application/**` 变更 + daily 全量 |
| Web 新旅程（P1-16/17） | **L2 基线 + L3 全量** | `@mocked` | 加入 `web-ui-st.mjs` 的 `journeys` 表或新增基线 spec |
| Desktop 新用例（P1-18） | **L2 条件 + L3 全量** | `@mocked`/`@ui-st` | 修 `tier-policy.mjs` 增加 `apps/desktop/src/**` 基线 |
| 真实模型失败路径（E2E-10） | **L3/L4** | `@real` | merge/daily |
| 性能/soak（P3-01/02） | **L4** | 新 `category:e2e` + `tier:l4` | nightly |
| Python 系统级 | **L2（修 venv 后）** | pytest 现有标签 | PR |

### 5.2 必须同时修的接线（否则新用例仍"写了没人跑"）
1. `tier-policy.mjs:49-54`：`desktopSharedTestFiles` 增加 `apps/desktop/src/**` 基线（对称 `web-ui-st.mjs:25`）。
2. `profiles.mjs:90-106` 的 `nodeSources`：**不要**直接加 `application/test/**`（会把 Electron 依赖拖进 Linux UT），应单独作业。
3. `shared.mjs:193-199`：16 个无标签 Desktop 文件补 `category:`，并在 `.ci/ci-contract.mjs` 加断言。
4. `ci.yml` 的 `merge-gate.needs`：把 `coverage` 与新增的 `desktop-shell`/`drivers` 纳入。
5. `real-report.mjs` 字段名修正。

---

## 6. 结果可收集、可追溯

| 要求 | 实现 |
|---|---|
| 唯一稳定标识 | `driver.mjs` 用 `相对路径::标题`；Playwright 用 `spec:line:col › describe › title`；Node 用现有 id 规则 |
| 冻结计划 | 复用 `plan.json`（revision/sourceHash/tags/target/profile/digest） |
| 机器可判定完成 | `summary.json` + `tagged-summary.mjs` |
| 证据 | Web/Desktop：HTML + trace + journey report + 截图；驱动：`report.md` + 服务日志（由 `driver.mjs` 收进同目录） |
| 上传 | 复用 `upload-artifact`（`include-hidden-files:true`、`if:always()`、`if-no-files-found:warn`） |
| 失败归因 | 沿用四分类（产品缺陷/外部环境/测试缺陷/测试基础设施），每判定至少一个证据点 |
| 不伪造 | BLOCKED 与 FAIL 分开；skip 一律计未通过 |

---

## 7. 实施路线

### S1（P0，3–4 周）"让主链可证明"

| # | 任务 | 产出 |
|---|---|---|
| S1-1 | `driver.mjs` + 接入 12 个高价值驱动（`direct-execution`、`sandbox-network-consent`、`child-workspace`、`runner-location`、`project-update-atomicity`、`provider-model-cache-race`、`connection-update-atomicity`、`mcp-discovery-restart`、`specialist-runtime`、`source-health`、`web-sync-redaction`、`configuration-provider-credential`） | 12 个 `category:st` 身份进 L2 |
| S1-2 | P0-01 API↔真实 Runner（5） | 权限→执行→artifact 三方一致 |
| S1-3 | P0-02 跨会话隔离（7） | 授权负向矩阵 |
| S1-4 | P0-03/04/05（11） | packages 侧 ST |
| S1-5 | P0-06/07/08 Electron 外壳（18）+ 作业 | `desktop-shell` |
| S1-6 | P0-09 标签/路径修复 + 断言 | 128 身份进计划 |
| S1-7 | P0-11 删除级联（4） | 数据一致性 |

**出口标准**：PR 门禁上至少 1 个用例能因"权限允许但未执行"失败；`apps/desktop/src/**` 改动触发至少 1 个 Desktop 用例；Electron 冷启动被验证。

### S2（P1，4–6 周）
13 个 packages P1（28）+ API 校验/幂等（9）+ Web 4 旅程（15）+ 删除/归档 UI（8）+ Desktop（22）+ 其余 44 驱动接入；修 97 弱断言、合并 10 重复。

### S3（P2，6–8 周）
P2 缺口（41）+ API 错误矩阵（120，分批 20/批）+ 修 25 截图契约、18 固定 sleep；双后端维度需先补 `executor` 维度到 schema。

### S4（P3 + 打通，6–8 周）
权限×动作（24）、run 状态（20）、Python 打通（≥85）、沙箱三后端（18）、安装包 smoke（12）、性能/soak（15）。

### 工作量

| 阶段 | 新增 | 修复/激活 | 累计有效 ST | 人周 |
|---|---:|---:|---:|---:|
| S1 | 51 | 12 | 677 | 4 |
| S2 | 94 | 46 + 97 | 817 | 6 |
| S3 | 161 | 0 | 978 | 7 |
| S4 | 238 | ≥85 | 1,216 | 7 |
| **合计** | **544** | **250** | **≈1,220** | **24** |

---

## 8. 风险与回滚

| 风险 | 影响 | 缓解 |
|---|---|---|
| 新增 L2 用例推高 PR 时长 | 开发体验 | 新增 ST 设 30 min 预算；超时降级到 L3（`st` 已 30 min，`ci.yml:482`） |
| Electron 用例不稳定（Windows GUI） | flake | 只在 `application/**` 变更时跑；`retries:0` + 单实例；保留 trace |
| `driver.mjs` 引入新完成判定 | 与 `tagged-summary` 不一致 | 强制同 schema + `ci:selftest` 契约测试 |
| 真实 Runner 链路需 bubblewrap | 部分开发机无法跑 | 保留 `sandbox:bubblewrap` 预检（现有 fail-closed），本地记 BLOCKED |
| 补测中改动生产代码（如 `save-token` 上限） | 越界 | 测试侧先钉住当前行为并标注产品缺口；修复单独立项 |
| 目标值争议（2,000 vs 1,220） | 计划失焦 | 见 05 §7.4，需业务方拍板 |

---

## 9. 本方案明确**不做**

1. 不引 Schemathesis（无 OpenAPI）、Pact（无契约需求）、Testcontainers（已有 sandbox）。
2. 不新建测试框架/第二套选择器/在 YAML 手写用例清单。
3. 不为凑 2,000 参数化放大，不为覆盖率降低断言强度。
4. 不修改现有测试语义去"变绿"，只修弱断言与重复。
5. 本次审计不实施任何补测。
## 9. 客户端深度补测路线

### 9.1 首轮 728 个唯一 ST 的实施批次

| 批次 | 内容 | 数量 | 主要证据 |
|---|---|---:|---|
| C1 | 设置壳层、通用、模型、技能 | 163 | Desktop Playwright + API 隔离栈 |
| C2 | MCP、专家、网络、科学记忆、超时/配额 | 176 | Desktop Playwright + store reload |
| C3 | Remote/Runner/NPU、环境源、Proxy、Runtime override | 150 | API + Runner integration |
| C4 | Idea Tree、Desktop Web Search、Usage/Session/Export | 72 | API system + artifact round trip |
| C5 | 登录/启动、Project→Session→Message、取消/重试/权限 | 92 | Desktop/API workflow |
| C6 | Artifact/CAS/Provenance、Electron IPC/safeStorage/download | 75 | Electron/Windows + real storage |
| 首轮合计 |  | **728** |  |

### 9.2 每个场景的最小断言

1. UI 触发的实际请求方法、路径、body 和鉴权结果。
2. API 返回的业务错误码，而不是只看 HTTP 状态。
3. store 中的最终状态或 Runner/Agent 的最终状态。
4. 重新 GET、切换页面或 reload 后 UI 仍显示同一状态。
5. 失败时草稿是否保留、是否回滚、重试是否幂等。
6. 如果涉及执行，验证 workspace/artifact/provenance/日志的真实内容。

### 9.3 API-only 面的处理

20 个已封装但未挂载的设置 API 不应直接复制现有 Web 设置测试。先为每个 endpoint 建 API system test，确认 400/403/404/409、持久化和迁移；再决定是否补 Desktop 页面。若产品暂不提供 UI，报告状态保持 MISSING/NOT_IN_CI，不能把“有 API wrapper”写成 COVERED。

### 9.4 不增加生产代码的审计边界

本报告只提出 ST 规划，不修改生产代码、测试、CI、依赖或数据库。执行阶段若发现 UI 确实没有产品入口，应单独记录为产品缺口；不能在测试任务中偷偷新增入口来制造覆盖。



### 9.5 二次走读新增 815 条的实施批次

| 批次 | 内容 | 数量 | 主要证据 |
|---|---|---:|---|
| C7 | Evolve/Idea/Reviewer/研究包全状态 | 160 | Desktop views + API/SSE |
| C8 | API 错误、搜索、usage、配置请求和路由矩阵 | 120 | services/api/src/http + client APIs |
| C9 | Electron main/preload IPC、safeStorage、更新、窗口/托盘 | 170 | application/src + application/test |
| C10 | Agent/Tool/Runner/Sandbox/远程/环境/NPU | 250 | native-agent + runner + executor |
| C11 | 重启、reload、并发、幂等、诊断、CI 报告链路 | 115 | apps/desktop + services + .ci |
| **二次合计** |  | **815** |  |
| **完整新增合计** | 首轮 728 + 二次 815 | **1,543** |  |

这些批次中的真实 Runner、Electron、Neo4j/NPU、真实模型和压力/soak 项必须在对应环境执行并保留证据；本报告没有把未执行项写成 PASS。


---

## 10. 后端全量补测实施批次

后端 290 条按依赖和风险拆成以下批次，先做能在本地 hermetic 环境闭合的 P0，再处理外部依赖：

| 批次 | 范围 | 规划数量 | 重点 |
|---|---|---:|---|
| B1 | Reviewer + HTTP 鉴权/跨资源/错误矩阵 | 93 | 审查 task/checkpoint/feedback、401/403/404、幂等和最终读回 |
| B2 | Agent/Runner/权限/Store/CAS | 80 | allow→真实执行、cancel/timeout/recovery、事务和 Artifact 一致性 |
| B3 | Evolve + Research Package | 63 | sidecar、SSE、snapshot、export/import、continuation |
| B4 | MCP + 配置激活 | 54 | OAuth/secret、source/invocation、revision/digest/rollback |
| **合计** |  | **290** | 以上均为规划项，未执行不记 PASS |

补测完成后，必须同时维护客户端 1,543 条、后端 290 条和 56 个 CI 外 journey 的唯一身份；先落地 228 个 P0 后，再落地 62 个 P1。

