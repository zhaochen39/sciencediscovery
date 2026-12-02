# JiuwenSwarm 迁移状态

ScienceDiscovery 默认使用 JiuwenSwarm 作为服务栈执行后端。Desktop 客户端通过
公开的 adapter 端口访问控制 API，API 与 Runner 保持各自的内部服务边界。

## 当前验证范围

- 单元测试和服务测试通过共享的 L1、UT、ST 计划验证 adapter、API、Runner、
  gateway 与 sandbox 契约。
- `apps/desktop/e2e` 使用浏览器内确定性 API fixture 验证 Desktop 客户端。
- `apps/desktop/e2e-real` 使用隔离的 API、Runner 和配置好的模型，在 merge、daily、
  release profile 中验证 Desktop 客户端。
- Biomni 基准测试仍是独立的研究门禁，使用自己的数据集、测量指标和核算产物。

## 运行拓扑

```text
Desktop 客户端 ─▶ adapter :4310 ──代理──▶ control API :4410
                                         └──▶ Runner :4311
```

native 执行路径仍可用于定向服务回归。后端选择属于服务或基准测试入口，不会改变
Desktop 浏览器套件选中的测试身份。

## 证据

Desktop 浏览器运行会在 `desktop-mocked-results` 或 `desktop-real-results` 中发布冻结的
Playwright 计划、执行报告和核对摘要。服务测试和基准测试发布各自的摘要。只有每个
计划身份都有一个匹配结果且所需能力可用时，运行才会被接受。
