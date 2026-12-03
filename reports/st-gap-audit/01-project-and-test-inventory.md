# 01 · 项目架构与测试资产盘点

> 审计对象：`D:\work\agent\ci_bench\st-analysis\sciencediscovery`
> 审计提交：`ce1635631d44d127f1ae677180777a633624ca01`（分支 `ci/st-analysis`；`git log -1`：2026-11-30 22:51:49 +0000，`fix(api): record a stop the sidecar did not accept`）
> 审计日期：2026-12-01 · 只读审计 · 未修改生产代码、测试、测试配置、CI 或依赖

---

## 0. 审计基线与可信度边界

### 0.1 本机可执行能力（决定哪些结论是"实测"）

| 能力 | 状态 | 影响 |
|---|---|---|
| Node.js | `v26.13.0`（`engines: >=22.19.0`） | 可运行 Node 侧发现命令 |
| pnpm | `11.1.2`（与 `packageManager` 一致） | 可用 |
| Python | `3.12.10` | 可用，但**五个服务 venv 全部缺失** |
| `services/{paper,gateway,memory-graph,evolve,adapter}/.venv` | 全不存在 | **Python 身份无法收集**（`PYTHON_COLLECTION_FAILED`） |
| Playwright 环境 | `.e2e/node_modules` 存在；`test/node_modules` 软链缺失 | 浏览器身份需临时补链（§5.4，已回滚） |
| 运行中的栈 | 无 | 所有 ST/E2E **未执行** |
| 真实模型凭据 | 无（审计禁止调用付费模型） | 所有 `model:real` **未执行** |

证据分级：**【实测】**（仓库自带只读发现命令冻结出的身份集）、**【读码】**（`path:line`）、**【未验证】**（需运行才能确认，标 `NOT_VERIFIED`/`UNKNOWN`，不推断为通过）。

### 0.2 工作区脏状态（审计开始时）

4 个未跟踪文件，均非项目资产、不计入统计：`ST-TEST-CASE-INVENTORY.md`（前序会话的 ST 清单，本次仅作"待验证声明"交叉核对）、`.recon-settings-output.txt`、`.tmp-recon-home.png`、`apps/desktop/e2e/recon-temp.spec.ts`（前序侦察临时 spec）。

> 审计期间另有**并发会话**在同一工作区产生/删除文件：`ST-MISSING-ST-COVERAGE-REPORT.md`（15:13 出现）以及 `reports/st-gap-audit/` 内的文件被反复改写（详见 07 §10.3）。本审计未创建、未删除这些外来文件。

---

## 1. 仓库结构（实际扫描）

```
sciencediscovery/
├── apps/web/            React + Vite Web 客户端（208 个 ts/tsx，54,486 行）
├── apps/desktop/        Desktop 渲染层（React/Vite），不是 Electron 主进程
├── application/         Electron 外壳（sd-shell；main.ts 2291 行 / preload.ts 293 行 / 41 个 IPC 通道）+ 34 个测试文件
├── services/
│   ├── api/       控制面 API（Node，271 处分发分支 ≈ 332 条路由）
│   ├── runner/    执行面（Node，bubblewrap/seatbelt/docker）
│   ├── launcher/  启动编排与 preflight
│   ├── gateway/   Python 模型网关
│   ├── paper/     Python PDF 解析
│   ├── evolve/    Python 自演化（RSI）
│   ├── memory-graph/ Python 记忆图谱（Neo4j 可选）
│   └── adapter/   Python ↔ JiuwenSwarm 适配
├── packages/       33 个共享包（约 63.8k 行源码）
├── config/  scripts/  skills/(16)  jiuwen_swarm/(补丁)
├── test/           跨产品 E2E 资产（§5）
├── .ci/            CI 工具链（选择器/层执行器/矩阵/报告/契约守卫，73 文件）
├── .github/workflows/  6 个工作流
├── docs/           中英双语文档
└── reports/st-gap-audit/   本次审计产出
```

### 1.1 规模量化【实测/读码】

| 维度 | 数量 | 证据 |
|---|---:|---|
| `packages/*` / `services/*` | 33 / 8 | 目录枚举 |
| Node/TS 测试文件 | **877** | 递归枚举，排除 `node_modules`/`dist`/`.e2e`/`.venv` |
| Python 测试文件 | **58**（服务 tests 目录；广义 test-like 扫描为 82） | `services/*/tests/test_*.py` |
| Playwright spec | **142** | web 100 / desktop 35 / desktop-real 6 / desktop-stack 1 |
| 工作流 | 6 | `ci.yml` 1346 行、`real-e2e.yml` 340、`manual-validation.yml` 245、`release.yml` 229、`nightly.yml` 159、`package.yml` 35 |
| `.ci/` 文件 | 73（含 24 个 `*.test.mjs`） | 目录枚举 |
| 产品源文件被测面 | 963 源 / 314 已映射 / 649 未映射 / 31 高风险未映射 | `.ci-results/source-test-inventory.json` |

---

## 2. 运行时架构

```mermaid
graph TD
  subgraph Client["客户端"]
    WEB["apps/web React SPA"]
    DESK["apps/desktop 渲染层 :4175"]
    SHELL["application/ Electron 41 IPC"]
    DESK --> SHELL
  end
  subgraph Control["控制面"]
    API["services/api node:http 单 bearer token ≈332 路由"]
    LAUNCH["services/launcher preflight/进程编排"]
  end
  subgraph Exec["执行面"]
    RUNNER["services/runner 沙箱 bubblewrap/seatbelt/docker"]
    SBX["packages/sandbox-capability"]
    EXEC["packages/executor 远程 SSH/docker"]
  end
  subgraph Agent["Agent/模型"]
    SWARM["JiuwenSwarm (外部, 固定版本)"]
    GW["services/gateway (Py)"]
    NATIVE["services/api/native-agent"]
  end
  subgraph Science["科研能力"]
    PAPER["services/paper (Py)"]
    EVOLVE["services/evolve (Py)"]
    MEM["services/memory-graph (Py)"]
  end
  subgraph Store["持久化"]
    DATA[("DATA_DIR JSON-per-entity + catalog.sqlite")]
    CAS[("packages/cas 内容寻址")]
  end
  WEB -->|"HTTP + SSE, Bearer"| API
  SHELL --> API
  API --> RUNNER
  API --> GW
  API --> NATIVE
  API --> SWARM
  API --> PAPER
  API --> EVOLVE
  API --> MEM
  RUNNER --> SBX
  RUNNER --> EXEC
  RUNNER --> CAS
  API --> DATA
  API --> CAS
  LAUNCH --> API
  LAUNCH --> RUNNER
```

**核心调用链**【读码】：

```
用户输入 → apps/web(App.tsx) / application 渲染层
 → POST /api/sessions/:id/messages (SSE)        services/api/src/http/index.ts:5170
 → run 创建 (queued)                            services/api/src/runs/index.ts
 → Agent 执行（native loop 或 JiuwenSwarm）      services/api/src/native-agent/ · services/adapter
 → 模型调用                                      packages/model → gateway/Swarm/provider
 → 工具选择与权限                                 packages/tools · governance · workspace
 → Tool 执行 → Runner                            services/api → services/runner (runner token)
 → 沙箱内真实进程                                 bubblewrap：/workspace 绑定、网络策略、env 过滤
 → 结果/日志回传 → SSE 事件
 → Artifact 登记                                 artifact-manager → cas → catalog
 → 终态 completed|failed|cancelled|interrupted   CAS 写入
 → 查询 /api/sessions/:id/artifacts 等 → 前端展示（预览/provenance/trajectory）
```

### 2.1 端口与隔离

| 用途 | 默认 | E2E 层 |
|---|---|---|
| API/Web | `4310` | `4410`（`SCIENCE_AGENT_PORT`） |
| Runner | `4311` | `4411`（且必须同时设 `SCIENCE_AGENT_RUNNER_URL`，API 不读 PORT） |
| memory-graph | `17774` | 同 |
| Desktop | `4175`（mock）/ `4176`（real） | 同 |
| 数据目录 | `.sciencediscovery-data` | `.e2e-data`（`SCIENCE_DISCOVERY_DATA_DIR`） |

证据：`.agents/skills/e2e-testing/SKILL.md:170-183`、`docker-compose.yml:50,54`、`apps/desktop/e2e/playwright.config.ts:60-62`。

### 2.2 部署与交付形态

| 形态 | 入口 | 门禁 |
|---|---|---|
| 本地源码栈 | `scripts/start-stack.sh --mode local` | 无 CI 作业 |
| Docker 单容器 | `docker-compose.yml` | `ci.yml` `docker`（PR/daily/release，**不含 merge**） |
| Linux 单文件二进制 | `scripts/package-binary-release.sh` | `ci.yml` `binary`（双架构 + 四入口 smoke） |
| Windows NSIS | `scripts/package-sd-windows.sh` | `ci.yml` `windows-desktop`（daily/release/package） |
| macOS ARM64 DMG/ZIP | `application/scripts/build-mac-from-scratch.sh` | `ci.yml` `macos-desktop` |
| 账号服务 | 外部 `sciencediscovery.openjiuwen.com/accounts` | 无 CI 作业 |

---

## 3. 外部依赖与 Mock/Real 边界

| 依赖 | 使用点 | 测试处理 | 证据 |
|---|---|---|---|
| LLM Provider | `packages/model`、`services/gateway` | `model:mock` 本地 SSE stub；`model:real` 显式 opt-in | `test/api/agent_loop_smoke.ts:29-45`、`profiles.mjs:25,28` |
| JiuwenSwarm | `services/adapter`、agent turns | `swarm:required` + `scripts/with-jiuwenswarm.sh` | `ci.yml:291-309`、`MIGRATION.md:107-118` |
| Neo4j | `services/memory-graph` | `status:external`（77 身份排除） | `MIGRATION.md:68` |
| 科研 MCP | `packages/mcp-sources`、gateway tests | 浏览器网络守卫；后端仅本地桩 | `SKILL.md:481-497` |
| Ascend NPU | `runner/workloads/npu-smoke-test.py` | `npu:required` + `CI_ALLOW_NPU=1` | `MIGRATION.md:73` |
| Docker/SSH | `packages/executor` | `status:external` | `MIGRATION.md:69` |
| 汇率 API | `SCIENCE_AGENT_USAGE_EXCHANGE_RATE_URL` | 无测试 | `docker-compose.yml:100-106` |
| 账号/登录 | `apps/web` `/login` | **无任何测试** | 03 §3.1 J-W25 |

**结论**：外部依赖处理分三层且互不覆盖——浏览器层有 fail-closed 网络守卫，Node 层靠 stub + 标签排除，Python 层靠 `status:external` 排除。

---

## 4. 测试框架（多套并存）

| 体系 | 框架 | 入口 | 身份数【实测】 | 范围 |
|---|---|---|---:|---|
| A Node 单元/集成 | `node:test` + tagged 注册器 | `pnpm ci:ut` | **8,251**（收集 8,308） | packages/services/.ci/scripts/apps tests |
| B Python | pytest / unittest | `shared.mjs` 的 5 个 pythonProjects | **UNKNOWN(BLOCKED)**；静态函数 1,056 | `services/*/tests` |
| C Web 浏览器 | `@playwright/test`（钉版） | `pnpm ci:e2e` → `.ci/run-e2e.sh` | **196** mocked / **70** real | `test/*.spec.ts`（100） |
| D Desktop 浏览器 | 同版本，独立配置 | `.ci/run-desktop-e2e.mjs` | **271** mocked / 14 `@ui-st` 子集 / **8** real | `apps/desktop/{e2e,e2e-real,e2e-stack}` |
| E 非浏览器旅程 | 自研 `assert` + 步骤表 + `report.md` | `node test/api/<x>.mjs` | **56 驱动 / 253 步骤 / 1,510 assert** | `test/api/*.mjs` |
| F CI 自测 | `node --test` | `check:tagged-selftest` / `ci:selftest` | 7 文件 + 24 文件 | tagged 机制与 `.ci` |
| G 文档检查 | markdownlint + 链接检查 | `check:docs` | 1 命令 | `docs/**` |
| H Electron 外壳 | `node:test`（`application/test`） | `pnpm --dir application test` | **425**（34 文件） | 主进程/IPC |

### 4.1 四套并行基础设施

| 维度 | A（Node tagged） | C（Web E2E） | D（Desktop E2E） | E（非浏览器旅程） |
|---|---|---|---|---|
| 身份注册 | `createTest(import.meta.url,{tags})` | `test(title,{tag})` + E2E-META | `test(title)` + `@mocked/@ui-st` | 脚本内 `steps[]` |
| 选择 | 标签表达式（`profiles.mjs`） | Playwright grep + `SCIENCE_TAG_PLAN` | `--grep` + `CI_DESKTOP_SPECS` | **无选择器** |
| 结果 | TAP → `summary.json` | `results.json` + HTML + journey report | `playwright-results.json` + `desktop-*.json` | 自写 `report.md`（无机器可读） |
| 进 CI | 是 | 是（mocked，条件化） | 是（条件化） | **55/56 无引用** |
| 环境 | 共享 runner | 自起隔离栈 | 独立 Vite + 假 API（1537 行） | 自起真实 API/Runner CLI |

---

## 5. 测试资产清单

| 路径 | 内容 | 是否被计划收集 |
|---|---|---|
| `packages/*/src/**/*.test.ts` | 31 包（134 文件 / 1,030 身份） | 是 |
| `services/*/src/**/*.test.ts` | API 249 文件 / 2,536 身份；Runner 33 文件 / 442 身份 | 是 |
| `services/*/tests/test_*.py` | 58 文件 | 是（本机 BLOCKED） |
| `apps/web/tests/**` | Web Node 测试 | 是 |
| `apps/desktop/tests/**` | 173 文件 / 1,933 身份 | **部分（16 文件 / 128 身份缺 `category` → 静默丢弃）** |
| `application/test/**` | 34 文件 / 425 身份 | **否（仅 daily/release 的 `windows-desktop`）** |
| `test/*.spec.ts` | 100 spec / 196 mocked + 70 real | 是 |
| `test/api/*.mjs` | 56 驱动 | **否（55 无引用）** |
| `test/api/{run_m1_smoke.sh,run_real_smoke.sh}` | 适配器 smoke | `st-real`（opt-in） |
| `test/api/{embedded-swarm-*.py}` | 2 个 | **否** |
| `test/contract/**` | Swarm 契约（`*.test.mjs` 在计划内；`jw-only/live.mjs` 由 `run-e2e.sh` 跑） | 部分 |
| `test/benchmarks/**` | Biomni/DRB 基准 | L4/L5 |
| `apps/desktop/e2e/**` | 35 spec / 271 身份 + 1537 行假 API | 条件化 |
| `apps/desktop/e2e-real/**` | 6 spec / 8 身份 | L3 only |
| `apps/desktop/e2e-stack/**` | 1 spec | **否** |
| `.ci/*.test.mjs`、`scripts/*.test.mjs`、`scripts/binary-release/*.test.mjs` | CI/发布自测 | 是 |
| `test/support/tagged/tests/*.test.mjs` | 选择器/调度回归（7） | 是（经 `check:tagged-selftest`） |
| `config/test/*.test.mjs` | 构建配置 | 是 |

### 5.1 共享夹具
`test/helpers/{e2e,journeys,journey-report}.ts`（网络守卫/用户动作库/步骤报告）、`test/support/tagged/*`（schema/选择/冻结/收集/执行/重试/报告）、`apps/desktop/e2e/fixtures.ts`（1537 行假控制面）、`test/fixtures/unavailable-runner.test.mjs`（故障注入）。

### 5.2 环境启动脚本
`scripts/start-stack.sh`（人用）、`.ci/run-e2e.sh`（22.6 KB，mocked 栈生命周期）、`scripts/with-jiuwenswarm.sh`、`.ci/use-local-swarm-cache.sh`、`.ci/prepare-real-research.sh`、`test/sync-e2e.mjs`、`test/api/run_m1_smoke.sh`、`docker-compose.yml`。

### 5.3 CI 工作流

| 工作流 | 触发 | 关键作业 |
|---|---|---|
| `ci.yml` | `pull_request`/`merge_group`/`workflow_dispatch`/`workflow_call` | policy, l1, ut, coverage, st, e2e-plan, e2e, desktop-mocked, binary, docker, windows-desktop, macos-desktop, merge-gate |
| `real-e2e.yml` | 被 `ci.yml` 调用 | real-plan, real-e2e, desktop-real, real-report |
| `nightly.yml` | cron 16:00 UTC + dispatch | guard → `ci.yml(daily)` |
| `release.yml` | tag + dispatch | `ci.yml(release)` + draft Release |
| `package.yml` | dispatch | `ci.yml(package)` |
| `manual-validation.yml` | dispatch | **独立** L5 real 流水线（无 L1/UT/ST/mocked/desktop） |

### 5.4 为"可收集"做的唯一环境动作（已回滚）

仓库要求 `.e2e` 安装后建立 `test/node_modules → .e2e/node_modules`，本机缺失。为取得**真实**浏览器身份，临时创建 3 个 junction（`test\node_modules`、`apps\desktop\e2e\node_modules`、`apps\desktop\e2e-real\node_modules`），收集后立即删除；`Compare-Object(git-before, git-after)` 无差异。

---

## 6. 盘点结论（六条）

1. **总量极大、层次极不均**：Node 8,376 identities + Python ≥1,056 functions + 浏览器 546 identities；但 `category:st` 只有 **68**。
2. **"系统测试"分散三处**：`category:st`（68）、`category:e2e`（196+271）、`test/api/*.mjs`（56 驱动 / 253 步骤，未进计划）。
3. **高价值系统测试被误分类**：`services/api/src/server.test.ts`（10,309 行 / 135 身份 / 232 个 `/api/...` 字面量）标 `category:ut`。
4. **写了但没人跑**：55/56 个 `test/api/*.mjs`、2 个 `embedded-swarm-*.py`、`e2e-stack/custom-mcp.spec.ts`、16 个缺标签 Desktop 文件（128 身份）。
5. **跑了但不进 PR 门禁**：`application/`（425 身份）、`desktop-mocked`（PR 默认 `none`）、`desktop-real`（仅 merge）。
6. **Python 侧本次无法收集**：身份数、跳过情况、是否覆盖系统边界均为 **UNKNOWN**，不得据此判断通过。

---

## 7. 复现命令

```bash
CI_RESULTS_DIR=<可写目录> node test/support/tagged/shared.mjs list --slice l1   # 4
CI_RESULTS_DIR=<可写目录> node test/support/tagged/shared.mjs list --slice st   # 68 / 68 catalog
CI_RESULTS_DIR=<可写目录> node test/support/tagged/shared.mjs list --slice ut   # 本机在 Python 收集处失败；node 部分已写出
cd .e2e && node node_modules/@playwright/test/cli.js test --list --project=mocked   # 196 / 89 files
cd .e2e && node node_modules/@playwright/test/cli.js test --list --project=real     # 70 / 13 files
node .e2e/node_modules/@playwright/test/cli.js test --config apps/desktop/e2e/playwright.config.ts --list        # 271 / 35
PLAYWRIGHT_GREP=@ui-st node .e2e/node_modules/@playwright/test/cli.js test --config apps/desktop/e2e/playwright.config.ts --list  # 14 / 6
node .e2e/node_modules/@playwright/test/cli.js test --config apps/desktop/e2e-real/playwright.config.ts --list   # 8 / 6
```

工作副本：`_audit-tmp/ci-results/{l1,st,ut}/tagged/{plan,catalog,node-catalog}.json`、`_audit-tmp/pw-*.txt`、`_audit-tmp/desktop-*.txt`、`_audit-tmp/notes/*.md`（仓库外）。


## 9. 客户端深度扩展审计（2026-12-01）

本节是本轮用户反馈后的补充审计，口径只统计 Desktop 渲染层、Electron 外壳以及它们依赖的 API/Agent/Runner/Sandbox 链路；`apps/web` 的 196 个 mocked 和 70 个 real 身份不进入本轮新增量。

### 9.1 Desktop 设置真实入口

`apps/desktop/src/views/SystemSettingsDialog.tsx` 当前注册的分组只有 9 个：

| 分类 | 分组 |
|---|---|
| 系统 | 通用 |
| 智能 | 模型、技能、MCP 服务器、专家、科学记忆 |
| 连接 | 网络、远程 |
| 工作区 | 超时 |

源码没有发现此前报告中所写的 16 组设置入口。代理、配额、环境源、Idea Tree、Web Search、运行时覆盖等能力在 schema/API 中存在，但当前 Desktop 设置导航没有挂载对应页面；这些能力在本轮单列为“API 已有、UI 未挂载”的缺口，不能按“页面已经覆盖”计算。

### 9.2 控件与 API 资产

对 `SystemSettingsDialog.tsx`、`apps/desktop/src/views/settings/**` 以及复用的 `ModelForm.tsx` 做静态计数，得到：

| 资产 | 数量 | 口径 |
|---|---:|---|
| 设置相关 TSX 文件 | 16 | 含对话框、页面、表单和共享控件 |
| JSX 控件声明 | 142 | `button/input/select/textarea/Switch/ListSelect/Select/Pills` 去重前的源码声明；动态列表项不按数据条数展开 |
| `api/settings.ts` 导出函数 | 49 | 设置 API 封装总量 |
| 当前设置源码直接使用的 `api/settings.ts` 函数 | 29 | 其余 20 个见 02 的 API-only 矩阵 |
| `api/models.ts` / `api/remote.ts` 导出函数 | 22 | 模型配置、远端 Runner、密钥浏览等 |
| 当前设置/模型/远端 UI 直接触达的客户端 API 函数 | 51 | 同一函数只计一次 |
| 设置相关 Desktop UI ST | 46 | `settings-interactions.spec.ts` 30、`settings.spec.ts` 2、`remote-hosts.spec.ts` 14 |
| 设置相关 Component/UT | 56 | `settings-pages.test.tsx` 46、`runner-resources.test.tsx` 10 |
| API wrapper tests | 15 | `api-settings.test.ts`；验证请求形状，不等于真实 API ST |

142 个控件声明不是 142 个 ST。一个控件至少要经过成功写入、非法输入、失败回滚、重试、取消/关闭和 reload 读取中的相关状态；动态的模型、技能、MCP、专家、远端 Runner 列表还要按生命周期行为扩展。

### 9.3 Electron 外壳边界

现有 Desktop Playwright 主要通过 `apps/desktop/e2e/fixtures.ts` 的约 1,537 行 mock API 驱动渲染层。当前没有发现任何 Desktop E2E 真正启动 Electron 外壳并验证 IPC、safeStorage、下载字节、窗口/托盘状态的证据；外壳相关资产位于 `application/src/**` 与 `application/test/**`，约 34 个测试文件、约 425 个身份只在 daily/release 相关场景使用。外壳链路必须单独计入后续 ST，不能由浏览器 mock 测试代替。



---

## 9. 后端代码资产全量复核补充

本轮继续核对后端真实代码，而不是仅按测试目录推导：services/api/src 共 473 个 TypeScript 文件，包含 http、reviewer-specialist、evolution、idea-tree、mcp、agent-run、configuration、runs、artifacts、store、workbench、native-agent、specialist-runtime 等域；同时检查 services/runner/src、services/launcher/src 和对应测试文件。后端源文件/测试文件分布为：Reviewer 6/13、Evolve 19/23、Idea Tree 6/6、MCP 10/17、Agent Run 15/12、Runs 4/9、Configuration 60/51、Artifacts 2/3、Store 9/5、HTTP 16/10。

services/api/src/http/index.ts 的实际路由分支覆盖 Reviewer、Evolve、Research Package、MCP source/invocation/artifact job、Memory、Usage、Skill Library、Runner/Remote Host、Permission、Project/Session/Run、Artifact/Provenance、Agent Activity、CAS 和 workspace 等边界。已有后端测试大量属于 UT、组件、局部集成或自制路由器验证，不能直接等同于 API→Store→Runner/Sidecar→最终状态的 ST。

新增的后端逐条清单见 05-prioritized-st-gaps.md 第 11 节，共 290 条。

