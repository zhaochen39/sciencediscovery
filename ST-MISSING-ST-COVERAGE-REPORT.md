# ScienceDiscovery 客户端 ST 缺失覆盖审计报告

> 审计日期为 2026-12-01。本文先做缺口分析，不修改项目测试源码。

## 1. 审计结论

当前按客户端口径纳入的已有测试为 **348 个**，计算方式如下。

| 范围 | 已有数量 | 本报告处理方式 |
| --- | ---: | --- |
| 标准 ST | 69 | 纳入基线 |
| Desktop mocked E2E | 271 | 纳入客户端 ST 基线，Desktop UI-ST 14 个已包含在其中 |
| Desktop real smoke | 8 | 纳入真实依赖冒烟基线 |
| Web mocked E2E | 196 | 按要求排除，不计入客户端 ST 基线 |
| 客户端基线合计 | **348** | 69 + 271 + 8 |

使用 `webapp-testing` 对桌面 Vite 前端进行了实际 Playwright 浏览器侦察，并打开设置入口检查渲染后的导航和控件。当前客户端渲染出 16 个设置页面，包含 1 个通用页、8 个智能能力页、3 个连接页和 4 个工作区页。

按照用户级系统场景重新审计后，建议至少新增 **168 个 ST 用例**。其中设置与配置页面缺口 **112 个**，核心用户旅程和跨功能缺口 **56 个**。

| 结论项 | 数量 |
| --- | ---: |
| 当前客户端 ST 基线 | 348 |
| 建议补充的最小独立 ST 场景 | **168** |
| 补充后的客户端 ST 规模 | **516** |

这里的 168 个是按独立用户场景统计。一个场景可以验证同一功能下的多个字段或语言选项。边界、拒绝、失败恢复和持久化路径在会改变用户可见结果时单独计为 ST。UT、组件测试和仅有接口覆盖均不抵扣这个数量。

## 2. webapp-testing 侦察结果

本次通过 Playwright collection 和实际浏览器渲染检查了桌面客户端。浏览器打开工作区后可见的主要入口如下。

| 区域 | 当前页面或入口 | 发现的关键控件 |
| --- | --- | --- |
| 系统 | 通用 | 界面语言、重新查看新手引导 |
| 智能 | 模型、模型用量、技能、MCP 服务器、专家、研究思路树、科学记忆、联网搜索 | 新增、编辑、删除、测试、批量开关、搜索、刷新、重试、选择器 |
| 连接 | 沙箱网络、网络代理、运行环境 | 网络模式、域名白名单、代理策略、环境创建、Runner 与资源 |
| 工作区 | 超时、运行配额、会话管理、导出记录 | 数字输入、不限开关、筛选、搜索、恢复、删除、下载、重试 |

侦察时发现设置入口能够正常进入 16 个页面，但现有 Desktop 测试集中在少数页面。当前已有直接客户端用例数量较多的页面包括技能、MCP、专家、运行环境、超时和远程 Runner。研究思路树、联网搜索、网络代理、运行配额、会话管理和导出记录没有形成与页面功能相匹配的完整 ST 集合。

## 3. 现有覆盖与缺口判断

| 功能域 | 现有直接客户端证据 | 缺口判断 | 建议新增 |
| --- | --- | --- | ---: |
| 通用 | 语言持久化、新手引导重放 | 本地值异常路径未覆盖 | 1 |
| 模型 | 新增、测试、默认模型、删除及部分失败提示 | 编辑、目录刷新、重复模型、删除主模型后的替换和会话绑定缺口 | 7 |
| 模型用量 | 指标与表格骨架、记忆结果回显 | 时间范围、空值、未上报、刷新失败和格式化缺口 | 5 |
| 技能 | 开关、批量操作、搜索、详情和部分加载失败 | 导入、编辑器、参考文件、冲突和路径边界缺口 | 10 |
| MCP 服务器 | 新增、编辑、测试、批量和 JSON 导入部分路径 | 多传输类型、OAuth、凭据生命周期和会话试用缺口 | 8 |
| 专家 | 创建、能力选择、启停、试用和部分失败 | 校验、内置保护、能力失效和详情异常缺口 | 6 |
| 研究思路树 | 未发现对应的完整 Desktop ST | 设置字段、边界、侧车失败和运行结果缺口 | 10 |
| 科学记忆 | 记忆引用与产物展示、一个开关旅程 | 设置状态矩阵、失败恢复和引用修复缺口 | 6 |
| 联网搜索 | 未发现对应的完整 Desktop ST | 免费引擎、5 个凭据提供方和 DeepSeek 联动缺口 | 9 |
| 沙箱网络 | 模式确认、白名单和基础写入 | 白名单校验、会话覆盖、失败恢复和运行中阻止缺口 | 7 |
| 网络代理 | 现有覆盖主要来自非客户端或其他配置路径 | 代理 CRUD、模块策略和继承关系缺口 | 8 |
| 运行环境 | Runner 连接和资源卡片、部分环境显示 | 环境生命周期、包源、NPU、项目白名单联动缺口 | 8 |
| 超时 | 毫秒输入、排序关系、失败保留草稿 | 全字段边界、不限恢复和刷新持久化缺口 | 5 |
| 运行配额 | 未发现与页面字段匹配的完整 Desktop ST | 并发、4 类容量、不限、单位和运行时阻止缺口 | 8 |
| 会话管理 | 普通会话删除、归档只读有局部覆盖 | 筛选、搜索、恢复、彻底删除和失败恢复缺口 | 7 |
| 导出记录 | 导出流程有部分覆盖 | 记录状态、下载、过期、删除和重试缺口 | 7 |
| 设置页面小计 |  |  | **112** |
| 核心用户旅程与跨功能 | 项目、会话、消息、文件、研究、Reviewer 和可访问性有分散覆盖 | 仍缺少完整用户链路和关键异常分支 | **56** |
| **总计** |  |  | **168** |

## 4. 建议新增的设置与配置 ST 明细

以下每一行是一个建议独立加入 Desktop mocked ST 的场景。大多数场景适合用一个有状态的 API mock 验证页面写入、错误展示和重新打开后的持久化。真实 Provider、Runner 或 Evolve sidecar 依赖的场景再复制到 Desktop real smoke。

### 通用，建议新增 1 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| GEN-01 | 损坏或未知的本地语言值回退到默认语言，并且页面仍可正常打开 | `apps/desktop/src/views/settings/GeneralSettings.tsx` | G3 |

### 模型，建议新增 7 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| MOD-01 | 新增模型时名称、基础 URL、API key、模型名分别为空或只有空白字符时阻止保存 | `apps/desktop/src/views/settings/ModelSettings.tsx` | G3 |
| MOD-02 | 供应商预设、兼容协议和自定义基础 URL 的切换会保持字段值并写入正确配置 | `apps/desktop/src/views/settings/ModelSettings.tsx` | G3 |
| MOD-03 | 模型目录返回重复模型或空目录时给出可操作结果，不能生成重复模型记录 | `apps/desktop/src/views/settings/ModelSettings.tsx` | G3 |
| MOD-04 | 刷新供应商模型目录失败后保留旧目录和当前选择，重试成功后才替换列表 | `apps/desktop/src/views/settings/ModelSettings.tsx` | G3 |
| MOD-05 | 编辑已有模型的名称、凭据和模型标识后重新打开设置仍显示最新值 | `apps/desktop/src/views/settings/ModelSettings.tsx` | G3 |
| MOD-06 | 删除当前主模型时分别选择替换为其他模型和保持未设置两条路径 | `apps/desktop/src/views/settings/ModelSettings.tsx` | G3 |
| MOD-07 | 会话绑定的模型被删除或不可用时，发送前给出重新选择模型的入口 | `apps/desktop/src/views/settings/ModelSettings.tsx` | G3 |

### 模型用量，建议新增 5 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| USE-01 | 今日、近 7 天、近 30 天和全部四个时间范围分别发起正确查询并展示对应结果 | `apps/desktop/src/views/settings/ModelUsageSettings.tsx` | G3 |
| USE-02 | 没有用量记录时展示空状态，零值与未上报值分别显示为 0 和未上报 | `apps/desktop/src/views/settings/ModelUsageSettings.tsx` | G3 |
| USE-03 | 服务返回不完整 reporting 标记时展示不完整提示并保留已有指标 | `apps/desktop/src/views/settings/ModelUsageSettings.tsx` | G3 |
| USE-04 | 刷新请求失败时保留上一次表格和指标，并提供可用的重试路径 | `apps/desktop/src/views/settings/ModelUsageSettings.tsx` | G3 |
| USE-05 | 超大 Token 数、多个模型和中英文界面下的格式化及更新时间显示正确 | `apps/desktop/src/views/settings/ModelUsageSettings.tsx` | G3 |

### 技能，建议新增 10 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| SKL-01 | 添加技能菜单分别进入手工创建、文件上传、文件夹导入和 Git 导入流程 | `apps/desktop/src/views/settings/SkillsSettings.tsx、SkillAddMenu.tsx、SkillDetailView.tsx、SkillGitImportView.tsx、SkillUploadView.tsx` | G3 |
| SKL-02 | 文件上传导入只接受有效文本技能包，非 UTF-8、空文件和缺少必要元数据时阻止导入 | `apps/desktop/src/views/settings/SkillsSettings.tsx、SkillAddMenu.tsx、SkillDetailView.tsx、SkillGitImportView.tsx、SkillUploadView.tsx` | G3 |
| SKL-03 | Git 仓库导入覆盖无仓库、分页加载、加载更多和无可导入技能四种结果 | `apps/desktop/src/views/settings/SkillsSettings.tsx、SkillAddMenu.tsx、SkillDetailView.tsx、SkillGitImportView.tsx、SkillUploadView.tsx` | G3 |
| SKL-04 | 已有技能与待导入技能出现同名、无变化和不可用状态时只能选择合法条目 | `apps/desktop/src/views/settings/SkillsSettings.tsx、SkillAddMenu.tsx、SkillDetailView.tsx、SkillGitImportView.tsx、SkillUploadView.tsx` | G3 |
| SKL-05 | 自定义技能编辑名称、描述、指令、许可证和兼容性后保存并在重新打开后保持 | `apps/desktop/src/views/settings/SkillsSettings.tsx、SkillAddMenu.tsx、SkillDetailView.tsx、SkillGitImportView.tsx、SkillUploadView.tsx` | G3 |
| SKL-06 | 内置技能进入详情后所有只读字段和写入按钮状态正确 | `apps/desktop/src/views/settings/SkillsSettings.tsx、SkillAddMenu.tsx、SkillDetailView.tsx、SkillGitImportView.tsx、SkillUploadView.tsx` | G3 |
| SKL-07 | 技能文件树的新建文件夹、新建文件、重命名、删除和保存分别验证成功及确认分支 | `apps/desktop/src/views/settings/SkillsSettings.tsx、SkillAddMenu.tsx、SkillDetailView.tsx、SkillGitImportView.tsx、SkillUploadView.tsx` | G3 |
| SKL-08 | 参考文件路径为空、包含 . 或 ..、超过数量或大小上限时阻止写入并保留草稿 | `apps/desktop/src/views/settings/SkillsSettings.tsx、SkillAddMenu.tsx、SkillDetailView.tsx、SkillGitImportView.tsx、SkillUploadView.tsx` | G3 |
| SKL-09 | 编辑期间服务端版本发生冲突时提示重新打开，当前未保存内容不被静默覆盖 | `apps/desktop/src/views/settings/SkillsSettings.tsx、SkillAddMenu.tsx、SkillDetailView.tsx、SkillGitImportView.tsx、SkillUploadView.tsx` | G3 |
| SKL-10 | 技能搜索无匹配、分类为空、刷新失败和重新加载成功时列表状态连续 | `apps/desktop/src/views/settings/SkillsSettings.tsx、SkillAddMenu.tsx、SkillDetailView.tsx、SkillGitImportView.tsx、SkillUploadView.tsx` | G3 |

### MCP 服务器，建议新增 8 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| MCP-01 | 空列表中分别新增 STDIO、HTTP 和 SSE 类型服务器并保存完整字段 | `apps/desktop/src/views/settings/system/McpServers.tsx、McpModal.tsx、mcp-config.ts` | G3 |
| MCP-02 | 不同传输类型的必填字段、URL 格式、命令参数和环境变量校验覆盖边界值 | `apps/desktop/src/views/settings/system/McpServers.tsx、McpModal.tsx、mcp-config.ts` | G3 |
| MCP-03 | 同名服务器、重复编辑和取消编辑不会产生重复记录或提前写入 | `apps/desktop/src/views/settings/system/McpServers.tsx、McpModal.tsx、mcp-config.ts` | G3 |
| MCP-04 | 编辑服务器时密钥保持、清空、替换三种凭据路径分别生效 | `apps/desktop/src/views/settings/system/McpServers.tsx、McpModal.tsx、mcp-config.ts` | G3 |
| MCP-05 | JSON 导入包含空数组、未知字段、缺失字段、超大文件和部分合法条目时结果可恢复 | `apps/desktop/src/views/settings/system/McpServers.tsx、McpModal.tsx、mcp-config.ts` | G3 |
| MCP-06 | 服务器测试成功、服务端拒绝、超时和正在测试时的按钮及提示状态正确 | `apps/desktop/src/views/settings/system/McpServers.tsx、McpModal.tsx、mcp-config.ts` | G3 |
| MCP-07 | OAuth 授权未完成、授权失败、恢复授权和已授权再次编辑流程可继续 | `apps/desktop/src/views/settings/system/McpServers.tsx、McpModal.tsx、mcp-config.ts` | G3 |
| MCP-08 | 服务器启停、批量启停、默认来源选择和会话试用之间的状态及请求顺序正确 | `apps/desktop/src/views/settings/system/McpServers.tsx、McpModal.tsx、mcp-config.ts` | G3 |

### 专家，建议新增 6 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| SPC-01 | 新增专家的名称、描述、指令和示例为空、超长及重复时分别校验 | `apps/desktop/src/views/settings/system/Specialists.tsx、SpecialistForm.tsx、AbilityPicker.tsx` | G3 |
| SPC-02 | 自定义专家编辑、保存、取消和删除确认在重新打开后保持一致 | `apps/desktop/src/views/settings/system/Specialists.tsx、SpecialistForm.tsx、AbilityPicker.tsx` | G3 |
| SPC-03 | 内置专家不可编辑或删除，停用后 Try 和示例按钮按预期禁用 | `apps/desktop/src/views/settings/system/Specialists.tsx、SpecialistForm.tsx、AbilityPicker.tsx` | G3 |
| SPC-04 | 技能与 MCP 能力选择器的分类、搜索、全选、取消和失效能力过滤正确 | `apps/desktop/src/views/settings/system/Specialists.tsx、SpecialistForm.tsx、AbilityPicker.tsx` | G3 |
| SPC-05 | 专家启用状态、批量操作和会话试用在服务端失败后保留正确状态 | `apps/desktop/src/views/settings/system/Specialists.tsx、SpecialistForm.tsx、AbilityPicker.tsx` | G3 |
| SPC-06 | 专家没有示例、示例过长或试用请求失败时详情页仍可返回并显示原因 | `apps/desktop/src/views/settings/system/Specialists.tsx、SpecialistForm.tsx、AbilityPicker.tsx` | G3 |

### 研究思路树，建议新增 10 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| IDEA-01 | 设置页正常读取并保存模板、强度和优化方向三个选择项 | `apps/desktop/src/views/settings/IdeaTreeSettings.tsx、apps/desktop/src/views/idea/IdeaTree.tsx、IdeaResearchPanel.tsx、IdeaTreeOverrideDialog.tsx` | G3 + G6 |
| IDEA-02 | 最大深度边界 1、20 及越界值分别被接受或阻止写入 | `apps/desktop/src/views/settings/IdeaTreeSettings.tsx、apps/desktop/src/views/idea/IdeaTree.tsx、IdeaResearchPanel.tsx、IdeaTreeOverrideDialog.tsx` | G3 + G6 |
| IDEA-03 | 最大节点数边界 2、10000 及越界值分别被接受或阻止写入 | `apps/desktop/src/views/settings/IdeaTreeSettings.tsx、apps/desktop/src/views/idea/IdeaTree.tsx、IdeaResearchPanel.tsx、IdeaTreeOverrideDialog.tsx` | G3 + G6 |
| IDEA-04 | 最大 Token 为空、1、超过安全整数和非法文本时分别映射为不限或错误 | `apps/desktop/src/views/settings/IdeaTreeSettings.tsx、apps/desktop/src/views/idea/IdeaTree.tsx、IdeaResearchPanel.tsx、IdeaTreeOverrideDialog.tsx` | G3 + G6 |
| IDEA-05 | 数字输入包含小数、负数、0、指数形式和前导零时错误提示与草稿保持正确 | `apps/desktop/src/views/settings/IdeaTreeSettings.tsx、apps/desktop/src/views/idea/IdeaTree.tsx、IdeaResearchPanel.tsx、IdeaTreeOverrideDialog.tsx` | G3 + G6 |
| IDEA-06 | 设置服务返回 503、字段缺失或保存失败时显示重试入口且不清空当前草稿 | `apps/desktop/src/views/settings/IdeaTreeSettings.tsx、apps/desktop/src/views/idea/IdeaTree.tsx、IdeaResearchPanel.tsx、IdeaTreeOverrideDialog.tsx` | G3 + G6 |
| IDEA-07 | 从会话触发研究思路树时设置覆盖项只作用于当前会话，不改写全局设置 | `apps/desktop/src/views/settings/IdeaTreeSettings.tsx、apps/desktop/src/views/idea/IdeaTree.tsx、IdeaResearchPanel.tsx、IdeaTreeOverrideDialog.tsx` | G3 + G6 |
| IDEA-08 | 研究思路树的节点展开、折叠、选中、刷新和失败恢复流程可继续操作 | `apps/desktop/src/views/settings/IdeaTreeSettings.tsx、apps/desktop/src/views/idea/IdeaTree.tsx、IdeaResearchPanel.tsx、IdeaTreeOverrideDialog.tsx` | G3 + G6 |
| IDEA-09 | 研究卡片中的研究状态、阶段提示、取消和重新开始动作与会话状态同步 | `apps/desktop/src/views/settings/IdeaTreeSettings.tsx、apps/desktop/src/views/idea/IdeaTree.tsx、IdeaResearchPanel.tsx、IdeaTreeOverrideDialog.tsx` | G3 + G6 |
| IDEA-10 | 研究思路树结果在中英文界面、窄窗口和无结果状态下仍可访问 | `apps/desktop/src/views/settings/IdeaTreeSettings.tsx、apps/desktop/src/views/idea/IdeaTree.tsx、IdeaResearchPanel.tsx、IdeaTreeOverrideDialog.tsx` | G3 + G6 |

### 科学记忆，建议新增 6 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| MEM-01 | 关闭科学记忆后状态查询不展示旧图谱内容，重新开启后恢复读取 | `apps/desktop/src/views/settings/system/MemorySettings.tsx、apps/desktop/src/views/idea/IdeaResearchCard.tsx` | G3 + G6 |
| MEM-02 | 健康、未配置、凭据拒绝、服务不可达和禁用五种图谱状态显示不同的操作建议 | `apps/desktop/src/views/settings/system/MemorySettings.tsx、apps/desktop/src/views/idea/IdeaResearchCard.tsx` | G3 + G6 |
| MEM-03 | 科学记忆开关写入失败时保留原状态和错误原因，重试后才更新界面 | `apps/desktop/src/views/settings/system/MemorySettings.tsx、apps/desktop/src/views/idea/IdeaResearchCard.tsx` | G3 + G6 |
| MEM-04 | 重新打开设置和刷新应用后开关状态与服务端状态一致 | `apps/desktop/src/views/settings/system/MemorySettings.tsx、apps/desktop/src/views/idea/IdeaResearchCard.tsx` | G3 + G6 |
| MEM-05 | 引用、产物和研究卡片在图谱无结果、部分结果和分页结果下展示正确空状态 | `apps/desktop/src/views/settings/system/MemorySettings.tsx、apps/desktop/src/views/idea/IdeaResearchCard.tsx` | G3 + G6 |
| MEM-06 | 记忆查询超时或凭据失效时卡片提供设置入口，修复后可重新加载原引用 | `apps/desktop/src/views/settings/system/MemorySettings.tsx、apps/desktop/src/views/idea/IdeaResearchCard.tsx` | G3 + G6 |

### 联网搜索，建议新增 9 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| WEB-01 | 当前后端不支持联网搜索时显示不支持原因，不展示可写控件 | `apps/desktop/src/views/settings/WebSearchSettings.tsx` | G3 + G6 |
| WEB-02 | DuckDuckGo 和 Bing 免费搜索开关分别切换、保存并在重新打开后保持 | `apps/desktop/src/views/settings/WebSearchSettings.tsx` | G3 + G6 |
| WEB-03 | Bocha、Perplexity、Serper、Jina 和 DeepSeek 凭据分别配置、替换和删除 | `apps/desktop/src/views/settings/WebSearchSettings.tsx` | G3 + G6 |
| WEB-04 | 缺失、已配置、已停用和重新配置中的状态标签与按钮正确 | `apps/desktop/src/views/settings/WebSearchSettings.tsx` | G3 + G6 |
| WEB-05 | DeepSeek 主开关、付费搜索列表和网页读取提供方联动切换时不产生矛盾状态 | `apps/desktop/src/views/settings/WebSearchSettings.tsx` | G3 + G6 |
| WEB-06 | 保存空 key、删除当前网页读取提供方和确认取消操作分别阻止危险写入或保留原值 | `apps/desktop/src/views/settings/WebSearchSettings.tsx` | G3 + G6 |
| WEB-07 | 联网搜索设置读取失败、保存失败和重试成功时旧状态保持可见 | `apps/desktop/src/views/settings/WebSearchSettings.tsx` | G3 + G6 |
| WEB-08 | 搜索与网页读取调用返回无结果、服务拒绝和超时时，设置状态与会话提示一致 | `apps/desktop/src/views/settings/WebSearchSettings.tsx` | G3 + G6 |
| WEB-09 | 中英文界面下搜索提供方、凭据状态、确认框和错误信息完整可读 | `apps/desktop/src/views/settings/WebSearchSettings.tsx` | G3 + G6 |

### 沙箱网络，建议新增 7 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| NET-01 | 无网络、域名白名单和开放网络三种模式分别写入并在刷新后保持 | `apps/desktop/src/views/settings/NetworkSettings.tsx、SandboxDirectSettings.tsx` | G3 + G6 |
| NET-02 | 开放网络确认接受和取消分别验证，取消不改变当前模式 | `apps/desktop/src/views/settings/NetworkSettings.tsx、SandboxDirectSettings.tsx` | G3 + G6 |
| NET-03 | 白名单域名包含空行、重复项、协议前缀、非法域名和超长文本时校验正确 | `apps/desktop/src/views/settings/NetworkSettings.tsx、SandboxDirectSettings.tsx` | G3 + G6 |
| NET-04 | 从开放网络切换到无网络清空白名单，从白名单切换到其他模式保留草稿策略正确 | `apps/desktop/src/views/settings/NetworkSettings.tsx、SandboxDirectSettings.tsx` | G3 + G6 |
| NET-05 | 网络设置服务拒绝或不可达时显示原因并保留用户编辑内容 | `apps/desktop/src/views/settings/NetworkSettings.tsx、SandboxDirectSettings.tsx` | G3 + G6 |
| NET-06 | 会话级网络覆盖与全局设置并存时，当前会话使用覆盖值且不污染全局值 | `apps/desktop/src/views/settings/NetworkSettings.tsx、SandboxDirectSettings.tsx` | G3 + G6 |
| NET-07 | 运行中的沙箱读取网络策略失败时阻止危险动作并给出重试入口 | `apps/desktop/src/views/settings/NetworkSettings.tsx、SandboxDirectSettings.tsx` | G3 + G6 |

### 网络代理，建议新增 8 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| PROXY-01 | 代理设置读取成功、空配置和读取失败三种状态分别正确展示 | `apps/desktop/src/views/settings/ProxySettings.tsx、mcp-config.ts` | G3 + G6 |
| PROXY-02 | 默认代理服务器的新增、编辑、删除和启用状态在重新打开后保持 | `apps/desktop/src/views/settings/ProxySettings.tsx、mcp-config.ts` | G3 + G6 |
| PROXY-03 | 代理 URL、协议、端口、用户名、密码和 bypass 列表的非法边界值阻止保存 | `apps/desktop/src/views/settings/ProxySettings.tsx、mcp-config.ts` | G3 + G6 |
| PROXY-04 | Web 搜索模块代理策略的继承、直连和指定代理分别生效 | `apps/desktop/src/views/settings/ProxySettings.tsx、mcp-config.ts` | G3 + G6 |
| PROXY-05 | MCP 模块代理策略的继承、直连和指定代理分别生效且互不覆盖 | `apps/desktop/src/views/settings/ProxySettings.tsx、mcp-config.ts` | G3 + G6 |
| PROXY-06 | 全局默认代理变化后继承策略跟随变化，显式指定策略保持不变 | `apps/desktop/src/views/settings/ProxySettings.tsx、mcp-config.ts` | G3 + G6 |
| PROXY-07 | 保存代理失败时保留旧配置和当前草稿，重试成功后刷新列表 | `apps/desktop/src/views/settings/ProxySettings.tsx、mcp-config.ts` | G3 + G6 |
| PROXY-08 | 代理服务不可达、认证失败和取消删除确认时显示可执行原因 | `apps/desktop/src/views/settings/ProxySettings.tsx、mcp-config.ts` | G3 + G6 |

### 运行环境，建议新增 8 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| ENV-01 | 创建 Python 和 R 环境时名称、语言、管理器和包源组合分别保存 | `apps/desktop/src/views/settings/EnvironmentSettings.tsx、RuntimeSettings.tsx、RunnerResources.tsx、RemoteHosts.tsx` | G3 + G6 |
| ENV-02 | 环境名称为空、超长、重复或包含非法字符时阻止创建 | `apps/desktop/src/views/settings/EnvironmentSettings.tsx、RuntimeSettings.tsx、RunnerResources.tsx、RemoteHosts.tsx` | G3 + G6 |
| ENV-03 | 环境初始化成功、失败、重试、安装中和取消时按钮状态与卡片状态正确 | `apps/desktop/src/views/settings/EnvironmentSettings.tsx、RuntimeSettings.tsx、RunnerResources.tsx、RemoteHosts.tsx` | G3 + G6 |
| ENV-04 | 环境当前版本、历史版本、已安装包和无快照状态展示正确 | `apps/desktop/src/views/settings/EnvironmentSettings.tsx、RuntimeSettings.tsx、RunnerResources.tsx、RemoteHosts.tsx` | G3 + G6 |
| ENV-05 | 删除环境确认取消与确认执行分别保持或移除目标环境 | `apps/desktop/src/views/settings/EnvironmentSettings.tsx、RuntimeSettings.tsx、RunnerResources.tsx、RemoteHosts.tsx` | G3 + G6 |
| ENV-06 | Conda 和 Pip 全局源切换、空值、非法 URL 和保存失败路径正确 | `apps/desktop/src/views/settings/EnvironmentSettings.tsx、RuntimeSettings.tsx、RunnerResources.tsx、RemoteHosts.tsx` | G3 + G6 |
| ENV-07 | Runner 资源目录、NPU 卡片、资源刷新失败和部分资源缺失时仍可继续配置 | `apps/desktop/src/views/settings/EnvironmentSettings.tsx、RuntimeSettings.tsx、RunnerResources.tsx、RemoteHosts.tsx` | G3 + G6 |
| ENV-08 | 项目 Runner 白名单、远端 Runner 连接状态和环境可用性之间的联动正确 | `apps/desktop/src/views/settings/EnvironmentSettings.tsx、RuntimeSettings.tsx、RunnerResources.tsx、RemoteHosts.tsx` | G3 + G6 |

### 超时，建议新增 5 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| TIME-01 | 五类超时字段分别接受合法毫秒值并按顺序写入 | `apps/desktop/src/views/settings/system/Timeouts.tsx` | G3 + G6 |
| TIME-02 | 空值、不完整数字、小数、负数、超大值和单位转换边界分别显示错误 | `apps/desktop/src/views/settings/system/Timeouts.tsx` | G3 + G6 |
| TIME-03 | 不限开关将字段写为 0，重新关闭不限时恢复产品默认值 | `apps/desktop/src/views/settings/system/Timeouts.tsx` | G3 + G6 |
| TIME-04 | 单轮超时小于网关空闲超时时在界面阻止保存，并且服务端没有收到请求 | `apps/desktop/src/views/settings/system/Timeouts.tsx` | G3 + G6 |
| TIME-05 | 保存失败、切换页面和重新打开设置时保留或恢复正确草稿与已保存值 | `apps/desktop/src/views/settings/system/Timeouts.tsx` | G3 + G6 |

### 运行配额，建议新增 8 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| QUOTA-01 | 最大并发子任务接受 1、10 及越界值，并在保存后保持 | `apps/desktop/src/views/settings/QuotaSettings.tsx、setting-controls.tsx` | G3 + G6 |
| QUOTA-02 | 工作区、输出、单文件上传和单次上传请求四类容量分别保存 | `apps/desktop/src/views/settings/QuotaSettings.tsx、setting-controls.tsx` | G3 + G6 |
| QUOTA-03 | 容量输入的最小值、精度、单位换算和超大数值显示正确 | `apps/desktop/src/views/settings/QuotaSettings.tsx、setting-controls.tsx` | G3 + G6 |
| QUOTA-04 | 四类容量分别切换不限并写入 0，重新设置上限后恢复默认容量 | `apps/desktop/src/views/settings/QuotaSettings.tsx、setting-controls.tsx` | G3 + G6 |
| QUOTA-05 | 空值、负数、0、非法文本和超过安全范围的容量输入阻止写入 | `apps/desktop/src/views/settings/QuotaSettings.tsx、setting-controls.tsx` | G3 + G6 |
| QUOTA-06 | 配额读取失败、保存失败和重试成功时保留旧值及草稿 | `apps/desktop/src/views/settings/QuotaSettings.tsx、setting-controls.tsx` | G3 + G6 |
| QUOTA-07 | 配额限制在会话发送、子任务创建和文件上传前被正确提示和阻止 | `apps/desktop/src/views/settings/QuotaSettings.tsx、setting-controls.tsx` | G3 + G6 |
| QUOTA-08 | 中英文界面和窄窗口下所有配额字段、单位、提示和错误可读 | `apps/desktop/src/views/settings/QuotaSettings.tsx、setting-controls.tsx` | G3 + G6 |

### 会话管理，建议新增 7 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| SM-01 | 按全部项目、指定项目筛选归档会话并在切换后重新读取 | `apps/desktop/src/views/settings/system/Sessions.tsx` | G3 |
| SM-02 | 按标题搜索、空搜索、无匹配和大小写或中文匹配结果正确 | `apps/desktop/src/views/settings/system/Sessions.tsx` | G3 |
| SM-03 | 归档会话进入只读视图，发送、上传和修改按钮全部被阻止 | `apps/desktop/src/views/settings/system/Sessions.tsx` | G3 |
| SM-04 | 恢复会话后回到原项目并重新出现在普通会话列表 | `apps/desktop/src/views/settings/system/Sessions.tsx` | G3 |
| SM-05 | 彻底删除会话确认取消和确认执行分别保持或删除目标记录 | `apps/desktop/src/views/settings/system/Sessions.tsx` | G3 |
| SM-06 | 恢复或删除失败时保留列表和错误原因，重试成功后更新结果 | `apps/desktop/src/views/settings/system/Sessions.tsx` | G3 |
| SM-07 | 没有归档会话、读取中和读取失败时空状态、加载状态和重试按钮正确 | `apps/desktop/src/views/settings/system/Sessions.tsx` | G3 |

### 导出记录，建议新增 7 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| EXPORT-01 | 导出记录列表展示完成、进行中、失败、过期和已删除任务状态 | `apps/desktop/src/views/settings/system/ExportHistory.tsx、ExportHistoryList.tsx` | G3 + G6 |
| EXPORT-02 | 按会话或研究包打开记录详情，并正确显示导出范围与文件版本 | `apps/desktop/src/views/settings/system/ExportHistory.tsx、ExportHistoryList.tsx` | G3 + G6 |
| EXPORT-03 | 完成记录下载成功，下载失败后保留记录并可重试 | `apps/desktop/src/views/settings/system/ExportHistory.tsx、ExportHistoryList.tsx` | G3 + G6 |
| EXPORT-04 | 过期文件、服务重启遗留任务和不存在任务分别提供重新导出路径 | `apps/desktop/src/views/settings/system/ExportHistory.tsx、ExportHistoryList.tsx` | G3 + G6 |
| EXPORT-05 | 导出记录删除确认取消和确认执行分别保持或删除记录 | `apps/desktop/src/views/settings/system/ExportHistory.tsx、ExportHistoryList.tsx` | G3 + G6 |
| EXPORT-06 | 没有记录、读取失败和分页加载更多时列表与重试状态正确 | `apps/desktop/src/views/settings/system/ExportHistory.tsx、ExportHistoryList.tsx` | G3 + G6 |
| EXPORT-07 | 中英文界面、长文件名、超大估算值和窄窗口下记录操作可用 | `apps/desktop/src/views/settings/system/ExportHistory.tsx、ExportHistoryList.tsx` | G3 + G6 |

## 5. 建议新增的核心用户旅程 ST 明细

这些场景覆盖客户端从进入工作区到完成科研操作的端到端路径。它们与设置页面场景分开统计，避免把“配置页面能保存”误当成“配置实际影响会话运行”。

### 启动、登录与首次工作区，建议新增 6 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| BOOT-01 | 登录页输入为空、格式非法、网络失败和服务拒绝时按钮及错误恢复正确 | `apps/desktop/src/views/LoginPage.tsx、AuthScreen.tsx、App.tsx` | G3 + G6 |
| BOOT-02 | 登录成功、凭据过期、刷新失败和退出登录后的本地状态清理正确 | `apps/desktop/src/views/LoginPage.tsx、AuthScreen.tsx、App.tsx` | G3 + G6 |
| BOOT-03 | 健康检查成功但认证失败、健康检查失败和服务恢复后的重试路径正确 | `apps/desktop/src/views/LoginPage.tsx、AuthScreen.tsx、App.tsx` | G3 + G6 |
| BOOT-04 | 无项目、无模型、无凭据三种首次进入状态分别引导到正确下一步 | `apps/desktop/src/views/LoginPage.tsx、AuthScreen.tsx、App.tsx` | G3 + G6 |
| BOOT-05 | 首次设置中模型测试成功、失败、取消和返回工作区流程完整 | `apps/desktop/src/views/LoginPage.tsx、AuthScreen.tsx、App.tsx` | G3 + G6 |
| BOOT-06 | 账户入口打开、登录回调取消和账号信息加载失败时不会阻塞主工作区 | `apps/desktop/src/views/LoginPage.tsx、AuthScreen.tsx、App.tsx` | G3 + G6 |

### 项目、会话与会话设置，建议新增 10 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| SESSION-01 | 新建项目名称为空、重复、过长和含特殊字符时校验及展示正确 | `apps/desktop/src/views/ProjectPicker.tsx、sessions.ts、projects.spec.ts、sessions.spec.ts` | G3 |
| SESSION-02 | 新建项目成功后自动选中项目并显示新建会话入口 | `apps/desktop/src/views/ProjectPicker.tsx、sessions.ts、projects.spec.ts、sessions.spec.ts` | G3 |
| SESSION-03 | 项目折叠、展开、切换和刷新后选中状态保持 | `apps/desktop/src/views/ProjectPicker.tsx、sessions.ts、projects.spec.ts、sessions.spec.ts` | G3 |
| SESSION-04 | 项目菜单中的重命名、删除、取消删除和删除当前项目后的 Inbox 回退正确 | `apps/desktop/src/views/ProjectPicker.tsx、sessions.ts、projects.spec.ts、sessions.spec.ts` | G3 |
| SESSION-05 | 新建会话分别从全局按钮、项目加号和会话空状态进入同一流程 | `apps/desktop/src/views/ProjectPicker.tsx、sessions.ts、projects.spec.ts、sessions.spec.ts` | G3 |
| SESSION-06 | 会话在创建前取消、创建后未发送和发送首条消息后的标题状态正确 | `apps/desktop/src/views/ProjectPicker.tsx、sessions.ts、projects.spec.ts、sessions.spec.ts` | G3 |
| SESSION-07 | 会话模型选择、权限模式选择和会话级设置写入后重新打开仍保持 | `apps/desktop/src/views/ProjectPicker.tsx、sessions.ts、projects.spec.ts、sessions.spec.ts` | G3 |
| SESSION-08 | 归档、只读、删除和恢复会话时当前路由、侧栏和草稿状态正确 | `apps/desktop/src/views/ProjectPicker.tsx、sessions.ts、projects.spec.ts、sessions.spec.ts` | G3 |
| SESSION-09 | 跨项目切换不会带走未发送草稿、附件或会话级配置 | `apps/desktop/src/views/ProjectPicker.tsx、sessions.ts、projects.spec.ts、sessions.spec.ts` | G3 |
| SESSION-10 | 标题为空、哨兵标题、超长标题和并发重命名冲突时状态正确 | `apps/desktop/src/views/ProjectPicker.tsx、sessions.ts、projects.spec.ts、sessions.spec.ts` | G3 |

### Composer、发送、停止与权限，建议新增 10 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| RUN-01 | 空文本、纯空白、仅换行、中文输入法提交和 Shift+Enter 分支正确 | `apps/desktop/src/views/Composer.tsx、Conversation.tsx、run-stream、PermissionCard.tsx` | G3 + G6 |
| RUN-02 | 发送中重复点击、网络请求未完成和流式响应为空时按钮与状态正确 | `apps/desktop/src/views/Composer.tsx、Conversation.tsx、run-stream、PermissionCard.tsx` | G3 + G6 |
| RUN-03 | 流式文本、工具调用、思考中、完成、失败和取消状态连续展示 | `apps/desktop/src/views/Composer.tsx、Conversation.tsx、run-stream、PermissionCard.tsx` | G3 + G6 |
| RUN-04 | 停止运行成功、停止失败和停止后重新发送时会话及后台状态正确 | `apps/desktop/src/views/Composer.tsx、Conversation.tsx、run-stream、PermissionCard.tsx` | G3 + G6 |
| RUN-05 | 请求批准、自动批准、拒绝、超时和失效权限卡片分支正确 | `apps/desktop/src/views/Composer.tsx、Conversation.tsx、run-stream、PermissionCard.tsx` | G3 + G6 |
| RUN-06 | 模型缺失、模型不可用、模型测试失败和切换模型后的发送前阻止正确 | `apps/desktop/src/views/Composer.tsx、Conversation.tsx、run-stream、PermissionCard.tsx` | G3 + G6 |
| RUN-07 | 运行排队、前台运行、后台运行和重新进入会话后的进度恢复正确 | `apps/desktop/src/views/Composer.tsx、Conversation.tsx、run-stream、PermissionCard.tsx` | G3 + G6 |
| RUN-08 | 错误详情展开、复制、重试和诊断信息在中英文界面均可读取 | `apps/desktop/src/views/Composer.tsx、Conversation.tsx、run-stream、PermissionCard.tsx` | G3 + G6 |
| RUN-09 | 会话服务断开、恢复和重连期间 Composer 草稿及发送按钮状态正确 | `apps/desktop/src/views/Composer.tsx、Conversation.tsx、run-stream、PermissionCard.tsx` | G3 + G6 |
| RUN-10 | 发送消息包含超长文本、特殊字符、Markdown、附件和多行内容时请求与展示正确 | `apps/desktop/src/views/Composer.tsx、Conversation.tsx、run-stream、PermissionCard.tsx` | G3 + G6 |

### 文件、工作区、面板与预览，建议新增 10 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| FILE-01 | 单文件上传成功、失败重试、取消选择和重复文件选择路径正确 | `apps/desktop/src/views/AttachmentTray.tsx、workspace.spec.ts、panel-interactions.spec.ts、DocumentPreview.tsx` | G3 + G6 |
| FILE-02 | 文件大小刚好等于上限、超过上限、零字节和文件名超长时提示正确 | `apps/desktop/src/views/AttachmentTray.tsx、workspace.spec.ts、panel-interactions.spec.ts、DocumentPreview.tsx` | G3 + G6 |
| FILE-03 | 多文件上传部分成功时成功卡片保留，失败卡片可单独重试或清空 | `apps/desktop/src/views/AttachmentTray.tsx、workspace.spec.ts、panel-interactions.spec.ts、DocumentPreview.tsx` | G3 + G6 |
| FILE-04 | 拖放文件、拖放带路径文件夹和不支持类型文件时只使用合法文件名并正确提示 | `apps/desktop/src/views/AttachmentTray.tsx、workspace.spec.ts、panel-interactions.spec.ts、DocumentPreview.tsx` | G3 + G6 |
| FILE-05 | 归档会话、只读会话和未选择会话时上传入口状态正确 | `apps/desktop/src/views/AttachmentTray.tsx、workspace.spec.ts、panel-interactions.spec.ts、DocumentPreview.tsx` | G3 + G6 |
| FILE-06 | 工作区文件夹展开、折叠、空目录和搜索无结果时状态正确 | `apps/desktop/src/views/AttachmentTray.tsx、workspace.spec.ts、panel-interactions.spec.ts、DocumentPreview.tsx` | G3 + G6 |
| FILE-07 | 同一文件多个版本选择、跨会话版本来源和最新版本默认选择正确 | `apps/desktop/src/views/AttachmentTray.tsx、workspace.spec.ts、panel-interactions.spec.ts、DocumentPreview.tsx` | G3 + G6 |
| FILE-08 | 文本、PDF、图片、CSV、XLSX、结构文件和不可预览文件分别进入正确查看器 | `apps/desktop/src/views/AttachmentTray.tsx、workspace.spec.ts、panel-interactions.spec.ts、DocumentPreview.tsx` | G3 + G6 |
| FILE-09 | 预览加载中、读取失败、重试、全屏和 Escape 关闭嵌套弹窗路径正确 | `apps/desktop/src/views/AttachmentTray.tsx、workspace.spec.ts、panel-interactions.spec.ts、DocumentPreview.tsx` | G3 + G6 |
| FILE-10 | 产物、依赖文件、版本和工作区面板之间切换时选中项与滚动位置正确 | `apps/desktop/src/views/AttachmentTray.tsx、workspace.spec.ts、panel-interactions.spec.ts、DocumentPreview.tsx` | G3 + G6 |

### 搜索、引导、反馈与侧栏，建议新增 4 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| SHELL-01 | 搜索会话、项目、文件和产物的匹配、清空、无结果和键盘提交路径正确 | `apps/desktop/src/views/SearchDialog.tsx、Guide.tsx、Rail.tsx、FeedbackDialog.tsx` | G3 |
| SHELL-02 | 首次引导完成、跳过、Escape 退出和从设置重新播放流程正确 | `apps/desktop/src/views/SearchDialog.tsx、Guide.tsx、Rail.tsx、FeedbackDialog.tsx` | G3 |
| SHELL-03 | 侧栏折叠、展开、刷新后保持，窄窗口下入口仍可访问 | `apps/desktop/src/views/SearchDialog.tsx、Guide.tsx、Rail.tsx、FeedbackDialog.tsx` | G3 |
| SHELL-04 | 反馈弹窗的文本、图片、取消、提交失败和重新提交路径正确 | `apps/desktop/src/views/SearchDialog.tsx、Guide.tsx、Rail.tsx、FeedbackDialog.tsx` | G3 |

### Evolve、研究运行与 Idea Tree 用户流程，建议新增 6 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| EVOLVE-01 | 创建研究设计时目标为空、超长、参数不完整和取消路径正确 | `apps/desktop/src/views/evolve/*、apps/desktop/src/views/idea/*、evolve.spec.ts` | G3 + G6 |
| EVOLVE-02 | 运行环境不可用、初始化失败、安装成功和运行中断时创建入口状态正确 | `apps/desktop/src/views/evolve/*、apps/desktop/src/views/idea/*、evolve.spec.ts` | G3 + G6 |
| EVOLVE-03 | 检查点确认、修改意见、自动继续、拒绝和停止后的结果状态正确 | `apps/desktop/src/views/evolve/*、apps/desktop/src/views/idea/*、evolve.spec.ts` | G3 + G6 |
| EVOLVE-04 | 研究运行重试、并发启动、后台切换和重新打开任务页状态正确 | `apps/desktop/src/views/evolve/*、apps/desktop/src/views/idea/*、evolve.spec.ts` | G3 + G6 |
| EVOLVE-05 | 研究结果节点、搜索结果、证据和报告产物在刷新后仍保持关联 | `apps/desktop/src/views/evolve/*、apps/desktop/src/views/idea/*、evolve.spec.ts` | G3 + G6 |
| EVOLVE-06 | 无沙箱确认、网络策略确认和危险参数输入不能被粘贴文本绕过 | `apps/desktop/src/views/evolve/*、apps/desktop/src/views/idea/*、evolve.spec.ts` | G3 + G6 |

### Reviewer、科学记忆与研究包，建议新增 6 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| DELIVERY-01 | Reviewer 未配置、关闭、快速和深度模式下会话设置与执行入口状态正确 | `apps/desktop/src/views/reviewer/*、scientific-memory.spec.ts、research-package.spec.ts` | G3 + G6 |
| DELIVERY-02 | 审阅进行中停止、重试、版本替换和历史版本结果路径正确 | `apps/desktop/src/views/reviewer/*、scientific-memory.spec.ts、research-package.spec.ts` | G3 + G6 |
| DELIVERY-03 | 研究包导出范围、超限确认、估算失败、下载失败和重试路径完整 | `apps/desktop/src/views/reviewer/*、scientific-memory.spec.ts、research-package.spec.ts` | G3 + G6 |
| DELIVERY-04 | 研究包导入到新项目、已有项目、只读快照和缺少依赖时状态正确 | `apps/desktop/src/views/reviewer/*、scientific-memory.spec.ts、research-package.spec.ts` | G3 + G6 |
| DELIVERY-05 | 科学记忆引用、产物、溯源跳转和凭据失败后的设置回跳路径完整 | `apps/desktop/src/views/reviewer/*、scientific-memory.spec.ts、research-package.spec.ts` | G3 + G6 |
| DELIVERY-06 | 报告、产物和版本被删除或替换后 Reviewer、记忆和研究包页面仍能显示一致状态 | `apps/desktop/src/views/reviewer/*、scientific-memory.spec.ts、research-package.spec.ts` | G3 + G6 |

### 跨功能边界、国际化与可访问性，建议新增 4 个

| 编号 | 场景 | 主要验证功能 | 建议门禁 |
| --- | --- | --- | --- |
| X-01 | 中文和英文切换后所有设置页面、错误、确认框、空状态和按钮文案均更新 | `apps/desktop/src/views/settings/SettingsModal.tsx、rows.tsx、所有主要客户端页面` | G3 |
| X-02 | 设置主面板、嵌套弹窗、技能抽屉和选择器的 Tab、Shift+Tab、Escape 焦点循环完整 | `apps/desktop/src/views/settings/SettingsModal.tsx、rows.tsx、所有主要客户端页面` | G3 |
| X-03 | 长标题、长错误、超大数字、空列表和窄窗口下主要操作不被遮挡或截断 | `apps/desktop/src/views/settings/SettingsModal.tsx、rows.tsx、所有主要客户端页面` | G3 |
| X-04 | 快速连续点击、重复请求、服务端延迟和页面刷新期间不会产生重复写入或状态倒退 | `apps/desktop/src/views/settings/SettingsModal.tsx、rows.tsx、所有主要客户端页面` | G3 |

## 6. 门禁安排建议

| 门禁 | 建议承载的新增场景 | 说明 |
| --- | --- | --- |
| Desktop mocked E2E | 绝大多数设置页、项目会话、Composer、文件、面板、搜索和错误恢复场景 | 使用现有 `apps/desktop/e2e` fixture，适合 PR 及合入前执行 |
| Desktop UI-ST | BOOT-01、SESSION-05、RUN-03、FILE-01、IDEA-07、MEM-01、NET-02、EXPORT-01 等关键主链路 | 从新增 mocked 用例中挑选稳定的关键路径，作为持续门禁子集 |
| Desktop real smoke | 模型真实连接、真实 Runner、真实环境初始化、真实网络策略和真实工作区文件 | 只放依赖真实服务的最小路径，避免把 mock 结果当作真实链路证据 |
| 标准 ST | 只涉及 API、配置存储、Runner、Evolve sidecar 或跨服务状态机且无法稳定放入浏览器的场景 | 仍需保持用户可见行为的端到端断言，UT 不替代这些场景 |

## 7. 优先级

### P0，建议先补 42 个

- 新建项目 → 新建会话 → 发送消息 → 流式结果 → 刷新恢复
- 登录、凭据过期、无模型首次设置和服务恢复
- 模型新增、测试失败、设置默认模型、删除主模型后的替换
- 研究思路树设置、边界校验、会话覆盖和运行失败恢复
- 沙箱网络确认、域名白名单校验和权限模式联动
- 运行配额、上传上限、会话管理恢复和导出记录下载
- 关键文件上传、超限、失败重试、预览失败和只读会话保护

### P1，建议随后补 70 个

- 技能导入、技能文件编辑、参考文件和 Git 导入
- MCP 多传输配置、OAuth、凭据清理、批量启停和会话试用
- 专家、科学记忆、联网搜索、网络代理和运行环境配置
- 超时、用量、Reviewer、研究包和跨版本恢复
- 中英文、窄窗口、键盘焦点、延迟响应和失败重试组合

### P2，建议补齐 56 个

- 低频空状态、分页、长文本、长文件名、历史记录和多资源组合
- 多次快速操作、并发请求、服务端状态倒退和跨页面缓存一致性
- 完整的导出记录管理、代理模块策略和远端资源高级配置

## 8. 结论与边界

本报告给出的 **168 个**是基于当前客户端可见功能和用户场景拆分出的最低新增集合。它不把 UT、组件测试、仅 API 测试或 Web mocked E2E 当作 Desktop ST 覆盖。当前 348 个客户端基线用例仍然保留，但其中多个设置页面和用户主链路缺少直接的系统级证据。

本轮按用户要求只生成缺口报告，没有新增测试源码。下一步实施时应优先在 `apps/desktop/e2e` 增加 mocked 场景，再将需要真实 Provider、Runner 或 Evolve sidecar 的场景拆到 `apps/desktop/e2e-real` 或标准 ST 门禁。
