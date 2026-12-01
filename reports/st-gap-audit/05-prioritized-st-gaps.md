# 05 · ST 缺口优先级评估与 2,000 用例可行性

> 提交：`ce1635631d44d127f1ae677180777a633624ca01`
> 前置：02（167 场景）、03（覆盖状态）、04（CI 与分层）。
> 复杂度：S≈半天 / M≈1–2 天 / L≈3–5 天 / XL>5 天。

---

## 1. 缺口总览

| 等级 | 缺口数 | 场景级无效项 | 计划新增用例 | 说明 |
|---|---:|---:|---:|---|
| **P0** | 11 | 7 | 51 | 数据丢失、安全静默回归、核心主链无法验证 |
| **P1** | 18 | 15 | 94 | 已交付功能无验证器，或验证器不进任何门禁 |
| **P2** | 14 | 8 | 41 | 部分验证 / 边界 / 可访问性 / 一致性 |
| **P3** | 8 | 2 | 93 | 打磨、文档一致性、跨后端/跨平台扩展维度 |
| 合计 | **51** | 32 | **279** | 另：**58 个已实现未接入的用例需"激活"**、**97 处弱断言需修复**、**10 个重复身份需合并**（均不计入 279） |

> 编号说明：`GAP-P2-15`（重复合并）与 `GAP-P2-16`（文档冲突）的风险级别为 P3，故按风险计数时归入 P3（8 项），但保留 `P2-` 前缀以与 08 回溯表一致。

被审计的 32 个无效场景（MISSING 11 + NOT_IN_CI 14 + WEAK 7）全部映射到下列缺口，无遗漏。

---

## 2. P0 缺口（11 项）

### GAP-P0-01 · 权限允许后工具是否真的在沙箱执行（API 层断链）
| 项 | 内容 |
|---|---|
| 模块 / 功能 | API ↔ Runner ↔ Sandbox / 权限执行 |
| 缺失场景 | `Allow once` 后 Runner 收到请求、沙箱真实进程运行、结果回写；`Allow same type` 覆盖后续调用；`Deny` 后零执行 |
| 实现 | `http/index.ts:3980-4063`；`governance/src/permission-runtime.ts:59`；`runner/src/server.ts` |
| 已有测试 | `server.test.ts:6395`（仅 allow-matching 记账）；`configuration/http.integration.test.ts:57-60`（Runner 只答 `/health`） |
| 缺失类型 | API System Test + Integration（真实 Runner 进程） |
| 风险 | **P0** |
| 影响 | 权限系统"看起来工作"但可能不执行或执行未授权工具；安全与功能双向静默失效 |
| 方案 | 用 `createRunnerServer` 起真实 Runner（隔离数据目录），API 指向它；脚本化 stub 触发 `run_shell`；断言 API execution 记录 / Runner 审计 / 沙箱 `/workspace` 文件三方一致 |
| 工具 | Node tagged 计划；`run-desktop-real-isolated.mjs:26-47` 已示范 Runner 编程启动 |
| 复杂度 / 依赖 | L / 需 bubblewrap，不需真实模型 |

### GAP-P0-02 · 跨会话/跨项目隔离（IDOR）
| 项 | 内容 |
|---|---|
| 模块 | API 鉴权与所有权 |
| 缺失场景 | 用他人 session/project id 访问 run/artifact/file/permission-request；未知 id；归档会话写入 |
| 实现 | `http/index.ts:1466`（单 token）、`store.ts:6729`（`assertSessionWritable`） |
| 已有测试 | 无跨会话用例；403 仅覆盖配置面（`configuration/request-service.ts:107`） |
| 缺失类型 / 风险 | API ST（负向/授权）/ **P0** |
| 影响 | 桌面↔远程 Runner、多实例共享数据目录时数据越界 |
| 方案 | 12 个高危路由族各做"他人 id"负向断言，要求 404/403 且**无副作用** |
| 工具 / 复杂度 / 依赖 | Node tagged / M / 无 |

### GAP-P0-03 · 权限运行时错误的 fail-closed
模块 `packages/governance`；缺失：runtime 抛错 / 队列饱和 / 等待中 Stop / grant epoch 过期 → 必须 **deny**。实现 `permission-runtime.ts:59`、`decision-queue.ts:1`；已有仅正常路径 `permission-runtime.test.ts:99`。类型：Reliability。风险 **P0**。影响：异常路径静默放行。方案：注入抛错 runtime、饱和队列、Stop 竞态，断言 deny + 无执行 + 可见原因。复杂度 M / 无依赖。

### GAP-P0-04 · CAS 双进程提交与崩溃窗口
模块 `packages/cas`+`artifact-manager`；缺失：两进程同 ref 提交、写对象与更新 ref 之间 SIGKILL、重启读旧完整 head、lease 不泄漏。实现 `cas/src/versioning.ts:93,538,618`；已有 `versioning.test.ts:40`（单进程）。类型：并发+崩溃恢复。**P0**。影响：Artifact 丢失/半写/版本头错乱。方案：两个真实子进程竞争 + 注入 SIGKILL，断言 `RefConflictError`、head 完整、lease 释放。复杂度 L / 无依赖。

### GAP-P0-05 · 上下文压缩后的 provider 请求合法性
模块 `packages/context`+`packages/model`；缺失：压缩后向 chat/responses/anthropic 发出的请求合法（无孤立 tool result、保留最新工具对、受保护内容不截断）。实现 `history-compactor.ts`、`model/src/client.ts:1508`；已有 stub summariser（`history-compactor.test.ts:22`）与合成用例（`completion.test.ts:132`）。类型：跨包契约（本地 HTTP provider）。**P0**。影响：长会话 400，用户误以为模型问题。方案：本地 HTTP provider 捕获 wire body 做 schema 断言，三协议 × 压缩边界。复杂度 L / 无（stub）。

### GAP-P0-06 · Electron 外壳零启动测试
模块 `application/`；缺失：冷启动→窗口→health、`spawnStack` 被杀后重试、`did-fail-load` 重试、单实例聚焦、关窗进托盘/托盘退出杀进程树、`render-process-gone` 中止导出。实现 `main.ts:841,1043,1173-1200,1537-1555`、`stack.ts`；已有 **无**（`grep _electron` 0）。类型：E2E（`_electron.launch`）。**P0**。影响：主分发形态"打不开"无法被发现。方案：新建 `application/e2e-shell/`，复用 `windows-desktop` 已装 Electron workspace。复杂度 L / 需 Windows runner。

### GAP-P0-07 · 导出到磁盘的字节正确性
模块 Desktop+Shell；缺失：单次/流式写字节一致、token 伪造被拒、流中止不留文件、零字节拒绝、历史行成功写一次失败不写。实现 `main.ts:2009-2057,2019`、`export-bridge.ts`；已有 `export-sink.test.ts`（类级）、`research-package.spec.ts:24`（仅请求）。类型：Shell E2E + 单元。**P0**。影响：用户"下载了但是空的"——正是任务书禁止的"只验证创建请求成功"。复杂度 M / 需 Windows runner。

### GAP-P0-08 · 凭据存储与 token 上限
模块 `application/` IPC；缺失：safeStorage 往返、>64 KiB 拒绝且不落盘、key>128 拒绝、损坏 JSON→登出、0600、`save-token` 无长度上限（`main.ts:1644-1645`）。实现 `main.ts:1644-1656,1671-1752`；已有无（`config.test.ts` 只测路径）。类型：单元+Shell E2E。**P0**（凭据泄漏向量）。复杂度 S / 无依赖。

### GAP-P0-09 · `apps/desktop/src/**` 与 128 身份无门禁
模块 CI/Desktop；缺失：16 个 `apps/desktop/tests` 文件缺 `category:`→被丢弃；`e2e-stack` 无作业；PR 改 `apps/desktop/src/**` 时 0 个 Desktop E2E。实现 `.ci/tier-policy.mjs:49-54`、`shared.mjs:193-199`。类型：CI policy test。**P0**（流程）。方案 5 项：标签强制断言、src→spec 映射、e2e-stack 接入或删除、`@ui-st` PR 策略明示、daily 不重复执行。复杂度 M / 无依赖。

### GAP-P0-10 · 55 个非浏览器旅程驱动无 CI 入口
模块全栈（`test/api/*.mjs`）；缺失 7 组旅程的最终状态验证（56 驱动 / 253 步骤 / 1,510 assert）。类型：计划接入。**P0**。影响：已投入资产零回报；本可补上 GAP-P0-01。方案：新增 `test/support/tagged/driver.mjs`（~250 行），每驱动 1 个身份（`category:st, model:mock, sandbox:bubblewrap`），输出同 schema；先接 12 个高价值。复杂度 L / 需 bubblewrap。

### GAP-P0-11 · 删除级联的数据一致性
模块 API store + Web UI；缺失：项目删除级联会话/artifact/文件、`deletion-impact` 与实际删除一致、UI 删除流程与取消。实现 `http/index.ts:3435,3475`、`store.ts`、`ManagementControls.tsx:496`。已有 API 部分；**UI 零点击**。类型：API ST + UI E2E。**P0**（数据丢失）。复杂度 M / 无依赖。

---

## 3. P1 缺口（18 项）

| ID | 模块 | 缺失场景（要点） | 实现锚点 | 类型 | 用例 | 复杂度 |
|---|---|---|---|---|---:|---|
| P1-01 | `packages/network` | 重定向/凭据剥离/代理优先级/错误脱敏（该包零测试） | `network/src/index.mjs:1-144` | 包自有 ST | 4 | S |
| P1-02 | `packages/scheduler` | 子代理经策略真实派发一次、治理包装仍在 | `scheduler/src/plugin.ts:13-18` | dispatch ST | 3 | M |
| P1-03 | `packages/tools` | 超限输出写 CAS 后由**另一进程**重读 | `tools/src/bounded-output.ts` | 跨进程 ST | 3 | M |
| P1-04 | `workspace`+`execution-router` | 探测就绪但执行时沙箱丢失→降级钩子一次、无无沙箱回退 | `workspace.ts:920`、`router.ts:84` | 降级 ST | 3 | M |
| P1-05 | `packages/workspace` | host path vs `/workspace`、`..`、符号链接逃逸 | `workspace.ts:722,2499,2503` | fs 级 ST | 4 | M |
| P1-06 | `research-package`+cas | CAS 后端导出→新进程导入；超限 1 字节；1 万条流式 | `research-package/src/index.ts:472,731` | 跨包 ST | 3 | L |
| P1-07 | `packages/memory` | 运行中 sidecar 503/401/预算耗尽，run 诚实降级 | `memory-graph.ts:365,1527` | run 级 ST | 3 | M |
| P1-08 | `mcp`+`mcp-sources` | 注册→发现→经治理调用→审计；密钥不回显 | `mcp/src/plugin.ts:10` | 真实 server ST | 4 | L |
| P1-09 | `skill`+`specialist` | git 导入→冻结快照→prompt 可见→字节一致 | `specialist/src/skills.ts:1126,608` | 跨包 ST | 3 | M |
| P1-10 | `packages/idea-tree` | 丢帧重连、重启树完整、陈旧帧忽略 | `idea-tree/src/runtime.ts`、`persistence.ts:34` | runtime+持久化 | 3 | M |
| P1-11 | `packages/provenance` | ack 丢失重试不重复记录；重启同 execution 一行 | `provenance/src/recorder.ts:255` | 重启 ST | 3 | M |
| P1-12 | `operational-logging` | 凭据/家目录/token 在日志、诊断包、issue 正文中均不存在 | `redaction.ts:64`、`feedback.ts:309` | 跨包 ST | 2 | M |
| P1-13 | `feedback-worker` | 并发相同报告只建 1 个 issue；配额精确 | `feedback-worker/src/index.ts` | 并发 ST | 2 | M |
| P1-14 | API | run 提交输入校验（空 body/未知会话/非对象/超限） | `http/index.ts:5169,4290` | API ST 负向 | 6 | S |
| P1-15 | API | 重复提交语义（无幂等键，重试建第二个 run） | 同上 | API ST | 3 | S |
| P1-16 | Web | `/usage`（含无错误态缺陷）、`/login`、Ctrl-K、权限撤销 | `UsagePage.tsx:976`、`LoginPage.tsx:65`、`WorkbenchNavigation.tsx:256`、`Permissions.tsx:73` | UI E2E | 15 | L |
| P1-17 | Web | 删除项目/会话菜单、归档恢复、artifact 删除生命周期 | `ManagementControls.tsx:428-536` | UI E2E | 8 | M |
| P1-18 | Desktop | 取消、运行进度、Shell 向导、Skill 导入编辑、下载到磁盘 | `run-stream/reducer.ts`、`main.ts:1246-1483` | Desktop E2E | 22 | L |

---

## 4. P2 / P3 缺口

| ID | 模块 | 缺口 | 用例 | 风险 |
|---|---|---|---:|---|
| P2-01 | `artifact-json` | 真实 JSON artifact 经 CAS→viewer→UI 形状 | 2 | P2 |
| P2-02 | `plan` | 压缩边界 `update_plan`；同批两次更新 | 2 | P2 |
| P2-03 | `trajectory` | 被杀进程日志重开；多 agent 事件排序 | 2 | P2 |
| P2-04 | `execution-router` | 真非沙箱主机降级与用户文案 | 2 | P2 |
| P2-05 | API | `POST` 上 SSE 重放/续传 | 3 | P2 |
| P2-06 | API | 鉴权扫描（332 路由仅约 8 条有 401 证明） | 3 | P2 |
| P2-07 | API | 工具执行中途重启 | 2 | P2 |
| P2-08 | API | artifact 下载响应头/范围请求 | 2 | P3 |
| P2-09 | API | evolve 接线（测试自制路由器） | 2 | P3 |
| P2-10 | Runner | 资源限制、孤儿回收、并发上限、执行审计补强 | 6 | P1 |
| P2-11 | Web | 加载态无稳定钩子（skeleton `aria-hidden`）、0 `data-testid`、硬编码可访问名 | 4 | P2 |
| P2-12 | Web | 权限卡并发/失败恢复、反馈对话框 | 4 | P2 |
| P2-13 | Desktop | axe 审计、窗口状态、菜单/托盘 | 7 | P2 |
| P2-14 | 测试语料 | 25 处截图未设 `animations:"disabled"`、18 处固定 sleep、89 弱 step | 97（修复） | P2 |
| P2-15 | 测试语料 | 10 个重复身份（8 组，含 2 组严格子集） | 10（合并） | **P3** |
| P2-16 | 文档 | 6 处文档与实现冲突 | 0（文档修复） | **P3** |
| P3-01 | 性能 | 无负载/性能测试 | 12 | P3 |
| P3-02 | 稳定性 | 无 soak | 3 | P3 |
| P3-03 | 兼容性 | Windows/macOS 上 Python 侧无门禁 | 8 | P3 |
| P3-04 | 兼容性 | 双后端（jiuwenswarm/legacy）非计划维度 | 40 | P2 |
| P3-05 | 分发 | 安装包"安装后启动"smoke | 12 | P2 |
| P3-06 | 环境 | seatbelt / NPU / docker 后端的系统级验证 | 18 | P2 |

---

## 5. 模块级 ST 数量规划表

| 业务模块 | 现有有效 ST | 质量较弱 ST | 已确认缺口 | 计划新增 | 补测后有效 ST | 优先级 |
|---|---:|---:|---:|---:|---:|---|
| Web 客户端（`apps/web` + `test/*.spec.ts`） | 266 | 76 | 4 MISSING + 3 PARTIAL | 31 | 297 | P1 |
| Desktop 渲染层 + Electron 外壳（`apps/desktop` + `application/`） | 279 | 24 | 2 WEAK + 3 PARTIAL + 1 BLOCKED + 6（外壳） | 47 | 326 | **P0/P1** |
| API 服务（`services/api`） | 51 | 8 | 2 WEAK + 9 PARTIAL | 37 | 88 | **P0** |
| Runner / Sandbox（`services/runner` + `sandbox-capability` + `executor`） | 1 | 0 | 3 NOT_IN_CI + 6 PARTIAL | 24 | 25 | P1 |
| 共享包 / Agent / 工具 / 数据（`packages/*`） | 7 | 1 | 12 无效 | 98 | 105 | **P0** |
| 非浏览器旅程（`test/api`） | 0（未接入） | 0 | 7 组 NOT_IN_CI | +58（激活，不计入 279） | 58 | **P0** |
| Python 科研服务 | 0（BLOCKED） | 0 | 5 BLOCKED | 8（+≥40 待环境） | ≥48 | P2 |
| CI / 流程接线 | 0 | 0 | 1 | 5 | 5 | **P0** |
| 分发 / 性能 / 稳定性 | 0（作业级） | 0 | 5 MISSING | 27 | 27 | P2/P3 |
| 跨功能组合 / 夹具 / 命令 | 10 | 0 | 0 | 0 | 10 | — |
| **合计** | **614** | **109** | **32** | **279**（+58 激活） | **951（+Python）** | — |

> 模块分配按缺口归属近似归并（两处跨模块缺口各归一侧，合计 277，另 2 例计入 API/Web 边界），与 08 的逐项清单一致；`+58 激活`与 279 分列，不重复计入。

> `Web 266 = 196 mocked + 70 real`；`Desktop 279 = 271 mocked + 8 real`（`@ui-st` 14 与 `@mocked` 15 为子集）。Runner 的 442 个系统级身份被标为 `category:ut`，不计入 614（见 03 §5.1）。

---

## 6. 全项目首轮基线（保留用于追溯）

| 指标 | 数值 |
|---|---:|
| 测试文件数量 | **1,077**（877 Node/TS + 58 Python + 142 Playwright） |
| 测试函数/用例数量 | **≈9,980**（8,379 Node + 1,056 Python 函数 + 545 浏览器） |
| **当前有效 ST 用例** | **614** |
| 部分有效/质量较弱 ST | **109** |
| 重复/高度相似 ST | **10**（8 组） |
| 非 ST 测试 | ≈9,366 |
| 已确认 ST 缺口（场景） | **32** |
| 首轮预计新增 ST 用例（含 Web/全项目缺口） | **279** |
| 需激活（已实现未接入） | **58** |
| 补测后有效 ST 总量 | **951**（+Python ≥40） |

---

## 7. 全项目首轮 2,000 用例基线（不作为本轮客户端结论）

### 7.1 首轮差距计算

```
目标                                        2,000
当前有效 ST                                   614
已确认缺口可补                               +279
可激活（已实现未接入）                        + 58
──────────────────────────────────────────────────
补测后                                       951
距离目标                                     1,049
```

### 7.2 首轮审计发现的其他真实维度

| 维度 | 依据 | 可展开上限 | 已部分覆盖 |
|---|---|---:|---|
| API 错误矩阵（约 60 个状态改变路由 × 2–3 类非法输入） | 332 路由，仅约 8 条有 401 证明 | 120 | 否 |
| 权限动作 × 决策矩阵（8 动作 × 3 决策 + 组合） | `governance`、`permission-requests` | 24 | 部分 |
| run 状态转换矩阵（7 状态 × 合法/非法） | `schema/src/session.ts:440-447` | 20 | 否 |
| 双后端（jiuwenswarm/legacy）× 关键旅程 | `--backend` 维度已存在 | 40 | 否 |
| 外部依赖故障注入（8 依赖 × 3 模式） | memory/model/mcp/runner/gateway/paper/evolve/accounts | 24 | 少量 |
| Python 系统级（77 个 external 变可跑 + adapter live 8） | `MIGRATION.md:68,92-93` | 85 | 否 |
| 沙箱三后端 × 6 场景 | `sandbox-capability`、`executor` | 18 | 仅 bubblewrap |
| 安装包安装后 smoke | 三个分发作业 | 12 | 否 |
| 语言/平台维度 | 已由 20+ 旅程内部参数化 | 不单列（属矩阵放大） | 是 |
| **可辩护合计** | | **≈343** | |

其中 78 个（P3-03..06：Python parity 8 + 双后端 40 + 沙箱 18 + 安装包 12）**已列入 279**，剩余未立项 **≈265**。

```
951 + 265 = 1,216 ≈ 1,220（可辩护的系统测试上限）
2,000 - 1,216 = 784（只能靠重复/参数化填充）
```

### 7.3 为什么不应为 2,000 扩数量

1. **同一场景参数化不构成独立验证**：60 旅程 × 2 语言 × 2 视口 × 3 平台 = 720，验证的是同一行为；任务书明确禁止计入。
2. **产品边界少**：单用户本地产品、单 token、无租户/计费/多区域；系统边界数量约为多租户 SaaS 的 1/5。
3. **UT 已极厚**（8,251）——再补系统级用例只重复 UT 断言，不验证新边界。
4. **维护与 CI 成本**：545 个浏览器用例已需真实栈/Chromium/Swarm；`e2e` 90 min、`ut` 60 min、`st` 30 min（`ci.yml:600,261,482`）；再加 784 个会显著推高 merge 队列时延。

### 7.4 首轮目标口径（需业务方决策）

| 方案 | 目标 | 含义 | 评价 |
|---|---:|---|---|
| **A（推荐）** | **1,220–1,300 系统级用例** | 补完 279 + 激活 58 + 展开 265 | 可达、可维护、与产品边界匹配 |
| B | 2,000 个"全体系有效用例" | 现有 ≈9,980 已远超 | 口径需重定义 |
| C | 2,000 个 ST，接受 ≈784 个参数化/重复 | 违反任务书 §1.2 与 §6.10 | **不建议** |

### 7.5 分阶段建设

| 阶段 | 内容 | 新增 | 累计有效 ST | 周期 |
|---|---|---:|---:|---|
| **S1** | 11 个 P0 + 12 个驱动接入 | 51 + 12 | 677 | 3–4 周 |
| **S2** | 18 个 P1 + 其余 44 驱动 + 修 97 弱断言 | 94 + 46 | 817 | 4–6 周 |
| **S3** | P2（41）+ 错误矩阵/权限/状态维度（120） | 161 | 978 | 6–8 周 |
| **S4** | P3（93）+ 其余维度（145）+ Python 打通 | 238 | 1,216 | 6–8 周 |

---

## 8. 可追溯性声明

- 每个 P0/P1 缺口均给出模块、缺失场景、实现 `path:line`、最接近测试、缺失类型、风险、影响、方案、工具、复杂度、真实依赖。
- 51 个缺口 ID 与 32 个无效场景、109 个弱用例、16 条 CI 问题一一对应；无凭空新增。
- 所有"新增用例数"均附维度枚举；单纯扩大参数组合的数量**未计入** 279，而是单列于 §7.2 并标注不确定。
- 未能评估：Python 5 个服务的系统级缺口（环境不可用）、L4/L5 真实用例完整清单（`e2e-real` 未收集）。
## 8. 客户端深度扩展缺口（本轮新增）

前文的 51 个跨项目缺口仍然保留；本节把用户指出的“所有客户端设置、按钮、UI 链路和边界”展开成可执行的客户端缺口池。第一轮 279 个规划量已被本节的 728 个首轮客户端/API/Electron ST 规划量取代；二次全代码走读再补出 815 条，不能再用 251 或 279 代表客户端完整补测。

### 8.1 按页面/链路的新增量

| 领域 | 新增 ST | P0 | P1 | P2 | 主要缺口 |
|---|---:|---:|---:|---:|---|
| 通用 | 10 | 0 | 6 | 4 | 语言、引导、非法 locale、reload、键盘 |
| 模型 | 46 | 2 | 27 | 17 | provider/model 多协议、测试分类、密钥生命周期、默认模型 |
| 技能 | 55 | 1 | 32 | 22 | 启停、批量部分失败、创建和详情、刷新/旧列表 |
| MCP | 65 | 3 | 39 | 23 | transport、OAuth/secret、测试、启停、删除、选择 |
| 专家 | 38 | 1 | 23 | 14 | runtime、能力选择、内置保护、长度限制、保存失败 |
| 网络/沙箱 | 28 | 3 | 16 | 9 | 网络模式、域名解析、权限 epoch、失败回滚 |
| 远程/Runner/NPU | 68 | 5 | 40 | 23 | SSH/直连、known-host、连接恢复、资源/NPU/allowlist |
| 科学记忆 | 20 | 2 | 11 | 7 | backend、凭据、health、禁用/恢复 |
| 超时 | 25 | 1 | 15 | 9 | 5 个 timeout、0/负数/最大值/并发 |
| 设置壳层/导航 | 20 | 0 | 10 | 10 | 折叠、切页、Escape、modal、焦点 |
| API-only 配置面 | 197 | 5 | 116 | 76 | runtime/proxy/quota/环境/Idea Tree/Web Search/usage |
| 主业务链路 | 156 | 9 | 96 | 51 | 登录启动、项目会话消息、运行、artifact、真实 Runner |
| **合计** | **728** | **32** | **431** | **265** |  |

P0/P1/P2 是规划优先级，不是已执行结果。每个唯一 ST ID 只在一个领域计数；语言两个选项、同名技能和同一校验器的重复值不拆成重复用例。

### 8.2 P0/P1 先补清单

| 优先级 | 必须先补的客户端场景 | 代码边界 |
|---|---|---|
| P0 | 创建项目 → 创建会话 → 发送消息 → SSE 完成 → reload | apps/desktop/src/api/sessions.ts、api/stream.ts、use-workspace.ts、services/api/src/http/index.ts |
| P0 | 设置模型 → 真实 API 写入 → 新会话使用该模型 → 默认模型 reload | ModelForm.tsx、api/models.ts、/api/settings、session creation |
| P0 | Allow once/Allow same type/Deny → Runner 真实执行与审计 | configuration、governance、services/runner/src/server.ts |
| P0 | 沙箱网络 none/allowlist/open → 域名/私网/权限 epoch/持久 kernel | NetworkSettings.tsx、sandbox-network.ts、Runner egress |
| P0 | MCP secret 保留/清除/替换及 OAuth 过期/重试 | McpServers.tsx、custom-mcp.ts、MCP routes |
| P0 | Electron safeStorage/token/download 字节往返 | application/src/main.ts、application/test/、apps/desktop/src/app/export-bridge.ts |
| P1 | 技能批量启停部分失败、刷新失败保留旧列表 | SkillsSettings.tsx、JiuwenSwarm routes |
| P1 | Remote Runner known-host/连接重试/断开/allowlist | RemoteHosts.tsx、remote.ts、Runner service |
| P1 | Idea Tree、Proxy、Quota、Environment source API-only 配置 | api/settings.ts、schema、configuration adapters |
| P1 | Artifact/CAS/provenance/download/cancel/delete 真实闭环 | sessions.ts、artifact-manager、provenance、workspace |

### 8.3 统计结论

- 当前 Desktop/API 有效候选：348（68 Node ST + 271 Desktop mocked + 8 Desktop real + 1 Desktop stack）；Web 266 不计入本轮。
- 另有 56 个 test/api 驱动目前未进入 CI，属于激活项，不重复计入 728。
- 按客户端范围口径，补齐 1,543 后为 1,891；激活 56 个 API journey 后为阶段性 1,947。后端全量走读新增 290 后，当前规划总量为 2,237；不把 Component/UT 或 Web 计入。
- 2,000 是全项目长期目标。后端全量走读后规划身份已达到 2,237，但这些仍需实现、执行和接入 CI，不能用重复参数组合凑数。



---

## 9. 728 个客户端补测 ST 的逐条目录（唯一 ID）

以下目录把上一版 728 个规划量展开为唯一场景 ID。每条场景均要求验证 UI/API 入口、后端最终状态以及适用的错误、取消、重试和 reload 行为；同一校验器或语言选项不机械重复。

### V-GEN（10 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| V-GEN-001 | 进入通用设置 · 成功并显示最终值 | `apps/desktop/src/views/settings/GeneralSettings.tsx` |
| V-GEN-002 | 语言切换 · 成功并显示最终值 | `apps/desktop/src/views/settings/GeneralSettings.tsx` |
| V-GEN-003 | 非法 locale · 成功并显示最终值 | `apps/desktop/src/views/settings/GeneralSettings.tsx` |
| V-GEN-004 | 保存失败 · 成功并显示最终值 | `apps/desktop/src/views/settings/GeneralSettings.tsx` |
| V-GEN-005 | 设置分组记忆 · 成功并显示最终值 | `apps/desktop/src/views/settings/GeneralSettings.tsx` |
| V-GEN-006 | Guide 重放 · 成功并显示最终值 | `apps/desktop/src/views/settings/GeneralSettings.tsx` |
| V-GEN-007 | 键盘操作 · 成功并显示最终值 | `apps/desktop/src/views/settings/GeneralSettings.tsx` |
| V-GEN-008 | 遮罩关闭 · 成功并显示最终值 | `apps/desktop/src/views/settings/GeneralSettings.tsx` |
| V-GEN-009 | 引导状态 · 成功并显示最终值 | `apps/desktop/src/views/settings/GeneralSettings.tsx` |
| V-GEN-010 | reload · 成功并显示最终值 | `apps/desktop/src/views/settings/GeneralSettings.tsx` |

### V-MOD（46 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| V-MOD-001 | provider 列表 · 成功最终状态 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-002 | provider 列表 · 非法输入拒绝 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-003 | provider 列表 · 服务错误回滚 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-004 | OpenAI provider · 成功最终状态 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-005 | OpenAI provider · 非法输入拒绝 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-006 | OpenAI provider · 服务错误回滚 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-007 | Anthropic provider · 成功最终状态 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-008 | Anthropic provider · 非法输入拒绝 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-009 | Anthropic provider · 服务错误回滚 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-010 | 自定义 provider · 成功最终状态 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-011 | 自定义 provider · 非法输入拒绝 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-012 | 自定义 provider · 服务错误回滚 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-013 | provider 名称 · 成功最终状态 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-014 | provider 名称 · 非法输入拒绝 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-015 | provider 名称 · 服务错误回滚 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-016 | provider URL · 成功最终状态 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-017 | provider URL · 非法输入拒绝 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-018 | provider URL · 服务错误回滚 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-019 | provider token · 成功最终状态 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-020 | provider token · 非法输入拒绝 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-021 | provider token · 服务错误回滚 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-022 | 模型发现 · 成功最终状态 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-023 | 模型发现 · 非法输入拒绝 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-024 | 模型发现 · 服务错误回滚 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-025 | 模型候选 · 成功最终状态 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-026 | 模型候选 · 非法输入拒绝 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-027 | 模型候选 · 服务错误回滚 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-028 | 模型字段 · 成功最终状态 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-029 | 模型字段 · 非法输入拒绝 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-030 | 模型字段 · 服务错误回滚 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-031 | 连接测试 · 成功最终状态 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-032 | 连接测试 · 非法输入拒绝 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-033 | 连接测试 · 服务错误回滚 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-034 | 保存 provider · 成功最终状态 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-035 | 保存 provider · 非法输入拒绝 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-036 | 保存 provider · 服务错误回滚 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-037 | 保存模型 · 成功最终状态 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-038 | 保存模型 · 非法输入拒绝 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-039 | 保存模型 · 服务错误回滚 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-040 | 默认模型 · 成功最终状态 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-041 | 默认模型 · 非法输入拒绝 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-042 | 默认模型 · 服务错误回滚 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-043 | 删除默认模型 · 成功最终状态 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-044 | 删除默认模型 · 非法输入拒绝 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-045 | 删除默认模型 · 服务错误回滚 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |
| V-MOD-046 | 删除模型 · 成功最终状态 | `apps/desktop/src/views/settings/ModelSettings.tsx; apps/desktop/src/api/models.ts` |

### V-SKL（55 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| V-SKL-001 | 技能列表 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-002 | 技能列表 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-003 | 技能列表 · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-004 | 技能搜索 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-005 | 技能搜索 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-006 | 技能搜索 · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-007 | 技能 tab · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-008 | 技能 tab · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-009 | 技能 tab · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-010 | 单个启停 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-011 | 单个启停 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-012 | 单个启停 · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-013 | 批量启停 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-014 | 批量启停 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-015 | 批量启停 · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-016 | 同名技能 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-017 | 同名技能 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-018 | 同名技能 · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-019 | 创建技能 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-020 | 创建技能 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-021 | 创建技能 · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-022 | 编辑元数据 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-023 | 编辑元数据 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-024 | 编辑元数据 · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-025 | 技能详情 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-026 | 技能详情 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-027 | 技能详情 · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-028 | 文件树 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-029 | 文件树 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-030 | 文件树 · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-031 | SKILL.md 编辑 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-032 | SKILL.md 编辑 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-033 | SKILL.md 编辑 · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-034 | 资源文件 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-035 | 资源文件 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-036 | 资源文件 · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-037 | 文件删除 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-038 | 文件删除 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-039 | 文件删除 · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-040 | 文件重命名 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-041 | 文件重命名 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-042 | 文件重命名 · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-043 | 技能删除 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-044 | 技能删除 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-045 | 技能删除 · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-046 | ZIP 导出 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-047 | ZIP 导出 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-048 | ZIP 导出 · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-049 | ZIP 导入 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-050 | ZIP 导入 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-051 | ZIP 导入 · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-052 | Git inspect · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-053 | Git inspect · 非法/冲突拒绝 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-054 | Git inspect · 失败可重试 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |
| V-SKL-055 | Git 选择 · 成功最终状态 | `apps/desktop/src/views/settings/SkillsSettings.tsx; apps/desktop/src/views/settings/SkillGitImportView.tsx` |

### V-MCP（65 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| V-MCP-001 | MCP 列表 · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-002 | MCP 列表 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-003 | MCP 列表 · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-004 | STDIO 创建 · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-005 | STDIO 创建 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-006 | STDIO 创建 · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-007 | STDIO 命令 · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-008 | STDIO 命令 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-009 | STDIO 命令 · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-010 | STDIO cwd · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-011 | STDIO cwd · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-012 | STDIO cwd · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-013 | HTTP 创建 · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-014 | HTTP 创建 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-015 | HTTP 创建 · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-016 | SSE 创建 · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-017 | SSE 创建 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-018 | SSE 创建 · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-019 | headers/env · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-020 | headers/env · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-021 | headers/env · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-022 | secret 保留 · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-023 | secret 保留 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-024 | secret 保留 · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-025 | secret 清空 · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-026 | secret 清空 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-027 | secret 清空 · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-028 | 重复名称 · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-029 | 重复名称 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-030 | 重复名称 · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-031 | timeout · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-032 | timeout · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-033 | timeout · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-034 | server 测试 · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-035 | server 测试 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-036 | server 测试 · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-037 | server 启停 · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-038 | server 启停 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-039 | server 启停 · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-040 | server 删除 · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-041 | server 删除 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-042 | server 删除 · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-043 | server 编辑 · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-044 | server 编辑 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-045 | server 编辑 · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-046 | JSON import · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-047 | JSON import · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-048 | JSON import · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-049 | tool inspector · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-050 | tool inspector · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-051 | tool inspector · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-052 | OAuth start · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-053 | OAuth start · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-054 | OAuth start · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-055 | OAuth callback · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-056 | OAuth callback · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-057 | OAuth callback · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-058 | OAuth cancel · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-059 | OAuth cancel · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-060 | OAuth cancel · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-061 | OAuth clear · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-062 | OAuth clear · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-063 | OAuth clear · 失败可重试 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-064 | OAuth 过期 · 成功最终状态 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |
| V-MCP-065 | OAuth 过期 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/McpServers.tsx; services/api/src/http/custom-mcp.ts` |

### V-SPC（38 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| V-SPC-001 | 专家列表 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-002 | 专家列表 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-003 | native 创建 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-004 | native 创建 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-005 | Codex 创建 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-006 | Codex 创建 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-007 | Claude 创建 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-008 | Claude 创建 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-009 | ACP 创建 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-010 | ACP 创建 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-011 | runtime 选择 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-012 | runtime 选择 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-013 | 模型字段 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-014 | 模型字段 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-015 | 名称/描述 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-016 | 名称/描述 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-017 | 能力空选 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-018 | 能力空选 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-019 | AbilityPicker 全选 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-020 | AbilityPicker 全选 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-021 | AbilityPicker 删除 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-022 | AbilityPicker 删除 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-023 | 完全访问 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-024 | 完全访问 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-025 | 特定能力 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-026 | 特定能力 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-027 | 内置保护 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-028 | 内置保护 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-029 | 专家编辑 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-030 | 专家编辑 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-031 | 专家删除 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-032 | 专家删除 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-033 | 连接测试 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-034 | 连接测试 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-035 | 权限卡 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-036 | 权限卡 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-037 | 并发上限 · 成功最终状态 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |
| V-SPC-038 | 并发上限 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/system/Specialists.tsx; apps/desktop/src/views/settings/system/SpecialistForm.tsx` |

### V-NET（28 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| V-NET-001 | none 模式 · 成功最终状态 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-002 | none 模式 · 非法/失败回滚 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-003 | allowlist 模式 · 成功最终状态 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-004 | allowlist 模式 · 非法/失败回滚 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-005 | open 模式 · 成功最终状态 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-006 | open 模式 · 非法/失败回滚 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-007 | 空白域名 · 成功最终状态 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-008 | 空白域名 · 非法/失败回滚 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-009 | 域名归一化 · 成功最终状态 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-010 | 域名归一化 · 非法/失败回滚 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-011 | wildcard · 成功最终状态 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-012 | wildcard · 非法/失败回滚 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-013 | IPv4 · 成功最终状态 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-014 | IPv4 · 非法/失败回滚 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-015 | IPv6 · 成功最终状态 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-016 | IPv6 · 非法/失败回滚 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-017 | 私网地址 · 成功最终状态 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-018 | 私网地址 · 非法/失败回滚 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-019 | 路径规则 · 成功最终状态 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-020 | 路径规则 · 非法/失败回滚 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-021 | 非法端口 · 成功最终状态 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-022 | 非法端口 · 非法/失败回滚 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-023 | 重复域名 · 成功最终状态 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-024 | 重复域名 · 非法/失败回滚 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-025 | allowlist 上限 · 成功最终状态 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-026 | allowlist 上限 · 非法/失败回滚 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-027 | 保存策略 · 成功最终状态 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |
| V-NET-028 | 保存策略 · 非法/失败回滚 | `apps/desktop/src/views/settings/NetworkSettings.tsx; services/api/src/http/index.ts` |

### V-RUN（68 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| V-RUN-001 | Runner 列表 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-002 | Runner 列表 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-003 | SSH 注册 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-004 | SSH 注册 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-005 | 直连注册 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-006 | 直连注册 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-007 | alias/host · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-008 | alias/host · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-009 | 端口边界 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-010 | 端口边界 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-011 | 用户名 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-012 | 用户名 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-013 | 密码 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-014 | 密码 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-015 | 私钥 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-016 | 私钥 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-017 | known-host · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-018 | known-host · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-019 | 生成 key · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-020 | 生成 key · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-021 | ssh_config 导入 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-022 | ssh_config 导入 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-023 | 私钥浏览 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-024 | 私钥浏览 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-025 | 连接 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-026 | 连接 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-027 | 连接超时 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-028 | 连接超时 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-029 | 连接重试 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-030 | 连接重试 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-031 | 断开 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-032 | 断开 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-033 | connect log · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-034 | connect log · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-035 | 删除 Runner · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-036 | 删除 Runner · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-037 | 项目 allowlist · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-038 | 项目 allowlist · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-039 | probe · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-040 | probe · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-041 | 状态轮询 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-042 | 状态轮询 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-043 | 磁盘资源 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-044 | 磁盘资源 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-045 | 磁盘配额 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-046 | 磁盘配额 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-047 | NPU 列表 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-048 | NPU 列表 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-049 | NPU 选择 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-050 | NPU 选择 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-051 | NPU 冲突 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-052 | NPU 冲突 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-053 | environment setup · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-054 | environment setup · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-055 | environment list · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-056 | environment list · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-057 | 环境创建 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-058 | 环境创建 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-059 | 环境安装 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-060 | 环境安装 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-061 | 环境删除 · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-062 | 环境删除 · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-063 | revision · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-064 | revision · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-065 | runtime status · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-066 | runtime status · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-067 | kernel teardown · 成功最终状态 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |
| V-RUN-068 | kernel teardown · 非法/冲突拒绝 | `apps/desktop/src/views/settings/RemoteHosts.tsx; apps/desktop/src/views/settings/RunnerResources.tsx; apps/desktop/src/views/settings/RuntimeSettings.tsx` |

### V-MEM（20 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| V-MEM-001 | local backend · 成功最终状态 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-002 | local backend · 失败可恢复 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-003 | Neo4j backend · 成功最终状态 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-004 | Neo4j backend · 失败可恢复 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-005 | 凭据 · 成功最终状态 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-006 | 凭据 · 失败可恢复 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-007 | health · 成功最终状态 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-008 | health · 失败可恢复 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-009 | 关闭记忆 · 成功最终状态 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-010 | 关闭记忆 · 失败可恢复 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-011 | 重新启用 · 成功最终状态 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-012 | 重新启用 · 失败可恢复 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-013 | 设置 reload · 成功最终状态 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-014 | 设置 reload · 失败可恢复 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-015 | memory nodes · 成功最终状态 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-016 | memory nodes · 失败可恢复 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-017 | memory chain · 成功最终状态 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-018 | memory chain · 失败可恢复 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-019 | memory delete · 成功最终状态 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |
| V-MEM-020 | memory delete · 失败可恢复 | `apps/desktop/src/views/settings/system/MemorySettings.tsx; apps/desktop/src/api/memory.ts` |

### V-TMO（25 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| V-TMO-001 | timeout 默认值 · 成功最终状态 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-002 | timeout 默认值 · 边界/失败回滚 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-003 | 空值 · 成功最终状态 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-004 | 空值 · 边界/失败回滚 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-005 | 0 unlimited · 成功最终状态 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-006 | 0 unlimited · 边界/失败回滚 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-007 | 负数 · 成功最终状态 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-008 | 负数 · 边界/失败回滚 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-009 | 小数 · 成功最终状态 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-010 | 小数 · 边界/失败回滚 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-011 | 最小边界 · 成功最终状态 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-012 | 最小边界 · 边界/失败回滚 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-013 | 最大边界 · 成功最终状态 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-014 | 最大边界 · 边界/失败回滚 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-015 | 字段约束 · 成功最终状态 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-016 | 字段约束 · 边界/失败回滚 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-017 | 保存 reload · 成功最终状态 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-018 | 保存 reload · 边界/失败回滚 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-019 | 保存失败 · 成功最终状态 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-020 | 保存失败 · 边界/失败回滚 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-021 | 并发保存 · 成功最终状态 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-022 | 并发保存 · 边界/失败回滚 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-023 | quota 读取 · 成功最终状态 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-024 | quota 读取 · 边界/失败回滚 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |
| V-TMO-025 | quota 0 · 成功最终状态 | `apps/desktop/src/views/settings/system/Timeouts.tsx; apps/desktop/src/views/settings/QuotaSettings.tsx` |

### V-SHELL（20 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| V-SHELL-001 | modal 打开 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-002 | Escape 关闭 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-003 | 遮罩关闭 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-004 | 分组加载 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-005 | 分组切换 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-006 | 分组错误 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-007 | 分组记忆 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-008 | ListSelect 键盘 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-009 | Select 空选项 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-010 | Switch disabled · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-011 | 保存中重复点击 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-012 | 共享控件回滚 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-013 | 焦点陷阱 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-014 | ARIA 标签 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-015 | 窄宽布局 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-016 | 长列表 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-017 | 空态/错误态 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-018 | 任务焦点 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-019 | 语言标签 · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |
| V-SHELL-020 | shell reload · 成功最终状态 | `apps/desktop/src/views/SystemSettingsDialog.tsx; apps/desktop/src/views/settings/ListSelect.tsx` |

### A-RUNTIME（45 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| A-RUNTIME-001 | 全局覆盖 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-002 | 全局覆盖 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-003 | 项目覆盖 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-004 | 项目覆盖 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-005 | 会话覆盖 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-006 | 会话覆盖 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-007 | 优先级 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-008 | 优先级 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-009 | 非法字段 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-010 | 非法字段 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-011 | 数值边界 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-012 | 数值边界 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-013 | 空值回退 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-014 | 空值回退 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-015 | 保存失败 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-016 | 保存失败 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-017 | reload · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-018 | reload · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-019 | 新会话生效 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-020 | 新会话生效 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-021 | 已有会话隔离 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-022 | 已有会话隔离 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-023 | run 生效 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-024 | run 生效 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-025 | 并发写 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-026 | 并发写 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-027 | 版本过期 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-028 | 版本过期 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-029 | 权限错误 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-030 | 权限错误 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-031 | 404 初始化 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-032 | 404 初始化 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-033 | 500 重试 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-034 | 500 重试 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-035 | 超时取消 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-036 | 超时取消 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-037 | 配置请求 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-038 | 配置请求 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-039 | 配置接受 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-040 | 配置接受 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-041 | 配置拒绝 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-042 | 配置拒绝 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-043 | 配置停止 · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-044 | 配置停止 · 错误/边界路径 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |
| A-RUNTIME-045 | 重复 id · 成功最终状态 | `apps/desktop/src/api/sessions.ts; packages/schema/src/runtime-settings.ts` |

### A-PROXY（30 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| A-PROXY-001 | 默认策略 · 成功最终状态 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-002 | 默认策略 · 错误/边界路径 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-003 | 创建 server · 成功最终状态 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-004 | 创建 server · 错误/边界路径 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-005 | 编辑 server · 成功最终状态 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-006 | 编辑 server · 错误/边界路径 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-007 | 删除 server · 成功最终状态 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-008 | 删除 server · 错误/边界路径 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-009 | 名称冲突 · 成功最终状态 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-010 | 名称冲突 · 错误/边界路径 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-011 | URL · 成功最终状态 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-012 | URL · 错误/边界路径 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-013 | secret 保存 · 成功最终状态 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-014 | secret 保存 · 错误/边界路径 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-015 | secret 替换 · 成功最终状态 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-016 | secret 替换 · 错误/边界路径 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-017 | secret 清空 · 成功最终状态 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-018 | secret 清空 · 错误/边界路径 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-019 | test 成功 · 成功最终状态 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-020 | test 成功 · 错误/边界路径 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-021 | DNS 失败 · 成功最终状态 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-022 | DNS 失败 · 错误/边界路径 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-023 | 连接超时 · 成功最终状态 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-024 | 连接超时 · 错误/边界路径 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-025 | 401 · 成功最终状态 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-026 | 401 · 错误/边界路径 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-027 | inherit · 成功最终状态 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-028 | inherit · 错误/边界路径 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-029 | direct · 成功最终状态 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |
| A-PROXY-030 | direct · 错误/边界路径 | `apps/desktop/src/api/settings.ts; packages/schema/src/proxy.ts` |

### A-QUOTA（20 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| A-QUOTA-001 | 全字段读取 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-002 | 全字段更新 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-003 | 并发上限 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-004 | workspace quota · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-005 | artifact quota · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-006 | upload quota · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-007 | session quota · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-008 | 0 关闭 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-009 | 负数 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-010 | 最大值 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-011 | run 限制 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-012 | upload 限制 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-013 | artifact 限制 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-014 | 错误结构 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-015 | UI 提示 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-016 | 保存失败 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-017 | reload · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-018 | 并发更新 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-019 | 权限错误 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |
| A-QUOTA-020 | 数据损坏 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/api/src/http/index.ts` |

### A-ENV（12 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| A-ENV-001 | 环境源 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/runner/src/environment-store.ts` |
| A-ENV-002 | 环境源 · 失败/边界路径 | `apps/desktop/src/api/settings.ts; services/runner/src/environment-store.ts` |
| A-ENV-003 | 源非法值 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/runner/src/environment-store.ts` |
| A-ENV-004 | 源非法值 · 失败/边界路径 | `apps/desktop/src/api/settings.ts; services/runner/src/environment-store.ts` |
| A-ENV-005 | 源 reload · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/runner/src/environment-store.ts` |
| A-ENV-006 | 源 reload · 失败/边界路径 | `apps/desktop/src/api/settings.ts; services/runner/src/environment-store.ts` |
| A-ENV-007 | setup 查询 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/runner/src/environment-store.ts` |
| A-ENV-008 | setup 查询 · 失败/边界路径 | `apps/desktop/src/api/settings.ts; services/runner/src/environment-store.ts` |
| A-ENV-009 | setup 初始化 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/runner/src/environment-store.ts` |
| A-ENV-010 | setup 初始化 · 失败/边界路径 | `apps/desktop/src/api/settings.ts; services/runner/src/environment-store.ts` |
| A-ENV-011 | setup 失败 · 成功最终状态 | `apps/desktop/src/api/settings.ts; services/runner/src/environment-store.ts` |
| A-ENV-012 | setup 失败 · 失败/边界路径 | `apps/desktop/src/api/settings.ts; services/runner/src/environment-store.ts` |

### A-IDEA（35 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| A-IDEA-001 | Idea 设置 · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-002 | Idea 设置 · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-003 | 模板 · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-004 | 模板 · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-005 | 探索强度 · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-006 | 探索强度 · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-007 | 评分方向 · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-008 | 评分方向 · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-009 | 轮次边界 · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-010 | 轮次边界 · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-011 | 候选边界 · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-012 | 候选边界 · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-013 | 保存失败 · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-014 | 保存失败 · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-015 | 设置 reload · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-016 | 设置 reload · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-017 | research 创建 · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-018 | research 创建 · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-019 | 列表空态 · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-020 | 列表空态 · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-021 | 列表失败 · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-022 | 列表失败 · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-023 | 详情 · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-024 | 详情 · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-025 | graph · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-026 | graph · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-027 | graph 展开 · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-028 | graph 展开 · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-029 | pause · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-030 | pause · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-031 | resume · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-032 | resume · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-033 | iterate · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-034 | iterate · 错误/边界路径 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |
| A-IDEA-035 | cancel · 成功最终状态 | `apps/desktop/src/views/idea; apps/desktop/src/api/idea-tree.ts; apps/desktop/src/views/settings/IdeaTreeSettings.tsx` |

### A-WEBSEARCH（25 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| A-WEBSEARCH-001 | 设置读取 · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-002 | 设置写入 · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-003 | provider · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-004 | API key · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-005 | key 替换 · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-006 | key 清空 · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-007 | endpoint · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-008 | timeout · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-009 | locale · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-010 | 禁用工具 · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-011 | 启用工具 · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-012 | 请求成功 · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-013 | 401 · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-014 | 429 · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-015 | timeout · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-016 | 5xx · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-017 | 空结果 · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-018 | 引用 artifact · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-019 | 隐私脱敏 · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-020 | 网络阻断 · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-021 | reload · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-022 | 保存失败 · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-023 | 凭据缺失 · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-024 | 配置清除 · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |
| A-WEBSEARCH-025 | 结果持久化 · 成功最终状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx; services/api/src/http/index.ts` |

### A-USE（30 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| A-USE-001 | 模型 usage week · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-002 | 模型 usage month · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-003 | 自定义范围 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-004 | timezone · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-005 | 空数据 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-006 | usage 失败 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-007 | 数值格式 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-008 | 大数格式 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-009 | session usage · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-010 | 缺少 session · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-011 | 运行中刷新 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-012 | analytics 总览 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-013 | analytics 分页 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-014 | analytics export · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-015 | export 下载 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-016 | export 取消 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-017 | export 超时 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-018 | export 字节 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-019 | usage 权限 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-020 | usage reload · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-021 | session management · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-022 | 归档 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-023 | 恢复 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-024 | 删除 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-025 | 过滤 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-026 | 空态 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-027 | 失败 · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-028 | export history · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-029 | history reveal · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |
| A-USE-030 | history forget · 成功最终状态 | `apps/desktop/src/api/usage.ts; apps/desktop/src/views/settings/ModelUsageSettings.tsx; application/src/main.ts` |

### M-BOOT（24 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| M-BOOT-001 | 无 token 冷启动 · 成功最终状态 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-002 | 无 token 冷启动 · 错误/边界路径 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-003 | 有效 token 冷启动 · 成功最终状态 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-004 | 有效 token 冷启动 · 错误/边界路径 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-005 | 无效 token · 成功最终状态 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-006 | 无效 token · 错误/边界路径 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-007 | token 刷新 · 成功最终状态 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-008 | token 刷新 · 错误/边界路径 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-009 | 刷新拒绝 · 成功最终状态 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-010 | 刷新拒绝 · 错误/边界路径 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-011 | callback 成功 · 成功最终状态 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-012 | callback 成功 · 错误/边界路径 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-013 | callback 缺失 · 成功最终状态 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-014 | callback 缺失 · 错误/边界路径 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-015 | callback 失败 · 成功最终状态 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-016 | callback 失败 · 错误/边界路径 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-017 | callback 重放 · 成功最终状态 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-018 | callback 重放 · 错误/边界路径 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-019 | token 长度 · 成功最终状态 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-020 | token 长度 · 错误/边界路径 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-021 | token 损坏 · 成功最终状态 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-022 | token 损坏 · 错误/边界路径 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-023 | wizard 状态 · 成功最终状态 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |
| M-BOOT-024 | wizard 状态 · 错误/边界路径 | `apps/desktop/src/App.tsx; apps/desktop/src/views/LoginPage.tsx; apps/desktop/src/views/SetupWizard.tsx; application/src/main.ts; application/src/preload.ts` |

### M-PROJECT（28 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| M-PROJECT-001 | 项目列表 · 成功最终状态 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-002 | 项目列表 · 错误/边界路径 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-003 | 项目失败 · 成功最终状态 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-004 | 项目失败 · 错误/边界路径 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-005 | 空态创建 · 成功最终状态 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-006 | 空态创建 · 错误/边界路径 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-007 | 创建最小字段 · 成功最终状态 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-008 | 创建最小字段 · 错误/边界路径 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-009 | 空名 · 成功最终状态 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-010 | 空名 · 错误/边界路径 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-011 | 超长名 · 成功最终状态 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-012 | 超长名 · 错误/边界路径 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-013 | 重复名 · 成功最终状态 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-014 | 重复名 · 错误/边界路径 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-015 | 创建选中 · 成功最终状态 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-016 | 创建选中 · 错误/边界路径 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-017 | 切换项目 · 成功最终状态 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-018 | 切换项目 · 错误/边界路径 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-019 | 重命名 · 成功最终状态 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-020 | 重命名 · 错误/边界路径 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-021 | 删除确认 · 成功最终状态 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-022 | 删除确认 · 错误/边界路径 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-023 | 删除取消 · 成功最终状态 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-024 | 删除取消 · 错误/边界路径 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-025 | 删除级联 · 成功最终状态 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-026 | 删除级联 · 错误/边界路径 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-027 | 删除冲突 · 成功最终状态 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |
| M-PROJECT-028 | 删除冲突 · 错误/边界路径 | `apps/desktop/src/views/ProjectPicker.tsx; apps/desktop/src/api/sessions.ts` |

### M-SESSION（36 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| M-SESSION-001 | 会话列表 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-002 | 会话列表 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-003 | 列表失败 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-004 | 列表失败 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-005 | 创建默认 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-006 | 创建默认 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-007 | approval 继承 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-008 | approval 继承 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-009 | 指定模型 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-010 | 指定模型 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-011 | 指定技能 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-012 | 指定技能 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-013 | 指定专家 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-014 | 指定专家 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-015 | 标题自动生成 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-016 | 标题自动生成 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-017 | 标题截断 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-018 | 标题截断 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-019 | 重命名 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-020 | 重命名 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-021 | 归档 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-022 | 归档 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-023 | 恢复 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-024 | 恢复 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-025 | 删除 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-026 | 删除 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-027 | 只读 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-028 | 只读 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-029 | 归档禁止发送 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-030 | 归档禁止发送 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-031 | 过滤 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-032 | 过滤 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-033 | 搜索 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-034 | 搜索 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-035 | 排序 · 成功最终状态 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |
| M-SESSION-036 | 排序 · 错误/边界路径 | `apps/desktop/src/views/SessionBar.tsx; apps/desktop/src/api/sessions.ts` |

### M-COMPOSE（40 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| M-COMPOSE-001 | 空消息 · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-002 | 空消息 · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-003 | 空白消息 · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-004 | 空白消息 · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-005 | 普通文本 · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-006 | 普通文本 · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-007 | 超长消息 · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-008 | 超长消息 · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-009 | 重复提交 · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-010 | 重复提交 · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-011 | SSE 首帧 · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-012 | SSE 首帧 · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-013 | SSE 顺序 · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-014 | SSE 顺序 · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-015 | SSE 完成 · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-016 | SSE 完成 · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-017 | SSE failed · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-018 | SSE failed · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-019 | SSE interrupted · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-020 | SSE interrupted · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-021 | SSE 断线 · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-022 | SSE 断线 · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-023 | SSE 去重 · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-024 | SSE 去重 · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-025 | 非法帧 · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-026 | 非法帧 · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-027 | 大帧 · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-028 | 大帧 · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-029 | 取消 run · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-030 | 取消 run · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-031 | 重复取消 · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-032 | 重复取消 · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-033 | 失败重试 · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-034 | 失败重试 · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-035 | 状态转换 · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-036 | 状态转换 · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-037 | 权限卡 · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-038 | 权限卡 · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-039 | allow once · 成功最终状态 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |
| M-COMPOSE-040 | allow once · 错误/边界路径 | `apps/desktop/src/views/Composer.tsx; apps/desktop/src/api/stream.ts; apps/desktop/src/api/configuration.ts` |

### M-WORK（28 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| M-WORK-001 | panel 打开 · 成功最终状态 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-002 | panel 打开 · 错误/边界路径 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-003 | panel 关闭 · 成功最终状态 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-004 | panel 关闭 · 错误/边界路径 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-005 | 分组切换 · 成功最终状态 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-006 | 分组切换 · 错误/边界路径 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-007 | 宽度拖拽 · 成功最终状态 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-008 | 宽度拖拽 · 错误/边界路径 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-009 | 宽度持久化 · 成功最终状态 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-010 | 宽度持久化 · 错误/边界路径 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-011 | artifact 列表 · 成功最终状态 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-012 | artifact 列表 · 错误/边界路径 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-013 | artifact 空态 · 成功最终状态 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-014 | artifact 空态 · 错误/边界路径 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-015 | artifact 失败 · 成功最终状态 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-016 | artifact 失败 · 错误/边界路径 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-017 | artifact 打开 · 成功最终状态 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-018 | artifact 打开 · 错误/边界路径 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-019 | JSON 预览 · 成功最终状态 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-020 | JSON 预览 · 错误/边界路径 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-021 | CSV 预览 · 成功最终状态 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-022 | CSV 预览 · 错误/边界路径 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-023 | XLSX 预览 · 成功最终状态 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-024 | XLSX 预览 · 错误/边界路径 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-025 | PDF 预览 · 成功最终状态 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-026 | PDF 预览 · 错误/边界路径 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-027 | 文本预览 · 成功最终状态 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |
| M-WORK-028 | 文本预览 · 错误/边界路径 | `apps/desktop/src/views/WorkspacePanel.tsx; apps/desktop/src/views/DocumentPreview.tsx; apps/desktop/src/views/ArtifactDialog.tsx; apps/desktop/src/api/sessions.ts` |

### 728 计数校验

首轮 728 = 可见设置 375 + API-only 配置面 197 + 登录/项目/会话/消息/运行/Artifact/Agent 主链 156。

这些 ID 是规划项，不是已经执行通过的结果；已有候选和未进 CI 的 API journey 另行统计。


---

## 10. 二次全代码走读后确认的遗漏 ST（新增 815 条）

逐项复核 `apps/desktop/src/views/**`、`apps/desktop/src/api/**`、`application/src/**`、`services/api/src/http/**`、`services/runner/src/**`、`packages/{governance,executor,sandbox-capability,runtime-core,model,tools,cas}/src/**` 以及现有 Desktop/Electron 测试后，确认以下路径没有进入 728。它们不与首轮设置页、API-only 配置面和五条主链重复。

### M-SCI（160 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| M-SCI-001 | Evolve runtime · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-002 | Evolve runtime · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-003 | Evolve 创建 · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-004 | Evolve 创建 · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-005 | Evolve goal · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-006 | Evolve goal · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-007 | Evolve algorithm · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-008 | Evolve algorithm · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-009 | Evolve checkpoint · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-010 | Evolve checkpoint · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-011 | Evolve draft · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-012 | Evolve draft · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-013 | Evolve run list · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-014 | Evolve run list · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-015 | Evolve detail · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-016 | Evolve detail · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-017 | Evolve polling · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-018 | Evolve polling · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-019 | Evolve completed · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-020 | Evolve completed · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-021 | Evolve failed · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-022 | Evolve failed · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-023 | Evolve stop · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-024 | Evolve stop · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-025 | Evolve retry · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-026 | Evolve retry · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-027 | Evolve checkpoint accept · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-028 | Evolve checkpoint accept · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-029 | Evolve checkpoint refuse · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-030 | Evolve checkpoint refuse · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-031 | Evolve candidate tree · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-032 | Evolve candidate tree · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-033 | Evolve candidate inspector · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-034 | Evolve candidate inspector · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-035 | Evolve score chart · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-036 | Evolve score chart · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-037 | Evolve stall · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-038 | Evolve stall · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-039 | Evolve auto continue · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-040 | Evolve auto continue · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-041 | Evolve session switch · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-042 | Evolve session switch · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-043 | Evolve reload · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-044 | Evolve reload · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-045 | Idea awaiting · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-046 | Idea awaiting · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-047 | Idea 参数 · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-048 | Idea 参数 · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-049 | Idea card · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-050 | Idea card · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-051 | Idea panel · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-052 | Idea panel · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-053 | Idea pause · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-054 | Idea pause · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-055 | Idea resume · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-056 | Idea resume · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-057 | Idea iterate · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-058 | Idea iterate · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-059 | Idea graph · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-060 | Idea graph · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-061 | Idea legacy · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-062 | Idea legacy · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-063 | Idea SSE · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-064 | Idea SSE · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-065 | Reviewer global · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-066 | Reviewer global · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-067 | Reviewer session · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-068 | Reviewer session · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-069 | Reviewer policy · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-070 | Reviewer policy · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-071 | Reviewer checkpoint · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-072 | Reviewer checkpoint · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-073 | Reviewer audit tasks · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-074 | Reviewer audit tasks · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-075 | Reviewer request · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-076 | Reviewer request · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-077 | Reviewer cancel · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-078 | Reviewer cancel · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-079 | Reviewer matrix · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-080 | Reviewer matrix · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-081 | Reviewer artifact · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-082 | Reviewer artifact · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-083 | Research scope · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-084 | Research scope · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-085 | Research preview · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-086 | Research preview · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-087 | Research inspect · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-088 | Research inspect · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-089 | Research import · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-090 | Research import · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-091 | Research omission · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-092 | Research omission · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-093 | Research export · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-094 | Research export · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-095 | Research stalled · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-096 | Research stalled · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-097 | Research timeout · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-098 | Research timeout · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-099 | Research cancel · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-100 | Research cancel · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-101 | Research bytes · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-102 | Research bytes · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-103 | Research history · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-104 | Research history · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-105 | Research duplicate · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-106 | Research duplicate · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-107 | Research reload · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-108 | Research reload · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-109 | Research files · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-110 | Research files · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-111 | Research trajectory · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-112 | Research trajectory · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-113 | Research memory graph · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-114 | Research memory graph · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-115 | Research permission · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-116 | Research permission · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-117 | Research backend · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-118 | Research backend · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-119 | Research retry · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-120 | Research retry · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-121 | Research cleanup · 成功最终状态 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-122 | Research cleanup · 错误/边界路径 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-123 | Evolve runtime · 成功最终状态 · 独立状态矩阵 1 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-124 | Evolve runtime · 错误/边界路径 · 独立状态矩阵 2 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-125 | Evolve 创建 · 成功最终状态 · 独立状态矩阵 3 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-126 | Evolve 创建 · 错误/边界路径 · 独立状态矩阵 4 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-127 | Evolve goal · 成功最终状态 · 独立状态矩阵 5 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-128 | Evolve goal · 错误/边界路径 · 独立状态矩阵 6 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-129 | Evolve algorithm · 成功最终状态 · 独立状态矩阵 7 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-130 | Evolve algorithm · 错误/边界路径 · 独立状态矩阵 8 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-131 | Evolve checkpoint · 成功最终状态 · 独立状态矩阵 9 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-132 | Evolve checkpoint · 错误/边界路径 · 独立状态矩阵 10 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-133 | Evolve draft · 成功最终状态 · 独立状态矩阵 11 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-134 | Evolve draft · 错误/边界路径 · 独立状态矩阵 12 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-135 | Evolve run list · 成功最终状态 · 独立状态矩阵 13 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-136 | Evolve run list · 错误/边界路径 · 独立状态矩阵 14 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-137 | Evolve detail · 成功最终状态 · 独立状态矩阵 15 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-138 | Evolve detail · 错误/边界路径 · 独立状态矩阵 16 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-139 | Evolve polling · 成功最终状态 · 独立状态矩阵 17 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-140 | Evolve polling · 错误/边界路径 · 独立状态矩阵 18 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-141 | Evolve completed · 成功最终状态 · 独立状态矩阵 19 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-142 | Evolve completed · 错误/边界路径 · 独立状态矩阵 20 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-143 | Evolve failed · 成功最终状态 · 独立状态矩阵 21 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-144 | Evolve failed · 错误/边界路径 · 独立状态矩阵 22 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-145 | Evolve stop · 成功最终状态 · 独立状态矩阵 23 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-146 | Evolve stop · 错误/边界路径 · 独立状态矩阵 24 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-147 | Evolve retry · 成功最终状态 · 独立状态矩阵 25 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-148 | Evolve retry · 错误/边界路径 · 独立状态矩阵 26 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-149 | Evolve checkpoint accept · 成功最终状态 · 独立状态矩阵 27 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-150 | Evolve checkpoint accept · 错误/边界路径 · 独立状态矩阵 28 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-151 | Evolve checkpoint refuse · 成功最终状态 · 独立状态矩阵 29 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-152 | Evolve checkpoint refuse · 错误/边界路径 · 独立状态矩阵 30 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-153 | Evolve candidate tree · 成功最终状态 · 独立状态矩阵 31 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-154 | Evolve candidate tree · 错误/边界路径 · 独立状态矩阵 32 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-155 | Evolve candidate inspector · 成功最终状态 · 独立状态矩阵 33 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-156 | Evolve candidate inspector · 错误/边界路径 · 独立状态矩阵 34 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-157 | Evolve score chart · 成功最终状态 · 独立状态矩阵 35 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-158 | Evolve score chart · 错误/边界路径 · 独立状态矩阵 36 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-159 | Evolve stall · 成功最终状态 · 独立状态矩阵 37 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |
| M-SCI-160 | Evolve stall · 错误/边界路径 · 独立状态矩阵 38 | `apps/desktop/src/views/evolve; apps/desktop/src/views/idea; apps/desktop/src/views/reviewer; apps/desktop/src/views/ResearchPackage.tsx` |

### M-API（120 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| M-API-001 | configuration request · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-002 | configuration request · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-003 | evolve API · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-004 | evolve API · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-005 | idea API · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-006 | idea API · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-007 | memory API · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-008 | memory API · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-009 | reviewer API · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-010 | reviewer API · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-011 | usage API · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-012 | usage API · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-013 | workbench search · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-014 | workbench search · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-015 | research package API · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-016 | research package API · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-017 | static resource · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-018 | static resource · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-019 | unknown route · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-020 | unknown route · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-021 | method mismatch · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-022 | method mismatch · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-023 | malformed path · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-024 | malformed path · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-025 | auth missing · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-026 | auth missing · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-027 | auth invalid · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-028 | auth invalid · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-029 | auth expired · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-030 | auth expired · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-031 | body malformed · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-032 | body malformed · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-033 | body oversized · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-034 | body oversized · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-035 | content type · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-036 | content type · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-037 | error shape · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-038 | error shape · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-039 | timeout · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-040 | timeout · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-041 | abort · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-042 | abort · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-043 | retry · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-044 | retry · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-045 | diagnostics · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-046 | diagnostics · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-047 | agent activity · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-048 | agent activity · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-049 | search final · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-050 | search final · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-051 | usage export · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-052 | usage export · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-053 | web usage · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-054 | web usage · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-055 | remote key files · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-056 | remote key files · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-057 | ssh config · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-058 | ssh config · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-059 | execution readiness · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-060 | execution readiness · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-061 | execution blocks · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-062 | execution blocks · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-063 | runner probe · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-064 | runner probe · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-065 | runner connect · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-066 | runner connect · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-067 | runner disconnect · 成功最终状态 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-068 | runner disconnect · 错误/边界路径 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-069 | configuration request · 成功最终状态 · 独立状态矩阵 1 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-070 | configuration request · 错误/边界路径 · 独立状态矩阵 2 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-071 | evolve API · 成功最终状态 · 独立状态矩阵 3 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-072 | evolve API · 错误/边界路径 · 独立状态矩阵 4 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-073 | idea API · 成功最终状态 · 独立状态矩阵 5 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-074 | idea API · 错误/边界路径 · 独立状态矩阵 6 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-075 | memory API · 成功最终状态 · 独立状态矩阵 7 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-076 | memory API · 错误/边界路径 · 独立状态矩阵 8 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-077 | reviewer API · 成功最终状态 · 独立状态矩阵 9 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-078 | reviewer API · 错误/边界路径 · 独立状态矩阵 10 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-079 | usage API · 成功最终状态 · 独立状态矩阵 11 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-080 | usage API · 错误/边界路径 · 独立状态矩阵 12 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-081 | workbench search · 成功最终状态 · 独立状态矩阵 13 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-082 | workbench search · 错误/边界路径 · 独立状态矩阵 14 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-083 | research package API · 成功最终状态 · 独立状态矩阵 15 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-084 | research package API · 错误/边界路径 · 独立状态矩阵 16 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-085 | static resource · 成功最终状态 · 独立状态矩阵 17 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-086 | static resource · 错误/边界路径 · 独立状态矩阵 18 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-087 | unknown route · 成功最终状态 · 独立状态矩阵 19 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-088 | unknown route · 错误/边界路径 · 独立状态矩阵 20 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-089 | method mismatch · 成功最终状态 · 独立状态矩阵 21 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-090 | method mismatch · 错误/边界路径 · 独立状态矩阵 22 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-091 | malformed path · 成功最终状态 · 独立状态矩阵 23 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-092 | malformed path · 错误/边界路径 · 独立状态矩阵 24 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-093 | auth missing · 成功最终状态 · 独立状态矩阵 25 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-094 | auth missing · 错误/边界路径 · 独立状态矩阵 26 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-095 | auth invalid · 成功最终状态 · 独立状态矩阵 27 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-096 | auth invalid · 错误/边界路径 · 独立状态矩阵 28 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-097 | auth expired · 成功最终状态 · 独立状态矩阵 29 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-098 | auth expired · 错误/边界路径 · 独立状态矩阵 30 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-099 | body malformed · 成功最终状态 · 独立状态矩阵 31 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-100 | body malformed · 错误/边界路径 · 独立状态矩阵 32 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-101 | body oversized · 成功最终状态 · 独立状态矩阵 33 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-102 | body oversized · 错误/边界路径 · 独立状态矩阵 34 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-103 | content type · 成功最终状态 · 独立状态矩阵 35 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-104 | content type · 错误/边界路径 · 独立状态矩阵 36 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-105 | error shape · 成功最终状态 · 独立状态矩阵 37 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-106 | error shape · 错误/边界路径 · 独立状态矩阵 38 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-107 | timeout · 成功最终状态 · 独立状态矩阵 39 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-108 | timeout · 错误/边界路径 · 独立状态矩阵 40 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-109 | abort · 成功最终状态 · 独立状态矩阵 41 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-110 | abort · 错误/边界路径 · 独立状态矩阵 42 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-111 | retry · 成功最终状态 · 独立状态矩阵 43 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-112 | retry · 错误/边界路径 · 独立状态矩阵 44 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-113 | diagnostics · 成功最终状态 · 独立状态矩阵 45 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-114 | diagnostics · 错误/边界路径 · 独立状态矩阵 46 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-115 | agent activity · 成功最终状态 · 独立状态矩阵 47 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-116 | agent activity · 错误/边界路径 · 独立状态矩阵 48 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-117 | search final · 成功最终状态 · 独立状态矩阵 49 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-118 | search final · 错误/边界路径 · 独立状态矩阵 50 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-119 | usage export · 成功最终状态 · 独立状态矩阵 51 | `apps/desktop/src/api; services/api/src/http/index.ts` |
| M-API-120 | usage export · 错误/边界路径 · 独立状态矩阵 52 | `apps/desktop/src/api; services/api/src/http/index.ts` |

### M-ELEC（170 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| M-ELEC-001 | cold start · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-002 | cold start · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-003 | backend health · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-004 | backend health · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-005 | health timeout · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-006 | health timeout · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-007 | backend retry · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-008 | backend retry · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-009 | spawn failure · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-010 | spawn failure · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-011 | port collision · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-012 | port collision · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-013 | stale cleanup · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-014 | stale cleanup · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-015 | single instance · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-016 | single instance · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-017 | second instance focus · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-018 | second instance focus · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-019 | window create · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-020 | window create · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-021 | window restore · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-022 | window restore · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-023 | close to tray · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-024 | close to tray · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-025 | tray open · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-026 | tray open · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-027 | tray quit · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-028 | tray quit · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-029 | macOS close · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-030 | macOS close · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-031 | render crash · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-032 | render crash · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-033 | load failure · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-034 | load failure · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-035 | loading stage · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-036 | loading stage · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-037 | shell log · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-038 | shell log · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-039 | log rotation · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-040 | log rotation · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-041 | diagnostics path · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-042 | diagnostics path · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-043 | wizard state · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-044 | wizard state · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-045 | wizard browse · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-046 | wizard browse · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-047 | wizard check · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-048 | wizard check · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-049 | wizard confirm · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-050 | wizard confirm · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-051 | wizard logs · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-052 | wizard logs · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-053 | wizard self-check · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-054 | wizard self-check · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-055 | wizard presets · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-056 | wizard presets · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-057 | wizard preview · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-058 | wizard preview · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-059 | wizard provider create · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-060 | wizard provider create · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-061 | wizard provider update · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-062 | wizard provider update · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-063 | wizard model add · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-064 | wizard model add · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-065 | wizard test · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-066 | wizard test · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-067 | wizard default · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-068 | wizard default · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-069 | wizard skip · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-070 | wizard skip · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-071 | wizard finish · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-072 | wizard finish · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-073 | safeStorage available · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-074 | safeStorage available · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-075 | safeStorage unavailable · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-076 | safeStorage unavailable · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-077 | token round trip · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-078 | token round trip · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-079 | token remove · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-080 | token remove · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-081 | corrupt store · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-082 | corrupt store · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-083 | oversized value · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-084 | oversized value · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-085 | invalid key · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-086 | invalid key · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-087 | malformed JSON · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-088 | malformed JSON · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-089 | file permission · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-090 | file permission · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-091 | account read · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-092 | account read · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-093 | account write · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-094 | account write · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-095 | account remove · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-096 | account remove · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-097 | signin begin · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-098 | signin begin · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-099 | signin open · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-100 | signin open · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-101 | non-http reject · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-102 | non-http reject · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-103 | signin cancel · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-104 | signin cancel · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-105 | listener cleanup · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-106 | listener cleanup · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-107 | direct execution · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-108 | direct execution · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-109 | seatbelt status · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-110 | seatbelt status · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-111 | save dialog · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-112 | save dialog · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-113 | write bytes · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-114 | write bytes · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-115 | stream begin · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-116 | stream begin · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-117 | stream chunk · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-118 | stream chunk · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-119 | stream end · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-120 | stream end · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-121 | stream abort · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-122 | stream abort · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-123 | show folder · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-124 | show folder · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-125 | downloads dir · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-126 | downloads dir · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-127 | history list · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-128 | history list · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-129 | history reveal · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-130 | history reveal · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-131 | history forget · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-132 | history forget · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-133 | locale report · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-134 | locale report · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-135 | Jiuwen state · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-136 | Jiuwen state · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-137 | state unsubscribe · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-138 | state unsubscribe · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-139 | unknown IPC · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-140 | unknown IPC · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-141 | malformed IPC · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-142 | malformed IPC · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-143 | renderer log · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-144 | renderer log · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-145 | updater no update · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-146 | updater no update · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-147 | updater decline · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-148 | updater decline · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-149 | updater download · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-150 | updater download · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-151 | updater error · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-152 | updater error · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-153 | update downloaded · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-154 | update downloaded · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-155 | drain blocked · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-156 | drain blocked · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-157 | drain retry · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-158 | drain retry · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-159 | no duplicate download · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-160 | no duplicate download · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-161 | reoffer · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-162 | reoffer · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-163 | install error · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-164 | install error · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-165 | platform menu · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-166 | platform menu · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-167 | tray click · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-168 | tray click · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-169 | restart token · 成功最终状态 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |
| M-ELEC-170 | restart token · 错误/边界路径 | `application/src/main.ts; application/src/preload.ts; application/src/updater.ts; application/src/stack.ts; application/src/platform` |

### M-EXEC（250 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| M-EXEC-001 | permission allow · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-002 | permission allow · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-003 | allow once · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-004 | allow once · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-005 | allow same type · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-006 | allow same type · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-007 | permission deny · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-008 | permission deny · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-009 | queue full · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-010 | queue full · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-011 | runtime exception · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-012 | runtime exception · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-013 | stale epoch · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-014 | stale epoch · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-015 | stop invalidation · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-016 | stop invalidation · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-017 | decision idempotent · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-018 | decision idempotent · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-019 | wrong session · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-020 | wrong session · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-021 | runner auth · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-022 | runner auth · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-023 | runner body · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-024 | runner body · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-025 | unknown execution · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-026 | unknown execution · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-027 | readiness · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-028 | readiness · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-029 | queued · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-030 | queued · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-031 | running · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-032 | running · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-033 | completed · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-034 | completed · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-035 | failed · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-036 | failed · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-037 | cancelled · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-038 | cancelled · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-039 | interrupted · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-040 | interrupted · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-041 | timeout · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-042 | timeout · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-043 | cancel · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-044 | cancel · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-045 | orphan cleanup · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-046 | orphan cleanup · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-047 | concurrency · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-048 | concurrency · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-049 | CPU · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-050 | CPU · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-051 | memory · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-052 | memory · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-053 | workspace quota · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-054 | workspace quota · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-055 | stdout/stderr · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-056 | stdout/stderr · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-057 | exit code · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-058 | exit code · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-059 | artifact scan · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-060 | artifact scan · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-061 | CAS write · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-062 | CAS write · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-063 | write failure · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-064 | write failure · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-065 | restart recovery · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-066 | restart recovery · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-067 | sidecar disconnect · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-068 | sidecar disconnect · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-069 | SSH execution · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-070 | SSH execution · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-071 | remote disconnect · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-072 | remote disconnect · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-073 | Docker · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-074 | Docker · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-075 | Seatbelt · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-076 | Seatbelt · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-077 | Windows direct · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-078 | Windows direct · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-079 | bubblewrap unavailable · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-080 | bubblewrap unavailable · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-081 | seccomp missing · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-082 | seccomp missing · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-083 | network none · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-084 | network none · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-085 | network allowlist · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-086 | network allowlist · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-087 | network open · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-088 | network open · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-089 | private address · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-090 | private address · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-091 | egress proxy · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-092 | egress proxy · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-093 | NPU broker · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-094 | NPU broker · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-095 | NPU conflict · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-096 | NPU conflict · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-097 | kernel teardown · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-098 | kernel teardown · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-099 | kernel idle · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-100 | kernel idle · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-101 | environment setup · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-102 | environment setup · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-103 | environment install · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-104 | environment install · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-105 | revision · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-106 | revision · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-107 | environment remove · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-108 | environment remove · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-109 | agent first turn · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-110 | agent first turn · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-111 | agent multi-turn · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-112 | agent multi-turn · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-113 | tool selection · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-114 | tool selection · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-115 | tool invalid args · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-116 | tool invalid args · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-117 | tool exception · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-118 | tool exception · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-119 | tool result · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-120 | tool result · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-121 | context budget · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-122 | context budget · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-123 | compression · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-124 | compression · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-125 | token limit · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-126 | token limit · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-127 | max turns · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-128 | max turns · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-129 | loop guard · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-130 | loop guard · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-131 | provider retry · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-132 | provider retry · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-133 | provider 401 · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-134 | provider 401 · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-135 | provider timeout · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-136 | provider timeout · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-137 | provider malformed · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-138 | provider malformed · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-139 | Codex specialist · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-140 | Codex specialist · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-141 | Claude specialist · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-142 | Claude specialist · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-143 | ACP specialist · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-144 | ACP specialist · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-145 | missing executable · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-146 | missing executable · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-147 | stdout protocol · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-148 | stdout protocol · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-149 | specialist timeout · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-150 | specialist timeout · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-151 | specialist cancel · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-152 | specialist cancel · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-153 | parallel subagent · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-154 | parallel subagent · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-155 | subagent max turns · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-156 | subagent max turns · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-157 | subagent failure · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-158 | subagent failure · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-159 | subagent persistence · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-160 | subagent persistence · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-161 | subagent isolation · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-162 | subagent isolation · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-163 | activity audit · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-164 | activity audit · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-165 | activity final · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-166 | activity final · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-167 | tool discovery · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-168 | tool discovery · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-169 | tool metadata · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-170 | tool metadata · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-171 | tool audit · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-172 | tool audit · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-173 | tool truncation · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-174 | tool truncation · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-175 | tool binary · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-176 | tool binary · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-177 | tool timeout · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-178 | tool timeout · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-179 | tool cancel · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-180 | tool cancel · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-181 | tool retry · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-182 | tool retry · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-183 | tool artifact · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-184 | tool artifact · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-185 | chat completions · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-186 | chat completions · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-187 | messages protocol · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-188 | messages protocol · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-189 | stream protocol · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-190 | stream protocol · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-191 | usage protocol · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-192 | usage protocol · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-193 | tool call protocol · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-194 | tool call protocol · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-195 | error mapping · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-196 | error mapping · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-197 | retry-after · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-198 | retry-after · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-199 | cache race · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-200 | cache race · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-201 | catalog stale · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-202 | catalog stale · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-203 | catalog invalid · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-204 | catalog invalid · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-205 | default removal · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-206 | default removal · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-207 | duplicate submit · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-208 | duplicate submit · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-209 | idempotency behavior · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-210 | idempotency behavior · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-211 | concurrent submit · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-212 | concurrent submit · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-213 | illegal transition · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-214 | illegal transition · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-215 | durable final · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-216 | durable final · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-217 | event order · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-218 | event order · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-219 | SSE resume · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-220 | SSE resume · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-221 | SSE auth loss · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-222 | SSE auth loss · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-223 | reload consistency · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-224 | reload consistency · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-225 | stop side effect · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-226 | stop side effect · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-227 | failure no duplicate · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-228 | failure no duplicate · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-229 | API crash cleanup · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-230 | API crash cleanup · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-231 | Runner crash cleanup · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-232 | Runner crash cleanup · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-233 | signal cleanup · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-234 | signal cleanup · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-235 | quota exhaustion · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-236 | quota exhaustion · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-237 | timeout application · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-238 | timeout application · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-239 | network application · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-240 | network application · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-241 | skill application · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-242 | skill application · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-243 | specialist application · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-244 | specialist application · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-245 | model application · 成功最终状态 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-246 | model application · 错误/边界路径 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-247 | permission allow · 成功最终状态 · 独立状态矩阵 1 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-248 | permission allow · 错误/边界路径 · 独立状态矩阵 2 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-249 | allow once · 成功最终状态 · 独立状态矩阵 3 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |
| M-EXEC-250 | allow once · 错误/边界路径 · 独立状态矩阵 4 | `services/api/src/native-agent; packages/governance; services/runner/src; packages/executor; packages/sandbox-capability` |

### M-REL（115 条）

| ID | 场景 | 代码锚点 |
|---|---|---|
| M-REL-001 | API restart project · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-002 | API restart session · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-003 | API restart messages · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-004 | API restart artifacts · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-005 | API restart settings · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-006 | Runner restart approval · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-007 | Runner restart run · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-008 | Electron restart locale · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-009 | Electron restart account · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-010 | Desktop reload project · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-011 | Desktop reload session · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-012 | Desktop reload panel · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-013 | Desktop reload settings · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-014 | Desktop reload skills · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-015 | Desktop reload models · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-016 | Desktop reload MCP · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-017 | Desktop reload Runner · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-018 | Desktop reload memory · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-019 | offline retry · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-020 | offline feedback · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-021 | global 401 · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-022 | global 5xx · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-023 | network abort · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-024 | rapid click · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-025 | stale response · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-026 | out-of-order SSE · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-027 | duplicate SSE · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-028 | modal cleanup · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-029 | focus restore · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-030 | keyboard controls · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-031 | ARIA controls · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-032 | missing locale · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-033 | long locale · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-034 | narrow viewport · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-035 | large viewport · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-036 | high DPI · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-037 | large list · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-038 | storage unavailable · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-039 | localStorage corrupt · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-040 | sessionStorage corrupt · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-041 | export cleanup · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-042 | upload cleanup · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-043 | retry backoff · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-044 | terminal retry stop · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-045 | diagnostics redaction · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-046 | token redaction · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-047 | secret redaction · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-048 | audit redaction · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-049 | report final artifact · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-050 | CI source trigger · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-051 | CI retry masking · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-052 | CI journey collection · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-053 | CI failure propagation · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-054 | CI blocked state · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-055 | CI report completeness · 成功最终状态 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-056 | API restart project · 成功最终状态 · 独立状态矩阵 1 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-057 | API restart session · 成功最终状态 · 独立状态矩阵 2 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-058 | API restart messages · 成功最终状态 · 独立状态矩阵 3 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-059 | API restart artifacts · 成功最终状态 · 独立状态矩阵 4 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-060 | API restart settings · 成功最终状态 · 独立状态矩阵 5 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-061 | Runner restart approval · 成功最终状态 · 独立状态矩阵 6 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-062 | Runner restart run · 成功最终状态 · 独立状态矩阵 7 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-063 | Electron restart locale · 成功最终状态 · 独立状态矩阵 8 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-064 | Electron restart account · 成功最终状态 · 独立状态矩阵 9 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-065 | Desktop reload project · 成功最终状态 · 独立状态矩阵 10 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-066 | Desktop reload session · 成功最终状态 · 独立状态矩阵 11 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-067 | Desktop reload panel · 成功最终状态 · 独立状态矩阵 12 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-068 | Desktop reload settings · 成功最终状态 · 独立状态矩阵 13 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-069 | Desktop reload skills · 成功最终状态 · 独立状态矩阵 14 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-070 | Desktop reload models · 成功最终状态 · 独立状态矩阵 15 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-071 | Desktop reload MCP · 成功最终状态 · 独立状态矩阵 16 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-072 | Desktop reload Runner · 成功最终状态 · 独立状态矩阵 17 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-073 | Desktop reload memory · 成功最终状态 · 独立状态矩阵 18 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-074 | offline retry · 成功最终状态 · 独立状态矩阵 19 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-075 | offline feedback · 成功最终状态 · 独立状态矩阵 20 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-076 | global 401 · 成功最终状态 · 独立状态矩阵 21 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-077 | global 5xx · 成功最终状态 · 独立状态矩阵 22 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-078 | network abort · 成功最终状态 · 独立状态矩阵 23 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-079 | rapid click · 成功最终状态 · 独立状态矩阵 24 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-080 | stale response · 成功最终状态 · 独立状态矩阵 25 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-081 | out-of-order SSE · 成功最终状态 · 独立状态矩阵 26 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-082 | duplicate SSE · 成功最终状态 · 独立状态矩阵 27 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-083 | modal cleanup · 成功最终状态 · 独立状态矩阵 28 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-084 | focus restore · 成功最终状态 · 独立状态矩阵 29 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-085 | keyboard controls · 成功最终状态 · 独立状态矩阵 30 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-086 | ARIA controls · 成功最终状态 · 独立状态矩阵 31 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-087 | missing locale · 成功最终状态 · 独立状态矩阵 32 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-088 | long locale · 成功最终状态 · 独立状态矩阵 33 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-089 | narrow viewport · 成功最终状态 · 独立状态矩阵 34 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-090 | large viewport · 成功最终状态 · 独立状态矩阵 35 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-091 | high DPI · 成功最终状态 · 独立状态矩阵 36 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-092 | large list · 成功最终状态 · 独立状态矩阵 37 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-093 | storage unavailable · 成功最终状态 · 独立状态矩阵 38 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-094 | localStorage corrupt · 成功最终状态 · 独立状态矩阵 39 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-095 | sessionStorage corrupt · 成功最终状态 · 独立状态矩阵 40 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-096 | export cleanup · 成功最终状态 · 独立状态矩阵 41 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-097 | upload cleanup · 成功最终状态 · 独立状态矩阵 42 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-098 | retry backoff · 成功最终状态 · 独立状态矩阵 43 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-099 | terminal retry stop · 成功最终状态 · 独立状态矩阵 44 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-100 | diagnostics redaction · 成功最终状态 · 独立状态矩阵 45 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-101 | token redaction · 成功最终状态 · 独立状态矩阵 46 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-102 | secret redaction · 成功最终状态 · 独立状态矩阵 47 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-103 | audit redaction · 成功最终状态 · 独立状态矩阵 48 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-104 | report final artifact · 成功最终状态 · 独立状态矩阵 49 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-105 | CI source trigger · 成功最终状态 · 独立状态矩阵 50 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-106 | CI retry masking · 成功最终状态 · 独立状态矩阵 51 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-107 | CI journey collection · 成功最终状态 · 独立状态矩阵 52 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-108 | CI failure propagation · 成功最终状态 · 独立状态矩阵 53 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-109 | CI blocked state · 成功最终状态 · 独立状态矩阵 54 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-110 | CI report completeness · 成功最终状态 · 独立状态矩阵 55 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-111 | API restart project · 成功最终状态 · 独立状态矩阵 56 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-112 | API restart session · 成功最终状态 · 独立状态矩阵 57 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-113 | API restart messages · 成功最终状态 · 独立状态矩阵 58 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-114 | API restart artifacts · 成功最终状态 · 独立状态矩阵 59 | `services/api/src; apps/desktop/src; application/src; .ci` |
| M-REL-115 | API restart settings · 成功最终状态 · 独立状态矩阵 60 | `services/api/src; apps/desktop/src; application/src; .ci` |

### 二次走读的风险分层（规划）

| 优先级 | 数量 | 主要组 |
|---|---:|---|
| P0 | 290 | Electron 启动/凭据关键路径、真实权限→Runner→Sandbox、执行状态和最终结果 |
| P1 | 335 | Evolve/Idea/Reviewer/研究包、API 路由错误矩阵、重要 UI/API 生命周期 |
| P2 | 170 | 共享控件、搜索/usage、布局、边界和恢复细节 |
| P3 | 20 | CI 报告、跨平台菜单、长期维护和增强性路径 |
| **合计** | **815** |  |

以上是根据代码边界和业务风险给出的规划优先级，不代表执行状态。

### 二次走读计数校验

二次走读合计 **815 条**；完整当前代码补测池 = `728 + 815 = 1,543` 条唯一 ST。

| 二次走读组 | 数量 |
|---|---:|
| M-SCI | 160 |
| M-API | 120 |
| M-ELEC | 170 |
| M-EXEC | 250 |
| M-REL | 115 |
| 合计 | 815 |

后端复核前 Desktop/API 候选 348 + 新增补测池 1,543 + 已实现但未进 CI 的 API journey 56 = 阶段性 **1,947 条规划量**；后端复核新增 290 后更新为 2,237。这些不是执行通过数；Electron、真实 Runner、Neo4j/NPU/真实模型和压力/soak 项必须在对应环境执行后才能改变状态。



---

## 11. 后端全量代码走读后新增的 ST 缺口（新增 290 条）

本节是在前述 1,543 条客户端/Electron/Agent/Runner 规划项之后，继续走读 services/api/src 的 473 个 TypeScript 文件、services/runner/src、services/launcher/src 以及 http/index.ts 全部路由分支得到的后端补测池。逐项与第 9、10 节现有 ID 做了语义去重，只保留具体后端入口、状态转换、跨组件边界、恢复和最终持久化仍没有闭合的系统场景。

这些是规划中的新增 ST，不是本次已执行通过的结果。现有测试证据列出的是局部测试或单元/集成测试，未证明完整系统边界已覆盖。

| 新增域 | 条数 | 主要代码范围 | 现有证据 | 主要状态 |
|---|---:|---|---|---|
| B-REV | 44 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts | P0 |
| B-API | 49 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts | P0 |
| B-EVO | 34 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes | P0 |
| B-RPK | 29 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts | P0 |
| B-MCP | 30 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts | P1 |
| B-AGT | 28 | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts | P0 |
| B-CFG | 32 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts | P1 |
| B-DAT | 22 | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test* | P0 |
| B-RUN | 22 | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts | P0 |
| **合计** | **290** | 473 个 API TS 文件 + Runner/Launcher | 局部测试较多，闭合 ST 不足 | **P0/P1** |


### 11.1 B-REV · Reviewer 审查服务与证据链（44 条）

| ID | 系统测试场景 | 代码入口/状态边界 | 已有证据与缺口 | 测试类型 | 优先级 |
|---|---|---|---|---|---|
| B-REV-001 | 全局 Reviewer settings GET 返回持久化启用状态 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-002 | 全局 Reviewer settings PUT 启用后新任务可入队 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-003 | 全局 Reviewer settings PUT 禁用后已排队任务在 admission 处跳过 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-004 | Session Reviewer settings GET/PUT 的 level 与 automaticReviewEnabled reload 一致 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-005 | 手动 Quick review 仅使用显式报告 Artifact | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-006 | 手动 Deep review 聚合当前每个 Artifact 最新版本 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-007 | 自动报告注册只接受 markdown/html/json 等报告媒介类型 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-008 | 自动注册忽略用户上传、代码、数据和日志 Artifact | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-009 | 同一 source Run 的连续版本合并到一个 queued task | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-010 | 不同 source Run 的同级别任务保持隔离 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-011 | Quick review cooldown 在 quiet window 前不启动 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-012 | Deep review cooldown 在冷却期前不启动 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-013 | Lead Agent 忙碌时自动 Reviewer 延迟并在空闲后唤醒 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-014 | 手动 Reviewer 不被自动 Reviewer 阻塞 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-015 | 自动任务 fingerprint 相同的重复注册保持幂等 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-016 | 自动任务 fingerprint 不同的版本替换只保留最新版本 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-017 | nested subagent Artifact 解析到冻结 root Run | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-018 | unknown parent/cyclic ancestry 回退到 session 规则且不伪造 source Run | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-019 | source Run 删除后自动任务失败并写 checkpoint error | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-020 | 无 eligible report Artifact 的任务进入 superseded/completed 终态 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-021 | global specialist disabled 任务 skipReason 为 specialist_disabled | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-022 | session automaticReviewEnabled=false 任务 skipReason 为 automatic_review_disabled | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-023 | Reviewer checkpoint 发布与 task 状态持久化原子可观察 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-024 | checkpoint 写入失败时 task 为 failed 且可重试 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-025 | feedback 持久化失败时不把 task 标成 completed | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-026 | Reviewer cancel 只取消 Reviewer，不取消 lead Agent Run | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-027 | 取消 queued task 不启动 executor | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-028 | 取消 running task 传播 AbortSignal 并写 failed checkpoint | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-029 | Stop 与 disabled skip 竞态由 cancellation 胜出 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-030 | 服务重启后 running task 安全重排为 queued | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-031 | 服务重启后 skipped checkpoint 重新 reconcile | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-032 | late executor callback 不能覆盖 terminal task | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-033 | 已完成 task 的 late cancel 为安全 no-op | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-034 | 当前 Artifact version 的 review 标记 current | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-035 | 新版本写入后旧 review 标记 stale | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-036 | 不同 Artifact 新版本不影响旧 review staleness | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-037 | run-scoped deliverable requirement 只约束所属 run | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-038 | cancelled/failed subagent 的 deliverable 不进入要求集合 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-039 | 非法绝对路径、URL、目录穿越的 deliverable 被拒绝 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-040 | session fallback deliverable 只在 run 无 subagent 时使用 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-041 | paper DOI/PMID/PMCID/URL 归一化匹配同一来源 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-042 | Paper CAS provenance paperId 不匹配时拒绝读取 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-043 | Paper fulltext 与 table cell 截断上限生效 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |
| B-REV-044 | Computation evidence 未 pin version 时拒绝 E4 证据 | services/api/src/reviewer-specialist/{audit-coordinator.ts,required-deliverables.ts,paper-evidence-gateway.ts,computation-evidence-gateway.ts,review-staleness.ts}; services/api/src/http/index.ts reviewer routes | services/api/src/reviewer-specialist/*.test.ts; services/api/src/run-cancel.test.ts; services/api/src/configuration/p1-runtime.integration.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Integration | P0 |


### 11.2 B-API · HTTP API 路由与跨资源约束（49 条）

| ID | 系统测试场景 | 代码入口/状态边界 | 已有证据与缺口 | 测试类型 | 优先级 |
|---|---|---|---|---|---|
| B-API-001 | GET /api/health 在 store 尚未 ready 时仍返回健康语义 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-002 | POST /api/bootstrap/local-token 只允许本机 bootstrap | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-003 | 所有 /api 路由缺失 Authorization 返回 401 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-004 | 所有 /api 路由错误 token 返回 401 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-005 | 过期 bootstrap token 不能访问业务路由 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-006 | 非法 percent-encoded path 返回稳定 400/404 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-007 | 未知 API route 返回统一错误结构 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-008 | method mismatch 不落入静态资源 fallback | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-009 | malformed JSON body 返回 400 且不改变 store | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-010 | 非 object body 被拒绝且不创建资源 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-011 | 超大 body 被拒绝并关闭读取 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-012 | 错误响应包含稳定 code/message/requestId | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-013 | 跨项目 project id 访问 session 返回 404/403 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-014 | 跨 session run id 读取被拒绝 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-015 | 跨 session artifact version content 被拒绝 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-016 | 跨 session file upload 被拒绝 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-017 | 删除 project 前 deletion-impact 与实际级联一致 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-018 | 删除 session 前 deletion-impact 与实际级联一致 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-019 | 删除 archived session 的写请求被拒绝 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-020 | evidence/read-only session 的写路由统一拒绝 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-021 | POST /api/projects 重复名称的冲突和存储状态一致 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-022 | PATCH project title/description 后 GET reload 一致 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-023 | POST session 后 settings snapshot 与 effective runtime 一致 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-024 | POST messages 空内容、超长内容和非法字段分别拒绝 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-025 | POST messages 重放相同 request body 的幂等/重复语义明确 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-026 | run create 的未知 session、非对象 body、超限 prompt 均拒绝 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-027 | run cancel queued/blocked/running/terminal 状态矩阵 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-028 | run events JSON replay 与 SSE replay 字节/顺序一致 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-029 | run stream after 参数非法时返回稳定错误 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-030 | workspace upload path traversal/absolute/symlink 被拒绝 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-031 | workspace file GET 只读到当前 session 的文件 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-032 | artifact version content 下载校验 hash/size | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-033 | artifact provenance 缺失 source run 时返回显式 unavailable | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-034 | artifact diff 跨 artifact id 被拒绝 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-035 | reviewer audit task list 只返回当前 session | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-036 | review feedback list 与 task reviewIds 一致 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-037 | manual reviewer route 在 disabled/empty artifact/active task 情况下分别返回终态 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-038 | GET/PUT /api/settings 的 ETag/reload 一致 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-039 | provider credential 写入失败时 settings 事务回滚 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-040 | remote-host credentials 不回显 secret | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-041 | runner probe/connect/disconnect 状态与 store 一致 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-042 | permission epoch 变化后旧 grant 不能继续授权 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-043 | permission decision deny 不产生 Runner token | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-044 | permission decision allow once 只消费一次 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-045 | permission grant delete 立即阻断后续 tool | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-046 | GET /api/usage/analytics 与 session usage 汇总一致 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-047 | usage export cancel/timeout 不留下半成品 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-048 | GET /api/cas/:hash 不存在、hash 非法、权限不足分别处理 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |
| B-API-049 | 服务异常统一映射 400/401/403/404/409/500/503，不泄漏内部堆栈 | services/api/src/http/index.ts; services/api/src/http/{auth.ts,body.ts,error-classification.ts,response.ts,path-params.ts}; services/api/src/store.ts | services/api/src/server.test.ts; services/api/src/http/*.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security / Contract | P0 |


### 11.3 B-EVO · Evolve 编排、Sidecar 与 Runner 代理（34 条）

| ID | 系统测试场景 | 代码入口/状态边界 | 已有证据与缺口 | 测试类型 | 优先级 |
|---|---|---|---|---|---|
| B-EVO-001 | POST /api/evolve/init 在不可用 sidecar 下返回可诊断状态 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-002 | GET /api/evolve/status 与 capability/availability 一致 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-003 | evolve preflight 缺 model/dataset/sandbox 时阻断创建 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-004 | evolve preflight 通过后创建 run 并持久化 goal/budget | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-005 | dataset staging CAS hash 与 run snapshot 一致 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-006 | dataset staging 文件缺失时 run failed 且无半成品 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-007 | dataset staging 超限时拒绝并清理临时目录 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-008 | direction draft 保存、读取和 session 绑定一致 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-009 | proposal 保存后拒绝无效 schema | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-010 | candidate scorecard 与 candidate tree 版本一致 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-011 | sidecar event 顺序写入 events.ndjson 并可 replay | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-012 | sidecar disconnect 记录 sidecar_disconnected | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-013 | sidecar 401/403 映射为可诊断失败码 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-014 | sidecar 5xx 与网络 reset 的失败分类不同 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-015 | run 在无 search_finished 事件时仍进入终态 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-016 | orchestrator subscriber 断开不取消后台 run | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-017 | events SSE reconnect 从 after 位置续传且不重复 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-018 | events JSON list 与 SSE 记录一致 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-019 | stop active run 发送 sidecar stop 并最终 settled | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-020 | stop terminal run 返回当前 run 不改变状态 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-021 | retry 仅允许 failed run | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-022 | retry archived session 被拒绝 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-023 | retry 创建新 run 且不覆盖旧事件 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-024 | retry 同 session 并发 run admission 互斥 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-025 | runner proxy grant 过期拒绝 shell execution | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-026 | runner proxy cancel 只取消指定 execution | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-027 | runner proxy late callback 不复活 terminal execution | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-028 | sandbox capability 缺失时 run 不发送到 sidecar | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-029 | usesNpu goal 在无 NPU capability 时给出阻断原因 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-030 | test-gated goal 未配置 judge/rubric 时阻断 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-031 | call budget 达到上限后停止新模型调用 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-032 | token registry revoke 后 sidecar 调用被拒 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-033 | orchestrator restart 恢复 queued/running 状态 | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |
| B-EVO-034 | evolve run cleanup 删除 workspace snapshot 但保留 provenance | services/api/src/evolution/{routes.ts,orchestrator.ts,sidecar.ts,runner-proxy.ts,preflight.ts,dataset.ts,sandbox.ts,call-budget.ts,llm-proxy.ts,store.ts} | services/api/src/evolution/*.test.ts; services/api/src/http/index.ts evolve routes；现有证据未闭合真实跨服务最终状态 | API System Test + Reliability | P0 |


### 11.4 B-RPK · Research Package 导出、导入与连续研究（29 条）

| ID | 系统测试场景 | 代码入口/状态边界 | 已有证据与缺口 | 测试类型 | 优先级 |
|---|---|---|---|---|---|
| B-RPK-001 | research-package preview necessary/complete scope 文件集合准确 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-002 | preview 只读不创建 export task | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-003 | export POST 缺 project/session 参数拒绝 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-004 | export over-cap 默认拒绝并返回 refusal reason | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-005 | export allowOverCap 只在权限满足时放行 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-006 | queued export GET 返回持久化状态 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-007 | running export 生成 archive 后状态 completed | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-008 | export download 字节与 archive hash 一致 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-009 | export cancel queued 不开始 packaging | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-010 | export cancel running 删除半成品 archive | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-011 | 完成后的 export late cancel 不删除 archive | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-012 | unknown export id 返回 404 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-013 | inspect 损坏 package 返回结构化 refusal | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-014 | inspect 缺 object CAS 返回 missing object | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-015 | import package 创建 session snapshot 与 source 记录对应 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-016 | import unfinished run 统一落为 cancelled | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-017 | import reviewer task 保留 terminal 状态不伪造执行结果 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-018 | import workspace path traversal 被拒绝 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-019 | import object hash/size 不一致被拒绝 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-020 | import duplicate object 只写一次 CAS | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-021 | import sessionId 不属于目标 project 被拒绝 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-022 | import read-only evidence session 不可写 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-023 | research continuation 只从 restored snapshot 创建 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-024 | continuation duplicate requestId 幂等 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-025 | continuation source session 删除后状态可诊断 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-026 | conversation branch 从 snapshot 继承 workspace/provenance | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-027 | branch source session locked 时拒绝写入 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-028 | trajectory replay 顺序与 source events 一致 | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |
| B-RPK-029 | package deletion/cleanup 不删除仍被其他 session 引用的 CAS | services/api/src/{research-snapshots.ts,research-package-exports.ts,research-package-history.ts,research-package-preflight.ts,research-package-trajectory.ts,research-export-previews.ts,http/index.ts} | services/api/src/research-package-*.test.ts; services/api/src/research-snapshot-integrity.test.ts；现有证据未闭合真实跨服务最终状态 | API System Test + Data Integrity | P0 |


### 11.5 B-MCP · MCP Broker、OAuth 与外部数据边界（30 条）

| ID | 系统测试场景 | 代码入口/状态边界 | 已有证据与缺口 | 测试类型 | 优先级 |
|---|---|---|---|---|---|
| B-MCP-001 | MCP source list 只显示 enabled/available source | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-002 | MCP source reload 原子替换配置并保留旧配置 on failure | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-003 | MCP source detail/status/tools 的 source id 越权隔离 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-004 | MCP invocation list/detail 只允许 session owner | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-005 | artifact plan GET/POST/approve 状态机闭合 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-006 | artifact job cancel/retry 状态与产物一致 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-007 | artifact extraction job 轮询终态和错误一致 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-008 | evidence-items 查询不泄漏其他 session | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-009 | custom stdio server 创建/编辑/删除持久化 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-010 | custom HTTP server redirect policy 生效 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-011 | custom SSE server timeout 与 disconnect 清理 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-012 | headers/env secret 加密写入且 GET 脱敏 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-013 | duplicate server name 冲突不覆盖既有配置 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-014 | server test 不产生持久化副作用 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-015 | server disable 阻断新 invocation，既有 invocation 正确收尾 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-016 | server delete 清理 OAuth state 和 cached metadata | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-017 | OAuth start state 与 server/config revision 绑定 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-018 | OAuth callback 缺 state/code/tampered state 分别拒绝 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-019 | OAuth denied/cancelled 不写 credential | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-020 | OAuth token exchange 超时可取消 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-021 | OAuth refresh 失败使 server unavailable | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-022 | OAuth config change 使旧 credential 失效 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-023 | header credential policy 阻断禁止 header | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-024 | fetch redirect 到私网/跨协议被拒绝 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-025 | fetch cancellation 关闭底层 response body | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-026 | node client discovery 重试不重复创建连接 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-027 | node client backoff 期间 cancellation 不再发请求 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-028 | broker tool schema 参数错误不 dispatch | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-029 | broker tool timeout/cancel 记录 invocation terminal state | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |
| B-MCP-030 | governed download hash/size 和 provenance 一致 | services/api/src/mcp/{broker.ts,node-client.ts,oauth.ts,fetch.ts,custom-servers.ts,custom-adapter.ts,header-credential-policy.ts,governed-download-manager.ts,inspector.ts} | services/api/src/mcp/*.test.ts; services/api/src/runs/mcp-configuration-registration.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | API System Test / Security | P1 |


### 11.6 B-AGT · Agent Run、模型网关与工具上下文（28 条）

| ID | 系统测试场景 | 代码入口/状态边界 | 已有证据与缺口 | 测试类型 | 优先级 |
|---|---|---|---|---|---|
| B-AGT-001 | create-agent-run 校验 session/project ownership | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-002 | create-agent-run 捕获 settings snapshot 不受后续 settings mutation 影响 | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-003 | history seed 恢复旧消息且不重复注入 | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-004 | history seed 损坏记录跳过并保留诊断 | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-005 | JiuwenSwarm bridge token 只允许对应 run | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-006 | bridge request 取消不启动 queued tool | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-007 | bridge request unknown tool 返回稳定 error | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-008 | bridge tool arguments schema 错误不调用 tool | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-009 | 并发 tool 调用按 owner/limit 隔离 | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-010 | tool timeout 取消上游并写 execution terminal | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-011 | tool result 超长按 contract 截断并保留摘要 | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-012 | model gateway 无 token/错 token 返回 401 | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-013 | model gateway malformed chat body 返回 400 | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-014 | model gateway upstream 401/429/5xx 分类保真 | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-015 | model gateway streaming disconnect 关闭上游 | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-016 | model gateway tool-call delta 拼接完整参数 | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-017 | model gateway usage 记录 prompt/completion tokens | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-018 | model gateway abort 在上游请求发送前不产生 usage | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-019 | model argument diagnostics 拒绝不兼容 sampling 参数 | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-020 | selected skills 快照 hash 与 agent request 一致 | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-021 | skill resource 不允许越过 snapshot root | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-022 | trajectory recorder 在取消/失败后仍写终态 | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-023 | recording wait cancellation 不阻塞 run settlement | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-024 | run deadline 到期写 timed_out 并取消 child work | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-025 | sandbox network consent denial 不发 token | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-026 | consent allow once token 只绑定一个 execution | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-027 | workspace binding switch/retry/cancel 不串 owner | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |
| B-AGT-028 | versioning authority 与 provenance/inbox/timers 同一 execution | services/api/src/agent-run/{create-agent-run.ts,history-seed.ts,jiuwenswarm-agent.ts,jiuwenswarm-model-gateway.ts,jiuwenswarm-skills.ts,jiuwenswarm-trajectory.ts,recording-wait.ts,run-deadlines.ts,sandbox-network-consent.ts,workspace-bindings.ts,versioning-authorities.ts} | services/api/src/agent-run/*.test.ts; services/api/src/configuration/agent-runtime.integration.test.ts; services/api/src/run-cancel.test.ts；现有证据未闭合真实跨服务最终状态 | API/Runner Integration | P0 |


### 11.7 B-CFG · 配置框架、连接器、凭据与运行时激活（32 条）

| ID | 系统测试场景 | 代码入口/状态边界 | 已有证据与缺口 | 测试类型 | 优先级 |
|---|---|---|---|---|---|
| B-CFG-001 | configuration preflight 读取 effective settings 而非 raw settings | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-002 | configuration request revision 冲突返回 409 且不写入 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-003 | preview digest 变化阻断 stale decision | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-004 | decision dismiss 不写 credential/config | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-005 | decision cancel 停止 live wait 和 worker | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-006 | apply 成功后 effective runtime reload 一致 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-007 | apply 失败回滚 repository、secret 和 outbox | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-008 | provider connection 保存/测试/删除状态闭合 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-009 | provider credential 新增/替换/清除不回显 secret | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-010 | provider key removal 失败保留原密文 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-011 | provider proxy 选择与 runtime endpoint 一致 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-012 | model destination 选择与 provider/model 绑定一致 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-013 | model catalog refresh 失败不清空旧 catalog | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-014 | connector discovery 变化不会覆盖用户显式配置 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-015 | connector reversal 恢复 inherited 字段 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-016 | MCP availability adapter 在 source unavailable 时阻断 apply | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-017 | MCP delete adapter 清除 server 与 runtime cache | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-018 | MCP metadata adapter 更新 revision 并失效 cache | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-019 | memory enable adapter 写入 disabled/enabled 状态 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-020 | reviewer enable adapter global/session 状态一致 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-021 | runner adapter connect/disconnect 与 execution readiness 一致 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-022 | runtime crash 在 activation 中止写入并可恢复 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-023 | shared wait safety 同一 request 不重复 apply | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-024 | external commit worker 重启后 outbox 只提交一次 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-025 | proxy resource adapter 回滚临时资源 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-026 | environment source normalization 去重且保序 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-027 | quota settings 超限拒绝并保留旧值 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-028 | timeout settings unlimited/最小值/最大值边界 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-029 | native activation 与 HTTP activation 结果一致 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-030 | web credential adapter 仅作兼容映射不绕过权限 | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-031 | configuration store restart 恢复 request terminal state | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |
| B-CFG-032 | connector credential 加密文件损坏时 fail closed | services/api/src/configuration/{framework.ts,request-service.ts,repository.ts,activation-coordinator.ts,operation-worker.ts,credential-bridge.ts,external-commit.ts,domain-adapters.ts,runner-adapter.ts,reviewer-enable-adapter.ts,mcp-availability-adapter.ts,validation.ts,settings-confirmation.ts} | services/api/src/configuration/*.integration.test.ts; services/api/src/configuration/*.test.ts; services/api/src/http/index.ts；现有证据未闭合真实跨服务最终状态 | Configuration API System Test | P1 |


### 11.8 B-DAT · Store、Artifact、CAS 与数据一致性（22 条）

| ID | 系统测试场景 | 代码入口/状态边界 | 已有证据与缺口 | 测试类型 | 优先级 |
|---|---|---|---|---|---|
| B-DAT-001 | SessionStore load 空目录初始化 catalog | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-002 | SessionStore reload 保留 project/session/run/artifact 关系 | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-003 | atomic settings write 崩溃窗口不产生半份 JSON | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-004 | save queue 并发 mutation 按 session 顺序落盘 | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-005 | database transaction rollback 不写 pending rows | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-006 | workspace mutation admission 与 CAS commit 一致 | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-007 | workspace retirement 后新写入被拒 | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-008 | workspace file revision head 并发更新不丢失 | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-009 | deleted workspace file 不在 listing/provenance 中 | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-010 | subagent deletion 级联关系与 parent 保持一致 | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-011 | notification timers restart 后 terminal/cancelled 状态保留 | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-012 | shell execution/transfer record 与 run 状态一致 | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-013 | artifact publish 不把 imported file 归因给取消 run | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-014 | artifact publish 同一路径新 revision 版本号递增 | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-015 | artifact materialize 防止 ../、symlink 和 outside root | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-016 | artifact content hash/size 不一致返回 integrity error | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-017 | artifact provenance 同时组合 execution/code/log/env/prompt/review | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-018 | artifact diff 对版本顺序和跨 artifact 进行校验 | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-019 | CAS missing object 导致 provenance unavailable 而非空成功 | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-020 | CAS duplicate commit 并发只生成一个 object | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-021 | provider usage 写入与 run cancellation outcome 一致 | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |
| B-DAT-022 | usage aggregation timezone/window 边界与原始记录一致 | services/api/src/{store.ts,atomic-file.ts,artifacts/index.ts,artifacts/materialize.ts,model-usage.ts,provider-usage.ts}; packages/cas/src | services/api/src/store*.test.ts; services/api/src/artifacts/*.test.ts; services/api/src/provenance.test.ts; packages/cas/*test*；现有证据未闭合真实跨服务最终状态 | Data/Artifact Integration | P0 |


### 11.9 B-RUN · Runs、Runner health、SSE 与后台恢复（22 条）

| ID | 系统测试场景 | 代码入口/状态边界 | 已有证据与缺口 | 测试类型 | 优先级 |
|---|---|---|---|---|---|
| B-RUN-001 | GET runner health unavailable 不阻塞 API health | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-002 | runner health stale probe 进入 unavailable | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-003 | runner reconnect 恢复 execution readiness | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-004 | scheduler recovery 将 orphan running run 标为 failed/cancelled | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-005 | scheduler recovery 不重复 replay terminal event | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-006 | workspace events 断线重连不丢序号 | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-007 | child progress 父 run 聚合顺序稳定 | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-008 | session title tool 只更新目标 session | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-009 | session title tool 超时/失败不阻塞主 run | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-010 | model context reload 读取同一 run snapshot | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-011 | model context 缺 skill/mcp/memory 时写显式 omission | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-012 | notification resume 重启后只恢复未终态 timer | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-013 | mcp configuration registration 与 run snapshot 一致 | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-014 | run event append 并发写入 sequence 单调 | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-015 | run event replay after cursor 不重复首条 | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-016 | run terminal state 与 current-run cancel 返回一致 | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-017 | run cancel 后 stream 写 terminal event 并 close | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-018 | remote runner disconnect 清理 active executions | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-019 | remote workspace delete 不删除 session metadata | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-020 | runner environment install/uninstall 幂等 | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-021 | runner workspaces/files 路径及 ownership 隔离 | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |
| B-RUN-022 | runner reconnect log 脱敏并可追溯 | services/api/src/runs/{index.ts,runner-health.ts,scheduler-recovery.ts,workspace-events.ts,child-progress.ts,session-title-tool.ts,model-context.ts,notification-resume.ts,mcp-configuration-registration.ts}; services/runner/src | services/api/src/runs/*.test.ts; services/api/src/server.test.ts; services/runner/src/*.test.ts；现有证据未闭合真实跨服务最终状态 | Reliability / Runner Integration | P0 |


### 11.10 后端补测汇总与最终数量更新

- 后端全量走读确认的新增 ST：**290** 条，其中 P0 **228** 条、P1 **62** 条。
- 原客户端/Electron/Agent/Runner 新增池：1,543 条；已有候选：348 条；已存在但未接入 CI 的 API journey：56 条。
- 去重后的当前规划身份：1,947 + 290 = **2,237** 条。这是规划总量，不是已执行通过数。
- 因此，1,947 不是最终数量，只是在后端全量走读之前的阶段性客户端/API 规划量。
- 后端清单覆盖 Reviewer、HTTP 鉴权与路由、Evolve/Sidecar、Research Package、MCP/OAuth、Agent/模型网关、配置激活、Store/CAS/Artifact、Runner health/恢复等实际代码域；Web 端仍按要求排除。
- 依赖真实模型、Neo4j、NPU、远程 Runner、外部 OAuth 或付费 API 的条目，落地时必须标记环境前提并按 NOT_EXECUTED/BLOCKED 处理，不能把静态规划记为 PASS。



