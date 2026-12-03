# 04 · L1–L5 测试分层与 CI 审计

> 提交：`ce1635631d44d127f1ae677180777a633624ca01`
> L1–L5 的含义**以仓库实际定义为准**（`profiles.mjs` + `tier-policy.mjs` + workflows），不以文档为准；冲突时两侧都记录。
> CI 事实均为 `【读码】`；Actions 本机不可执行，运行期行为标 `NOT_VERIFIED`。

---

## 1. L1–L5 的实际定义

### 1.1 事实源

| 机制 | 位置 | 作用 |
|---|---|---|
| 标签 schema | `test/support/tagged/schema.json` | 11 维度：tier/fixture/category/os/arch/npu/model/judge/status/sandbox/swarm/isolation |
| **分层唯一声明** | `test/support/tagged/profiles.mjs:25-37` | `tier:l1`…`tier:l5`，高 profile 含低位全部规则行 |
| 切片 | `profiles.mjs:74-81` | `l1`、`ut`、`st`、`e2e`、`e2e-real`（互不相交） |
| 路由与门禁 | `.ci/tier-policy.mjs:29-68`（route）、`:126-172`（gate） | 事件→profile；哪些作业必须成功 |
| 文档 | `CONTRIBUTING.md:320-327`、`.agents/skills/ci/SKILL.md:46-53` | 侧描述（有冲突，见 §5.15） |

### 1.2 选择器（`pnpm test:policy` 实测输出）

```
pr (≡l2) = (category:ut or category:st or category:e2e) and os:linux and arch:amd64
           and npu:none and (model:none or model:mock) and judge:none
           and status:reviewed and (tier:l1 or tier:l2)
l3 (merge)  = pr ∪ (category:e2e and os:linux and (arch:amd64|arm64) and npu:none
                    and model:real and judge:none
                    and (status:reviewed|external) and tier:l3)
l4 (daily)  = l3 ∪ (category:e2e and model:real and (judge:none|llm) and tier:l4)
l5 (release)= l4 ∪ (category:e2e and model:real and (judge:none|llm) and tier:l5)
```

**关键**：`tier` 默认 `l2`（`schema.json:6`），所以绝大多数身份不必声明 tier 就在 L2；`tier:l3/l4/l5` 只用于真实模型用例。

### 1.3 L1–L5 分类矩阵（实测身份数）

| 层 | 别名 | 实际纳入 | 身份数【实测】 | 真实模型 | 触发 |
|---|---|---|---:|---|---|
| **L1** | — | 4 个**命令型**检查：`check:architecture`、`check:docs`、`check:catalog`、`check:e2e-metadata`（`checks.mjs:22-27`） | **4** | 否 | 每个 PR（含 draft） |
| **L2** | `pr` | L1 + UT 8,251 + ST 68 + 可选 6 个 Web UI-ST + `binary`/`docker` | **8,324**（+Python UNKNOWN）；浏览器 0 或 6 | 否 | 非 draft PR |
| **L3** | `merge` | L2 重跑 + mocked 196 + Desktop 271 + Desktop real 8 + `tier:l3` 2 | +477（含 78 真实模型） | 是 | `merge_group` |
| **L4** | `daily` | L3 + `tier:l4` 真实研究（含 DRB 5）+ 两个桌面安装包 | +真实研究 | 是 | nightly 16:00 UTC |
| **L5** | `release` | L4 + `tier:l5`（Biomni 45 + 3） | +48 | 是 | tag / dispatch |

---

## 2. 每层可达性

### 2.1 L1 = 4 条命令 + 1 条路径规则

| 身份 | 命令 |
|---|---|
| `check:architecture` | `node scripts/check-architecture.mjs` |
| `check:docs` | `pnpm docs:check` |
| `check:catalog` | `pnpm ci:catalog:check` |
| `check:e2e-metadata` | `node test/check-e2e-meta.mjs` |

另加 `changed-path-check.mjs`（`ci.yml:156-169`，`CI_ENFORCE_SOURCE_MAP=1`，对照 `test/source-test-map.json`）：不属于计划身份，但能让"改了源文件却无测试证据"的 PR 失败。`typecheck` **不在** L1（它是 `category:ut`，`checks.mjs:23`）。

### 2.2 L2 / `pr`

| 作业 | 命令 | 身份 |
|---|---|---|
| `ut` | `pnpm ci:ut -- --profile pr --coverage` | 8,251 + Python |
| `st` | `pnpm ci:st -- --profile pr --coverage` | 69 |
| `e2e-plan`/`e2e` | 仅当 `web_ui_st_specs != none` | 0 或 **6** |
| `desktop-mocked` | 仅当 `desktop_specs != none`；`ui-st` 步骤在 PR 跳过 | 0 或变更 spec |
| `binary`/`docker` | 构建 + 部署契约 | 非计划身份 |

**PR 上浏览器 E2E 的真相**（`tier-policy.mjs:55,61` + `web-ui-st.mjs:14-32`）：只可能选中 4 个 spec（`journey-mcp-oauth`、`journey-idea-tree-fixture`、`journey-evolve-initialization`、`journey-restore-research`），其 mocked 身份合计 **恰好 6 个**（实测：evolve 2 + 其余各 1 + restore 2）。触发条件：改 `test/*.spec.ts`、改 `apps/web/src/**`（命中 4 正则之一或加基线），或改 `apps/web|packages|services|config|scripts|test/(fixtures|helpers|support|e2e*|playwright.*|sync-e2e)|.ci|.github/workflows|package.json|pnpm-*`。其余 **190** 个 mocked 身份 PR 不跑。

### 2.3 L3 / `merge`

| 作业 | 命令 | 身份 |
|---|---|---|
| 全套 L2 | 同上（组 SHA 重跑） | 8,324+ / 69 |
| `e2e`（5 分片） | `pnpm ci:e2e -- --profile merge --shard <name>` | **196** |
| `desktop-mocked` | `run-desktop-e2e.mjs ui-st` + `mocked` | **14 + 271** |
| `real-merge` | `pnpm ci:e2e:real -- --profile merge` | `tier:l3` **2** |
| `desktop-real` | `run-desktop-real-isolated.mjs` | **8**（仅 merge） |
| `binary`/`docker` | **跳过** | — |

分片：`mocked-matrix.mjs` 从冻结计划推导，`max-parallel: 5`（`ci.yml:593`），上限 5 分片（`mocked-matrix.mjs:50`），每分片 `workers:1`、`retries:0`（`test/playwright.config.ts:69-70`）。

### 2.4 L4 / L5

| 项 | L4 | L5 |
|---|---|---|
| L1/UT/ST/mocked/Desktop mocked | 是 | 是 |
| `desktop-real` 8 | **否**（`real-e2e.yml:222` 要求 `profile=='merge'`） | **否** |
| `tier:l4` 真实研究 | 是 | 是 |
| `tier:l5` Biomni 45+3 | 否 | 是 |
| 入口 | `nightly.yml`（cron + guard 去重 + dispatch） | `release.yml`、`ci.yml dispatch=release`、`manual-validation.yml` |
| 覆盖率 | 记录 | tag push 跳过；两个手动入口记录 |

---

## 3. 触发矩阵

| 工作流 | 事件 | 可达作业 | profile |
|---|---|---|---|
| `ci.yml` | `pull_request`(open/sync/reopen/ready) | policy, l1, ut, st, e2e(条件), desktop-mocked(条件), binary, docker, coverage, merge-gate | **强制 pr**（`tier-policy.mjs:40`） |
| | `merge_group` | + real-merge, desktop-real, real-plan/real-e2e/real-report | **强制 merge** |
| | `workflow_dispatch` | 按 `profile` 输入 | 输入值 |
| | `workflow_call` | nightly/release/package 传入 | 输入值 |
| `real-e2e.yml` | 仅被调用 | real-plan, real-e2e, desktop-real, real-report | 透传 |
| `nightly.yml` | cron 16:00 UTC + dispatch | guard → `ci.yml(daily)` | daily |
| `release.yml` | tag + dispatch | `ci.yml(release)` + draft Release | release |
| `package.yml` | dispatch | `ci.yml(package)` | package |
| `manual-validation.yml` | dispatch | real-plan, real-e2e, real-report（**无 L1/UT/ST/mocked/desktop**） | l5 |

`package` 语义（`tier-policy.mjs:45-47,126-138`）：跑 L1 + 指定分发作业，gate 要求 ut/st/e2e/desktop-mocked/real-* 全部 `skipped`。

---

## 4. 结果收集链

| 层 | 落盘 | 上传 | 汇总 |
|---|---|---|---|
| L1 | `.ci-results/l1/tagged/` | `l1-results` | `tagged-summary`（仅 UT/ST/e2e 步骤调用） |
| UT | `ut/tagged/` + coverage | `ut-results`（排除 coverage）+ `ut-coverage` | `tagged-summary` + Coverage 作业合并 |
| ST | `st/tagged/` + coverage | `st-results` + `st-coverage` | `tagged-summary` |
| mocked E2E | 分片 results/HTML/trace/journey report | `mocked-e2e-results-<shard>`（14d） | `merge-gate` 用 `mocked-report.mjs` 对账 → `e2e-results` |
| Desktop mocked | `desktop-mocked.json` + plan/results | `desktop-mocked-results`（14d） | `desktop-report.mjs` |
| Desktop real | `.ci-desktop-real/` | `desktop-real-results` | `real-report.mjs` **不含它**（`needs` 仅 real-plan/real-e2e） |
| real | `.tmp/real-e2e-results`（白名单指标）+ `.ci-results`（证据） | 两个 artifact（7d） | `real-report.mjs` → `real-e2e-verdict` |
| binary / docker | `dist/binary-release` / 容器日志 | 7d | 无（作业退出码） |
| 覆盖率 | `coverage/summary.json` | 按 scope 命名 | `coverage-report.mjs`（不进门禁） |

**没有 JUnit XML**；四套对账器（`tagged-summary`/`mocked-report`/`real-report`/`desktop-report`）各自定义"完成"。

**fail-closed（读码确认有效）**：`verifyResults` 对非 PASS 与所有 NOT_RUN 失败（`plan.mjs:133,137,152`）；`tagged-summary` 在 `skipped>0` 或 `executed!=planned` 失败（`:63-71`）；`mocked-report`/`real-report` 在 `SHARD_EVIDENCE_MISSING` 失败；`run-e2e.sh` 用 `set -uo pipefail` 并透传 `PIPESTATUS`（`:426-428,439-440,458-459`）。

---

## 5. CI 问题清单

### CI-01（P0）55 个真实系统级驱动无 CI 入口
`test/api/*.mjs` 56 个；全仓仅 `runner-location-journey.mjs` 被引用（`ci.yml:347`，仅 daily 的 UT 作业）。另 2 个 `embedded-swarm-*.py` 零引用。

### CI-02（P0）API 层无法证明"工具真的在沙箱执行"
所有 API fixture Runner 只实现 `/health`（`configuration/http.integration.test.ts:57-60`、`p1-runtime:95-97`、`agent-runtime:79-81`、`mcp-configuration-registration:76-79`）。

### CI-03（P1）"累积分层"不成立
`distributionProfiles=['pr','daily','release']`（`tier-policy.mjs:12`）→ `binary`/`docker` 在 PR 跑、在 merge 被要求 `skipped`（`:157,166`）。

### CI-04（P1）覆盖率不参与门禁
`coverage` 不在 `merge-gate.needs`（`ci.yml:1292`），也不在 `gate()` 的 required（`:148-171`）。

### CI-05（P1）`desktop-real` 只在 L3 运行
`real-e2e.yml:222` `if: inputs.profile == 'merge'`；L4/L5 反而缺失。

### CI-06（P1）PR 上 190/196 个 mocked 身份不运行
见 §2.2。

### CI-07（P1）`apps/desktop/src/**` 变更触发 0 个 Desktop E2E
`tier-policy.mjs:51-52` 只匹配 spec 文件；`desktopSharedTestFiles` 只含 4 个 harness 文件（`:13-18`）。

### CI-08（P1）`application/`（425 身份）在 PR 完全不可见
非 workspace 项目；`nodeSources` 不含 `application/test/**`；唯一运行点 `ci.yml:1168-1172` 位于 `windows-desktop`（daily/release/package）。

### CI-09（P2）`test/support/tagged/tests/*` 以单一命令身份计入
`checks.mjs:30` → `selftest.mjs:22-35` 运行 7 个文件。**确认会运行**（此处修正一份子审计的误判），但失败无法定位到具体用例。

### CI-10（P2）Desktop 重试掩蔽
`apps/desktop/e2e/playwright.config.ts:45` `retries: CI ? 1 : 0` + `.ci/desktop-result.mjs:31-32` 取 `results.at(-1)`。与 `.agents/skills/ci/SKILL.md:121` 声称的 `retries:0` 矛盾（后者只对 Web 项目成立）。

### CI-11（P2）`real` Playwright 项目不再 fail-closed
`test/playwright.config.ts:109` **无条件**定义 `real`；SKILL.md:266-269 声称只有 `E2E_REAL=1` 才定义。`requireRealEnv` 是 `throw`（`test/helpers/e2e.ts:94`）而非 skip → 缺凭据是 FAIL 而非 BLOCKED（与 SKILL.md:526-529 相反）。

### CI-12（P2）`manual-validation.yml` 是第二套并行实现
只有 real-plan/real-e2e/real-report（`manual-validation.yml:42-245`）；`real-report` 的 `needs` 不含 desktop-real（`real-e2e.yml:288`）。

### CI-13（P2）手工 `profile=release` 无法设置 release-version
`ci.yml:36-49` 的 dispatch inputs 只有 profile/backend/max-parallel；`release-version` 仅 `workflow_call`（`:56-65`）。

### CI-14（P2）`st-real`/`st-npu` 存在于目录但无作业调用
`.ci/test-catalog.mjs:121-128,161-177,245-259`；`ci.yml`/`real-e2e.yml` 无 `ci:st:real`/`ci:st:npu`。

### CI-15（P3）文档与实现冲突（两侧记录）

| 项 | 文档 | 实现 |
|---|---|---|
| mocked 并发 | `SKILL.md:121` `max-parallel: 4` | `ci.yml:593` `5` |
| L3 真实用例 | `MIGRATION.md:28` "seven basic real cases" | `tier:l3` 仅 **2** |
| PR 是否跑浏览器 E2E | `CONTRIBUTING.md:212`、`SKILL.md:49` | `ci.yml:587-590` 可跑 6 个 |
| mocked 迁移数 | `MIGRATION.md:80` "41 identities" | 实际 **196** |
| real 项目 fail-closed | `SKILL.md:266-269` | `playwright.config.ts:109` 无条件 |
| Desktop retries | `SKILL.md:121` | `retries:1` |

### CI-16（P3）三个跑测试的步骤游离于计划
`ci.yml:337`（`run-combination-journeys.mjs`）、`:342`（`recovery-runner-journey.mjs`）、`:347`（`runner-location-journey.mjs`）：会失败作业，但不在 `planned/executed/passed` 对账里。

---

## 6. 一个绿色 PR 能证明什么

| 问题 | 答案 | 依据 |
|---|---|---|
| 绿色非 draft PR 认证多少身份 | **8,324 + Python UT（UNKNOWN）**，另加 0–6 浏览器 | 实测 4+68+8,251 |
| 真实模型 | **0** | `model:none|mock` |
| 真实沙箱进程 | 有：Runner 26 个 bubblewrap 文件在 UT 中 | 标签 |
| 真实 Runner 被 API 驱动 | **0** | CI-02 |
| 推迟到 merge | 196 + 271 + 14 + 8 + 2 | §2.3 |
| 完全无作业 | `test/api` 55 驱动、2 py、1 desktop-stack、`application/`（PR） | CI-01/08 |
| 人工可触达 | pr/merge/daily/release + package + manual-validation | §3 |

---

## 7. NOT_VERIFIED / UNKNOWN
1. 任何工作流的实际运行结果、flake、时长。
2. `nightly-research` Environment 审批/密钥、merge queue 必需检查、自托管 runner 池是否存在。
3. L4/L5 `tier:l4|tier:l5` 精确身份数（`e2e-real` 切片本机未收集成功）。
4. `real-report.mjs` 读取被 `prepare-real-e2e-results.mjs` 删除字段（`real-report.mjs:31-33` vs `prepare-real-e2e-results.mjs:79-86`）在运行期是否造成漏报。

## 7. Desktop 深度扩展的 CI 影响

本轮首轮新增量 728；二次全代码走读新增 815 只面向 Desktop/Electron/API/Agent/Runner；Web 测试继续保留在历史 CI 盘点中，但不进入本轮建设分母。

### 7.1 建议的分层

| 层 | 新增内容 | 预计数量 | 运行前提 |
|---|---|---:|---|
| L2 mocked Desktop | 设置主路径、表单校验、错误提示、取消、键盘和本地 reload | 238 | 现有 Desktop mock fixture |
| L2 API system | API-only 配置、store 写入/读取、400/403/404/409、幂等 | 164 | API 隔离数据目录 |
| L3 Desktop + API | UI → API → store → reload 的真实设置旅程 | 176 | API 服务 + Desktop Vite |
| L3 Runner/Sandbox | 权限、网络、超时、资源、artifact 最终状态 | 92 | 真实 Runner、sandbox capability |
| L4 Electron/外部依赖 | IPC、safeStorage、下载、Neo4j、MCP OAuth、外部模型协议 | 58 | Windows/Electron 或 opt-in 外部服务 |
| 首轮合计 |  | **728** |  |

分层只描述建议接入位置，不代表测试已经存在或已经执行。现有 `desktop-mocked` 的重试结果、`apps/desktop/src/**` 变更映射和 `e2e-stack` 接入问题仍需按原报告的 CI 缺口修复。

### 7.2 必须新增的 CI 证据

- 每个 L3 设置旅程都保存请求日志、最终 GET 读回值和 reload 后 UI 结果；只断言 `PUT 200` 不得记为通过。
- `apps/desktop/src/views/settings/**`、`apps/desktop/src/api/**`、`services/api/src/http/index.ts`、`services/runner/src/server.ts` 改动必须能触发至少一个对应 Desktop/API ST。
- Electron 用例必须产出 IPC、safeStorage、下载文件 hash/字节和窗口生命周期结果；浏览器 mock 结果不能代替。
- Runner/Sandbox 用例要收集 Runner 日志、execution 状态、workspace/artifact 内容和清理结果。
- API-only 配置页如果暂时没有 UI，必须以 API system test 标为 MISSING/NOT_IN_CI，不能把 wrapper test 计入 Desktop ST。



### 7.2 二次走读后的 CI 纳入量

首轮 728 条展开后，二次代码走读再确认 815 条未进入首轮 CI 规划，完整新增池为 1,543 条。建议按以下层级重新分配：L2 mocked Desktop 300、L2 API system 260、L3 Desktop+API 330、L3 Runner/Sandbox 390、L4 Electron/外部依赖 263；这些是待建设数量，不是当前执行结果。每一条必须出现在 plan/catalog、执行摘要和最终报告中，且 pplication/ 外壳用例不能由浏览器 mock 代替。

---

## 7. 后端补测的 CI 影响

后端新增 290 条不能只挂到现有 category:st smoke 层。建议按真实边界拆分：

| 建议层 | 后端场景 | 入口与证据 |
|---|---|---|
| L2 API system | B-API、B-REV 的无外部依赖路由与状态机 | API server fixture +真实 store；收集 HTTP、最终 GET、持久化断言 |
| L3 integration | B-AGT、B-DAT、B-RUN、B-CFG | API + Runner/agent/config repository；验证跨进程和重启 |
| L4 external/opt-in | B-EVO、B-RPK、B-MCP 中 sidecar、Neo4j、OAuth、远程 Runner | 只在显式 profile 执行，凭据缺失标 BLOCKED/NOT_EXECUTED |
| L5 reliability | recovery、并发、崩溃窗口、CAS/事务和长流 | 隔离数据目录、故障注入、结果 artifact/JUnit |

当前 CI 仅证明选择器和部分 tagged 计划可收集，未证明这 290 条已被发现、执行或报告。现有 test/api/*.mjs 的 56 个旅程仍需激活；后端新增清单必须与 plan/catalog 的唯一 ID、结果汇总和失败退出码绑定。

