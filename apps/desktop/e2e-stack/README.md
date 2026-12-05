# Desktop Full-Stack E2E (`apps/desktop/e2e-stack`)

Browser journeys that drive the **Desktop UI** (`apps/desktop`) against a **real, isolated local API and Runner** with a deterministic local stub model (no `/api/**` memory mocks and no external LLM credentials required).

## Specs

| File | Coverage |
| --- | --- |
| `custom-mcp.spec.ts` | Custom STDIO MCP import, tool discovery, enablement, chat invocation, and deletion |
| `global-search-test.spec.ts` | Global search (`Ctrl+K`), real API/CAS indexing, and archived-session exclusion |
| `structure-viewer-test.spec.ts` | Real `.pdb` workspace upload and Mol* 3D structure viewer rendering vs plain text |
| `scientific-memory-test.spec.ts` | Scientific Memory settings write-through across reload and traceable stub-model turn |
| `evolve-and-idea-tree-test.spec.ts` | Desktop Idea Tree & Evolve live API connectivity and slash palette entry |
| `skill-marketplace-and-package-test.spec.ts` | Desktop Settings → Skills live catalog and Research Package export/import round-trip |
| `usage-archive-and-reviewer-test.spec.ts` | Model Usage accounting, Session archive/unarchive lifecycle, and Reviewer auto-audit setting persistence |
| `recovery-and-isolation-test.spec.ts` | Desktop full-stack Run reload recovery (GJ-02) and two-Session workspace/transcript isolation (GJ-06) |

## CI entry

Catalogued as `e2e.desktop-stack` in `.ci/test-catalog.mjs` and driven by:

```bash
node .ci/run-desktop-e2e.mjs stack
```

## Running locally

Start an isolated local stack (`scripts/start-stack.sh --mode local --no-jiuwenswarm` or `--jiuwenswarm`), export `E2E_BASE_URL` and `E2E_API_TOKEN`, then run:

```bash
node .ci/run-desktop-e2e.mjs stack
```
