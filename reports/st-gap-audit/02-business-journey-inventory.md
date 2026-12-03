# 02 · 全项目业务链路扫描（从实现反推应测场景）

> 提交：`ce1635631d44d127f1ae677180777a633624ca01`
> 方法：**不**以"测试目录里有什么"为场景来源；先读入口与实现，反推应被验证的系统行为，再回填"是否有测试"。
> 场景粒度：一个场景 = 一个可观测系统行为（入口 + 预期结果 + 真实链路）。同一能力的正常/异常/权限/状态/恢复/并发是不同场景，但只有代码中确实存在该维度时才登记。

---

## 1. 端到端主链路（所有场景的参照物）

```
[Web/Desktop 用户输入]
  → apps/web/src/App.tsx（或 application/src/main.ts IPC → 渲染层）
  → POST /api/sessions/:id/messages（SSE）        services/api/src/http/index.ts:5170
  → run 创建，状态 queued                          services/api/src/runs/index.ts
  → Agent 执行：native-agent 或 adapter→JiuwenSwarm
  → packages/model（协议/流式/重试/错误分类）
  → packages/tools（注册/分派）→ packages/governance（权限判定）
  → packages/workspace（文件/shell/artifact/skill/subagent/MCP 工具）
  → services/runner（HTTP，runner token）→ packages/sandbox-capability
  → bubblewrap 沙箱真实进程（/workspace 绑定、网络策略、env 过滤、资源限制）
  → 结果/日志回传 → SSE → 前端时间线
  → artifact-manager → cas → catalog.sqlite + JSON 文件
  → 查询 GET /api/sessions/:id/artifacts、/artifact-versions/:id/{content,provenance,diff,preview}
  → 前端 artifact 预览 / provenance / trajectory
  → 终态 completed|failed|cancelled|interrupted（CAS）
```

实现锚点：
- 路由：`http/index.ts:1357-5205`（271 分支 ≈ 332 路由）+ 9 个子路由（51 条）。
- 认证：**全局单 bearer token**（`http/index.ts:1466`、`http/auth.ts:24-27`），无用户/租户；唯一所有权检查在 configuration（`configuration/request-service.ts:107`）。
- 持久化：`catalog.sqlite`（WAL，含加密模型密钥）+ 每实体一个 JSON 数组文件；写路径串行化 + temp-then-rename（`store.ts:819-869,2018-2103,2369-2422`、`atomic-file.ts:53-69`）。
- 状态机：`queued|running|blocked|completed|failed|cancelled|interrupted`（`packages/schema/src/session.ts:440-447`）；终态 CAS（`store.ts:7636-7652`）；崩溃恢复把 running/blocked 改写为 `interrupted`（`runs/index.ts:3792,4150-4229`）。
- 幂等：仅 configuration 面与凭据上传；**两条 run 提交路由都不读 `Idempotency-Key`**（`http/index.ts:5169,4290`）。

---

## 2. Web 用户旅程（apps/web）

9 条 URL 路由、12 个 shell 区域、16 个应用级浮层、≥10 嵌套对话框；284 个 API 客户端方法 / 269 调用点 / 102 个 `/api` 模板；5 个 SSE 消费者、0 WebSocket、0 EventSource；`data-testid` = **0**。

| ID | 旅程 | 实现锚点 |
|---|---|---|
| J-W01 | 首启：空状态→配模型→建项目→建会话→首个请求 | `App.tsx:5490-5526`、`journey-first-run.spec.ts` |
| J-W02 | 项目创建/重命名/删除 | `App.tsx:5426-5526`、`ManagementControls.tsx:496` |
| J-W03 | 会话建/删/归档/恢复/标题 | `App.tsx:3781-3835` 对应路由 |
| J-W04 | 发消息→流式→时间线→工具步骤 | `api/runs.ts:279`（SSE） |
| J-W05 | 权限卡三态（once/same-type/deny） | `Permissions.tsx`、`PermissionDecisionActions.tsx` |
| J-W06 | 停止/队列停止/恢复 | `api/runs.ts:178` |
| J-W07 | 失败卡文案与重试 | `journey-run-failure-copy.spec.ts` |
| J-W08 | Artifact 预览（图/PDF/CSV/JSON/HTML/PDB） | `WorkspaceFilePreviewModal.tsx` |
| J-W09 | Artifact 版本/provenance/diff/批注 | `api/artifacts.ts` |
| J-W10 | 模型注册向导 | `journey-model-connect-wizard.spec.ts` |
| J-W11 | 模型兼容性/预算/草稿安全 | `journey-model-compatibility.spec.ts` 等 |
| J-W12 | MCP 接入（OAuth/密钥编辑/删除） | `journey-mcp-oauth.spec.ts` |
| J-W13 | Skill 导入/编辑 | `journey-skill-folder-import.spec.ts` |
| J-W14 | 环境准备（托管 Python） | `journey-prepare-environment.spec.ts` |
| J-W15 | 远程/SSH Runner | `journey-ssh-remote-runner.spec.ts` |
| J-W16 | 沙箱网络模式/白名单/同意卡 | `journey-sandbox-network-consent.spec.ts` |
| J-W17 | 代理设置 | `journey-proxy-settings.spec.ts`、`issue-143-*` |
| J-W18 | Idea Tree 研究 pause/resume/iterate | `journey-idea-tree-*.spec.ts` |
| J-W19 | Evolve 初始化/重试/候选 | `journey-evolve-initialization.spec.ts` |
| J-W20 | Reviewer 上传/审计/结果矩阵 | `journey-reviewer-*.spec.ts` |
| J-W21 | 研究包导出/导入/恢复 | `journey-restore-research.spec.ts` |
| J-W22 | 会话轨迹/压缩/上下文可读 | `journey-session-trajectory.spec.ts` |
| J-W23 | 设置页 19 组 + runner 覆盖 | `App.tsx:743-786,6179-6343` |
| J-W24 | 全局用量页 `/usage` | `UsagePage.tsx:960` |
| J-W25 | 登录页 `/login` | `LoginPage.tsx:65` |
| J-W26 | 全局搜索 Ctrl-K | `WorkbenchNavigation.tsx:256` |
| J-W27 | 设置→权限授予撤销 | `Permissions.tsx:73` |
| J-W28 | 服务端不可达/无 token/断线重连 | `App.tsx` 21 处吞异常 |

---

## 3. Desktop 用户旅程

`apps/desktop` 是渲染层；Electron 在 `application/`（`main.ts` 2291 行、`preload.ts` 293 行、41 个 IPC）。271 个 mock 身份跑在 Chromium + 1537 行**伪造 API** 上；**没有任何测试启动 Electron**。

| ID | 旅程 | 锚点 / 备注 |
|---|---|---|
| J-D01 | 启动/首启引导/无凭据 | `application/src/main.ts:342-359,1537-1555`；无 Electron 启动测试 |
| J-D02 | 账号登录/token 存储/刷新 | `main.ts:1644-1693`；真实凭据路径无 mock 测试 |
| J-D03 | 项目/会话 CRUD（reload 一致） | `sessions.spec.ts:56` |
| J-D04 | 消息 + 运行进度（SSE） | `failure-cards.spec.ts:102,266,383`（仅 3 个 SSE 夹具） |
| J-D05 | 权限批准/拒绝 | `permission.real.spec.ts:62`（`@real`，merge only） |
| J-D06 | 失败卡 + 重试 | `failure-cards.spec.ts:53-329` |
| J-D07 | 设置持久化与迁移（双语） | `settings.spec.ts:58,105` |
| J-D08 | Skill 导入/编辑 | `journey-desktop-skill-import-edit.spec.ts` |
| J-D09 | Specialist 开关 | `settings-interactions.spec.ts:170-371` |
| J-D10 | MCP 导入/控件/布局 | `mcp-*.spec.ts` |
| J-D11 | 远程主机（SSH）注册/使用/失败/指纹 | `remote-hosts.spec.ts:145-459` |
| J-D12 | 工作区预览/上传/导出到磁盘 | `previews.spec.ts`；导出到磁盘为缺口 |
| J-D13 | 会话导入拖放 | `session-import-drop.spec.ts:38-134` |
| J-D14 | 键盘可达性/焦点陷阱 | `settings-keyboard.spec.ts:86-223` |
| J-D15 | 离线/无服务端 | `boot.spec.ts:58-65`（sessionStorage 哨兵）；WEAK |
| J-D16 | 自动更新 | — | **产品未实现** |
| J-D17 | 深链接/协议注册 | `main.ts:163-170` 无 `open-url` | **产品未实现** |
| J-D18 | 导出/备份产物 | `export-preview-states.spec.ts`（仅预览态） |

---

## 4. 后端 API 能力域（services/api）

| ID | 能力域 | 分支数 | 关键实现 |
|---|---|---:|---|
| C-API-01 | 健康/引导 | 3 | `http/index.ts:1382,1357` |
| C-API-02 | 项目 CRUD + 删除影响 | 9 | `:1539,3402,3468,3475,3435` |
| C-API-03 | 会话生命周期 | 19 | `:3524,3781-3835,3681` |
| C-API-04 | 消息提交（SSE）+ run 创建 | 13 | `:5170,4290` |
| C-API-05 | run 读取/事件流/取消 | 13 | `:4285,4450-4462,4477,5159` |
| C-API-06 | Artifact 列表/版本/内容/provenance/diff/preview/批注 | 21 | `:4497,4565,4570-4648,3441,3460` |
| C-API-07 | 文件与工作区（含 CAS） | 13 | `:4079,5091,5128,4206,4188,5087` |
| C-API-08 | 权限请求/授予/decision/epoch | 8 | `:3950-4063` |
| C-API-09 | 模型/provider/用量/settings | 70 | `:2045-3372` |
| C-API-10 | MCP（sources/servers/OAuth/invocations/plans） | 20+9 | `:1892-2005`、`custom-mcp.ts:48-73` |
| C-API-11 | Skill（catalog/import/git/review/package） | 32 | `:2730-3059` |
| C-API-12 | Skill library 子路由 | 16 | `skill-libraries.ts:44-157` |
| C-API-13 | Specialist/subagent 配置 | 5 | `:2831-2854` |
| C-API-14 | Memory graph | 13 | `:2319-2353,4737-4901` |
| C-API-15 | 论文（列表/上传/vision） | 3 | `:3870-3912` |
| C-API-16 | Research package | 6 | `:1582-1892` |
| C-API-17 | Evolve | 9 | `:1507-4402` |
| C-API-18 | Runner 注册/连接/远程主机 | 7 | runners 路由族 |
| C-API-19 | 环境/执行就绪 | 4 | `execution-readiness.ts:38-41` |
| C-API-20 | 插件（manifest + SSE） | 5 | `plugins/http.ts:19-42` |
| C-API-21 | 配置请求面 | 11 | `configuration/http.ts:19-105` |
| C-API-22 | 诊断（error-diagnostics/agent-activity） | 23 | `:1470,4952-4990` |
| C-API-23 | 静态资源 | 1 | `:5211` |
| C-API-24 | 鉴权失败/未知路由/方法不匹配 | — | `:5207-5210` |

---

## 5. Agent / Tool / 权限

| ID | 场景 | 锚点 | 备注 |
|---|---|---|---|
| A-01 | 单轮：模型→工具调用→结果回历史→终答 | `native-agent/index.ts`、`runtime-core/src/runtime.ts:323` | 有 ST |
| A-02 | 首步工具可见性 | 同上 | 有 ST 断言 |
| A-03 | 多轮历史 / `finalMessages` 复用 | 同上 | 有 ST 断言 |
| A-04 | 工具参数校验（非法参数） | `packages/tools` | 需查 |
| A-05 | 权限判定（once/same-type/deny） | `packages/governance` | 无跨进程验证 |
| A-06 | allow 后是否**真的执行**到 Runner | governance→runner | **断链** |
| A-07 | 子代理派发/并发/maxTurns 截断 | `packages/orchestration` | 17 身份 `status:unreviewed` 排除 |
| A-08 | 上下文装配/预算/压缩→provider wire | `packages/context` | 无跨包验证 |
| A-09 | 工具输出截断与存储 | `packages/tools` | 单测 |
| A-10 | 循环守卫 | `packages/tools` | 单测 |
| A-11 | Agent 失败/超时/中断恢复 | `runs/index.ts` | 有 ST（CFG-*） |
| A-12 | 模型协议兼容（3 协议） | `protocol-compatibility.test.ts` | 12 个 ST |
| A-13 | 错误分类与重试边界 | `packages/model` | 单测为主 |
| A-14 | Swarm 专有（连续性/规划/压缩/重启） | `test/contract/jw-only/live.mjs` | 脚本，非计划身份 |
| A-15 | Specialist 运行时（Codex/Claude/ACP） | `specialist-runtime/*` | 7 个 ST |
| A-16 | Token/预算限额 | `packages/model`、quotas | 无端到端 |
| A-17 | 工具调用记录/审计可见性 | agent-activity 路由 | 有 journey 断言 |

---

## 6. Runner / Sandbox

`services/runner/src` 33 个测试文件**全部标注 `category:ut`**，其中 26 个声明 `sandbox:bubblewrap`（8 个 ST 身份也在其中）。这是本次审计最重要的分类发现。

| ID | 场景 | 测试锚点 |
|---|---|---|
| S-01 | 任务提交（HTTP）与请求校验 | `server.test.ts`（127 KB） |
| S-02 | 环境创建/托管 Python 基线 | `environment-store.test.ts`（65 KB） |
| S-03 | 文件系统隔离 / `/workspace` | `sandbox-launch.test.ts` |
| S-04 | 网络隔离（none/allowlist/私有地址） | `sandbox-network*.test.ts`、`egress-gateway.test.ts` |
| S-05 | 网络同意（用户批准主机） | `test/api/sandbox-network-consent-journey.mjs`（未进 CI） |
| S-06 | 环境变量过滤 | `sandbox-launch.test.ts` |
| S-07 | 资源限制（CPU/内存/工作区配额） | `resources.test.ts` |
| S-08 | 墙钟超时与强杀 | `execution-manager.test.ts` |
| S-09 | 取消（含进程组） | 同上 |
| S-10 | 孤儿进程回收 | 需确认 |
| S-11 | exit code / stderr 传播 | `direct-execution.test.ts` |
| S-12 | 沙箱内 artifact 写回 | `workspace-scan.test.ts` |
| S-13 | 失败后资源清理 | `execution-recovery.test.ts` |
| S-14 | 嵌套 namespace 拒绝 | `sandbox-launch.test.ts`、`specialist-launch.test.ts` |
| S-15 | Docker 后端 | `packages/executor`（`status:external`） |
| S-16 | macOS Seatbelt | `macos-seatbelt.test.ts`（`os:macos`） |
| S-17 | 重启恢复 | `execution-recovery.test.ts`、`recovery-runner-journey.mjs`（daily） |
| S-18 | 并发上限 | `execution-manager.test.ts` |
| S-19 | 远程 Runner（SSH） | `packages/executor`、`runner-location-journey.mjs`（daily） |
| S-20 | seccomp/能力探测 | `seccomp.test.ts`、`sandbox-capability` |
| S-21 | egress 代理/socket root | `egress-proxy.test.ts`、`egress-socket-root.test.ts` |
| S-22 | 执行审计 | agent-activity 路由 |

---

## 7. Workflow / 科研业务流程

| ID | 场景 | 测试锚点 |
|---|---|---|
| W-01 | Project→Session→提交→Run→终态 | journey + API |
| W-02 | 队列（同会话串行/阻塞） | `CFG-R16-A/F`（ST） |
| W-03 | 配置等待（5 类） | `p1-runtime.integration.test.ts` |
| W-04 | 审批后恢复同一 run（不重放副作用） | `agent-runtime.integration.test.ts` |
| W-05 | Stop 使 pending 决策失效 | 同上 |
| W-06 | SIGKILL 后恢复（durable approval） | 同上（CFG-T31） |
| W-07 | Idea Tree | journey + `idea-tree-l5` |
| W-08 | Evolve | journey + `evolve-*` |
| W-09 | 文献综述 | `literature-review-*.spec.ts` |
| W-10 | 研究团队（多 Specialist） | `science-research-team-real.spec.ts` |
| W-11 | 研究包导出/导入 | `journey-restore-research` |
| W-12 | Reviewer 自动审计 | `journey-reviewer-*` |
| W-13 | 交付结果（artifact 声明→可读） | `journey-deliver-result` |
| W-14 | 长任务后台继续/重进可读 | `agent-run-componentization` S4 |
| W-15 | BiomniBench-DA（L5，45 用例） | `biomnibench-da-swarm.spec.ts` |
| W-16 | DeepResearchBench（L4） | `deepresearchbench-swarm.spec.ts` |

---

## 8. 数据与 Artifact

| ID | 场景 | 状态 |
|---|---|---|
| D-01 | Artifact 登记（版本/来源 run） | 单测（端口全 fake） |
| D-02 | 内容寻址存储写读去重 | 集成级 UT（`cas` 9 文件 / 63 身份） |
| D-03 | Artifact 内容读取（HTTP） | API 层有 |
| D-04 | Provenance 记录与查询 | 单测 |
| D-05 | 版本 diff/批注 | journey |
| D-06 | 受治理下载/导出 | journey |
| D-07 | 删除级联 | API 部分；**UI 零点击** |
| D-08 | 数据一致性（JSON+sqlite 双写） | 单测 |
| D-09 | 事务/回滚 | `atomic-file.ts:53-69` |
| D-10 | 重启后数据可读 | 部分 |
| D-11 | 工作区配额/大文件 | 无测试 |
| D-12 | Artifact 权限 | 单 token 模型，无租户 |

---

## 9. 非浏览器旅程驱动（已实现、未进 CI）

`test/api/*.mjs`：**56 驱动 / 253 命名步骤 / 1,510 assert**；50 个带完整 E2E-META、44 个带 `Run:` 行、58 处写 `report.md`。它们启动真实 API/Runner CLI、以用户身份走 HTTP、断言最终状态并清理。

| 组 | 驱动数 | 代表 |
|---|---:|---|
| 配置面（model/provider/mcp/memory/reviewer/runner/web/proxy） | 28 | `configuration-mcp-header-credential.mjs`（42 assert） |
| 执行/沙箱（direct/detached/remote/sandbox-disconnect/network-consent/npu-broker） | 7 | `sandbox-network-consent-journey.mjs` |
| 工作区/子工作区/数据可见性 | 3 | `child-workspace-journey.mjs`（98 assert） |
| 协议/模型 | 4 | `model-protocol-journey.mjs` |
| 原子性/竞争 | 3 | `provider-model-cache-race.mjs` |
| 健康/启动依赖/脱敏 | 4 | `source-start-dependency-journey.mjs` |
| 其他 | 7 | `specialist-runtime-journey.mjs` |

除 `runner-location-journey.mjs`（仅 daily，且位于 UT 作业）外，**无任何 CI 入口引用**。

---

## 10. Python 科研服务

| ID | 服务 | 测试规模（静态函数数） |
|---|---|---|
| P-01 | gateway（协议/工具/URL/架构边界） | 70（5 文件） |
| P-02 | paper（PDF 提取） | 3（1 文件） |
| P-03 | evolve（演化/评分/预算/候选） | 521（25 文件） |
| P-04 | memory-graph（图谱/网页证据） | 201（10 文件），77 身份 `status:external` |
| P-05 | adapter（Swarm/实时网关/真实 LLM） | 261（16 文件），8 身份 external/real |

> 未能实际收集（5 个 venv 缺失）。静态函数计数，参数化会放大。**不得**据此得出"Python 覆盖良好"。

---

## 11. 可靠性 / 并发 / 恢复 / 分发

| ID | 场景 | 状态 |
|---|---|---|
| R-01 | API 崩溃 → interrupted 且原因可读 | 有 ST |
| R-02 | Runner 重启后任务恢复 | UT（bubblewrap） |
| R-03 | 重复提交/幂等 | **缺口**（无幂等键） |
| R-04 | 并发 run 竞争 | 部分 |
| R-05 | SSE 断线重连 | journey 有 |
| R-06 | 沙箱不可用降级提示 | 部分 |
| R-07 | 只读/不可写数据目录 | UT（launcher preflight） |
| R-08 | 二进制四入口 smoke | 有 |
| R-09 | Docker 部署契约 | 有 |
| R-10 | Windows 安装包 | 有（daily/release） |
| R-11 | macOS DMG + 启动性能预算 | 有（daily/release） |
| R-12 | 性能/负载 | **缺失** |
| R-13 | 长时间稳定性 | **缺失** |

---

## 12. 场景统计口径（供 03/05/07 引用）

| 模块 | 场景数 |
|---|---:|
| Web 用户旅程（J-W） | 28 |
| Desktop 旅程（J-D，含 2 个产品未实现） | 18 |
| API 能力域（C-API） | 24 |
| Agent/Tool/权限（A） | 17 |
| Runner/Sandbox（S） | 22 |
| Workflow/科研（W） | 16 |
| 数据/Artifact（D） | 12 |
| 非浏览器旅程（N，按组） | 12 |
| Python 服务（P） | 5 |
| 可靠性/分发（R） | 13 |
| **合计** | **167** |

**口径声明**：
1. 167 是**业务场景**分母，不是用例数。覆盖率 = 有有效验证的场景 / 有效分母（165，扣除 2 个产品未实现）。
2. **"ST 用例"是另一个单位**：当前有效 ST 用例 614（见 03 §1.2）。
3. 2,000 目标按"场景 × 维度展开"在 05 中评估，禁止把同一场景的重复参数组合计入。
4. 本表不含"代码中找不到实现"的幻想场景；`J-D16/J-D17` 标为产品未实现，不计入测试缺口。
## 8. Desktop 设置逐页走读与新增 ST 规模

本节只统计 Desktop/Electron/API/Agent/Runner 链路；Web 应用设置页不在本轮范围。计数规则是：只有会改变最终业务状态、权限、错误结果、恢复行为或持久化结果的路径才算独立 ST；同一业务场景中的中英文切换、不同列表项和同一校验器的重复值不机械拆分。

### 8.1 可见设置页矩阵

| 页面 | 代码入口 | 静态控件声明 | 当前直接 UI ST | 缺少的主路径 | 缺少的边界/错误/恢复/联动 | 建议新增 |
|---|---|---:|---:|---:|---:|---:|
| 通用 | `apps/desktop/src/views/settings/GeneralSettings.tsx` | 2 | 1 | 3 | 7 | **10** |
| 模型 | `ModelSettings.tsx`、`ModelForm.tsx` | 22 | 5 | 14 | 32 | **46** |
| 技能 | `SkillsSettings.tsx`、`SkillForm.tsx`、`AbilityPicker.tsx` | 14 | 8 | 17 | 38 | **55** |
| MCP 服务器 | `system/McpServers.tsx` | 29 | 8 | 20 | 45 | **65** |
| 专家 | `system/Specialists.tsx`、`SpecialistForm.tsx`、`AbilityPicker.tsx` | 24 | 4 | 12 | 26 | **38** |
| 网络/沙箱 | `NetworkSettings.tsx` | 3 | 0 | 8 | 20 | **28** |
| 远程/Runner/NPU | `RemoteHosts.tsx`、`RunnerResources.tsx`、`RuntimeSettings.tsx` | 44 | 14 | 24 | 44 | **68** |
| 科学记忆 | `system/MemorySettings.tsx`、`MemoryStatus.tsx` | 2 | 0 | 5 | 15 | **20** |
| 超时 | `system/Timeouts.tsx` | 2 | 3 | 7 | 18 | **25** |
| 设置壳层/导航 | `SystemSettingsDialog.tsx`、`rows.tsx`、`ListSelect.tsx`、`SettingsModal.tsx` | 10 | 3 | 6 | 14 | **20** |
| **可见设置小计** |  | **152** | **46** | **116** | **259** | **375** |

`静态控件声明`包含共享组件在源码中的定义，因此页面合计与 01 中的 142 个原始 JSX 标签之间相差 10 个共享行为声明；两者是不同统计口径，不重复计入 ST。

### 8.2 API 已有、Desktop 设置 UI 未挂载的配置面

| 配置面 | 代码证据 | 当前状态 | 缺失的独立 ST | 建议新增 |
|---|---|---|---:|---:|
| 全局/项目/会话 Runtime 覆盖 | `api/settings.ts:getGlobalSettings/putGlobalSettings/getProjectSettings/putProjectSettings`；`packages/schema/src/runtime-settings.ts` | API 和 schema 已有，设置导航未提供编辑页；Composer/Workspace 只读部分有效值 | 45 | **45** |
| Proxy 注册表与 MCP Proxy Policy | `api/settings.ts:getProxySettings/createProxyServer/updateProxyServer/deleteProxyServer/updateMcpProxyPolicies`；`packages/schema/src/proxy.ts` | API 已有，无 Desktop 设置页 | 30 | **30** |
| Quota | `getQuotaSettings/updateQuotaSettings`；`SystemQuotaSettings` 五个字段 | API 已有，无 UI | 20 | **20** |
| 环境源 | `getEnvironmentSource/updateEnvironmentSource`；`packages/schema/src/environment.ts` | API 已有，Runner 安装链路读取，设置页未挂载 | 12 | **12** |
| Idea Tree | `getIdeaTreeSettings/updateIdeaTreeSettings`；`packages/schema/src/runtime-settings.ts` | API/schema 已有，Desktop 没有编辑页 | 35 | **35** |
| Desktop Web Search 配置 | `getWebSettings/updateWebSettings`；`packages/schema/src/web.ts` | 这是客户端对应的后端配置，Web 应用本身排除；Desktop 当前无设置页 | 25 | **25** |
| Usage/Session Management/Export History | Desktop API 有 usage、session、artifact、export 读写入口，但没有集中设置页 | 需按筛选、空态、下载/取消、失败和 reload 组织 | 30 | **30** |
| **API-only 小计** |  | 20 个设置 API 函数未进入当前设置导航 | **197** | **197** |

### 8.3 用户主链及后端配套

| 链路 | 需要闭合的真实边界 | 建议新增 |
|---|---|---:|
| 登录/启动/Setup Wizard/Electron 冷启动 | token 恢复、失效、离线、健康检查、模型配置、重启后凭据 | 24 |
| 创建项目 → 创建会话 → 发送消息 → 流式结果 | Project/Session/POST messages/SSE/最终标题和 reload；一个完整旅程计 1 个主场景 | 28 |
| 运行中取消、权限卡、重试、失败恢复 | API 状态、Runner 执行、SSE 中断、取消幂等、重试不重复写 | 36 |
| Workspace/Artifact/Provenance/导出 | 上传冲突、CAS 字节、版本、下载取消、删除级联和 reload | 28 |
| Agent → Tool → Runner → Sandbox → Artifact | allow/deny、真实进程、网络策略、超时、资源限制、清理和最终状态 | 40 |
| **主链小计** |  | **156** |

因此，本轮基于代码分支和实际 UI/API 入口得到的**最低新增量为 375 + 197 + 156 = 728 个独立 Desktop/API/Electron ST**。这不是把每个按钮乘以 4，而是把主路径、边界、错误、恢复、权限、取消、reload 和后端最终状态分别计入。

### 8.4 重点页面的边界清单

- **通用**：中文→英文和英文→中文合并为一个场景；补本地 locale 缺失/非法值回退、菜单 Escape、键盘选择、引导重放、reload。
- **模型**：预设/自定义三种协议、token 可选/必填、模型发现空列表、重复模型、非法 URL、API key 替换/清空、连接测试的授权/404/限流/超时/无效响应、保存后默认模型、删除默认模型和跨页 reload。
- **技能**：JiuwenSwarm 内置/本地/ScienceDiscovery 同名技能分离；启停失败回滚、批量操作部分失败、创建字段空值/超长/重复、详情读取失败、刷新失败保留旧列表、关闭表单不写入。
- **MCP**：STDIO/HTTP/SSE 分支，命令/参数/cwd、URL、headers/env、OAuth secret 保留/清空/替换、timeout 最小值、测试成功/拒绝/超时、启停、重复名称、删除确认和取消。
- **专家**：native/Codex/Claude Code/ACP、模型字段条件出现、完全访问/特定能力、AbilityPicker 的空选/全选/删除/重复、内置专家只读/禁用、姓名/描述/指令长度上限、保存失败留在表单。
- **网络**：none/domain-allowlist/open、开放网络二次确认、空白域名、IP/路径/非法端口/重复域名/wildcard、保存失败回滚、权限 epoch 与持久 kernel 清理、reload。
- **远程/Runner**：SSH/直接 Runner、密码/私钥/known-host、生成密钥、ssh_config 导入、连接/断开/重试/日志、重复 alias、端口边界、项目 allowlist、磁盘/NPU 无数据和失败、NPU 选择原子保存。
- **科学记忆**：enabled、local/Neo4j、凭据缺失/错误、health 状态、重试、关闭后读写短路但数据保留、reload。
- **超时/配额**：每个字段的空值、0/unlimited、负数、小数、最小/最大、并发写、字段间约束、失败恢复和 reload。



## 9. 二次全代码走读的客户端覆盖审计

728 条首轮清单展开后，继续逐项核对了 Desktop 的 全部 Desktop 视图文件、17 个客户端 API 模块、Electron pplication/src/main.ts 与 preload.ts 的 IPC、services/api 的 174 个 API 路由字面量、Runner/Sandbox/Agent 入口以及现有 Desktop/Electron 测试。二次复核确认遗漏 815 条：Evolve/Idea/Reviewer/研究包、配置请求、搜索/usage、Electron 生命周期与 safeStorage、API 错误矩阵、真实 Runner 执行和可靠性/CI 结果链路。逐条 ID 位于 05 第 10 节。

因此，728 只能表示首轮设置与主链清单；当前代码状态下应补 **1,543 条唯一 ST**，另有 56 个已有 API journey 需要激活。Web 仍排除。


---

## 9. 后端全量走读后补充的业务链路

前述 728/815 条主要展开了桌面设置、Electron、客户端 API、Agent/Runner 主链；这还不能证明后端完整。继续读取 services/api/src/http/index.ts 以及其调用的 store/service/provider 后，确认以下实际后端链路需要单独计入 ST：

| 业务域 | 真实入口 | 关键最终状态 |
|---|---|---|
| Reviewer 审查 | /api/sessions/:id/reviewer-specialist/review、cancel、reviewer-audit-tasks、review-feedback、全局/Session settings | task/checkpoint/review feedback/staleness/取消与重启恢复 |
| Evolve | /api/evolve/init、status、runs/events/candidate/stop/retry、internal runner proxy | run/events/candidate/CAS snapshot/sidecar failure/terminal |
| Research Package | project research-package preview/inspect/export/import、session continuation/branch | archive 字节、CAS hash、snapshot、trajectory、read-only/取消/恢复 |
| MCP | source/status/tools、invocations、artifact plans/jobs、custom server、OAuth/fetch | source availability、secret/OAuth 生命周期、invocation terminal、artifact provenance |
| Agent/模型网关 | create-agent-run、bridge、chat completions、skills、trajectory、deadline、consent | token/usage/tool execution/child progress/cancel/timeout/provenance |
| 配置激活 | configuration preflight/request decision、provider/model/MCP/memory/reviewer/runner adapters | revision、digest、credential、outbox、runtime reload、回滚 |
| Store/Artifact/CAS | SessionStore、workspace revision、artifact publish/materialize/provenance、usage | 事务、原子文件、版本头、hash/size、删除级联、重启一致性 |
| Runner/可靠性 | health、scheduler recovery、workspace events、notification resume、remote runner | reconnect、orphan recovery、SSE replay、终态事件、资源清理 |

这些链路与客户端清单去重后新增 290 条，逐条代码入口和现有证据见 05 第 11 节。Web 应用链路继续排除。

