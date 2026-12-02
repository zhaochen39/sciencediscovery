# ScienceDiscovery CI

The CI image contains Node.js, pnpm, Python, uv, Bubblewrap, build tools and the
pinned Chromium dependencies used by the repository test layers. Product source
and test dependencies come from the checkout mounted at `/src`.

## Test layers

The shared tagged runner owns L1, UT and ST selection. It collects source tags
from `test/support/tagged/profiles.mjs`, freezes a plan, executes every selected
identity and writes `plan.json`, `preflight.json` and `summary.json` under the
results directory.

Desktop browser tests have their own entry points because the desktop Vite app
and its API fixture provide the complete product surface for each browser run.
The mocked suite is run with `.ci/run-desktop-e2e.mjs mocked`, continuous UI state
checks use `.ci/run-desktop-e2e.mjs ui-st`, and credentialed real smoke journeys
use `.ci/run-desktop-real-isolated.mjs`.

```bash
pnpm ci:l1
pnpm ci:ut
pnpm ci:st
pnpm ci:e2e
CI_ALLOW_REAL=1 pnpm ci:e2e:real
```

`pnpm ci:e2e` runs the Desktop mocked suite. It does not start the API stack.
The Desktop fixture answers the required `/api` routes in the browser process,
so every page gets an isolated deterministic state. The real Desktop wrapper
starts an isolated API and Runner pair, registers a remote Runner, and then
runs `apps/desktop/e2e-real` against that stack.
The real cases in `apps/desktop/e2e-real` use the same Desktop service entry
as the product. The scheduled plan collects the specs with Playwright, applies
the shared tier profiles, and freezes the case identities before any worker
starts.
The deterministic service-backed research journeys live under `apps/desktop/e2e-stack` and are run manually against an isolated stack.

## CI profiles

The profiles are cumulative.

| Profile | Browser coverage |
| --- | --- |
| `pr` | Changed Desktop mocked specs, with the full suite when shared Desktop fixtures or configuration change |
| `merge` | Full Desktop mocked and UI-ST suites, the L3 `Real E2E (basic)` shard, and the Desktop smoke |
| `daily` | Full Desktop mocked and UI-ST suites, distributions, and the L3/L4 real plan |
| `release` | Full Desktop mocked and UI-ST suites, distributions, and the L3/L4/L5 real plan |

Nightly runs `Real E2E (basic)` and `Real E2E (research-1)` through
`Real E2E (research-13)`. Release adds the active BiomniBench-DA cases to the
same matrix, one per worker. The case accounting job reconciles every planned
identity and applies the Biomni scoring policy on Release. Daily and Release
retry failed cases once on a fresh stack.

The real workers start an isolated local service stack with
`.ci/run-desktop-research.sh` and serve the Desktop UI through Playwright.
They use the model and benchmark credentials from the `nightly-research`
environment.

## Results and artifacts

Desktop runs write one summary per mode in `CI_RESULTS_DIR`.

- `desktop-mocked.json` records the mocked suite result.
- `desktop-ui-st.json` records the continuous UI-ST result.
- `desktop-real.json` records the credentialed L3 Desktop smoke result.
- `real-e2e-plan` contains the frozen real matrix, `real-e2e-results-*` contains
  the scored evidence per worker, and `real-e2e-verdict` contains the suite verdict.
- `desktop-runs/<mode>/plan.json` and `playwright-results.json` contain the raw plan and Playwright report.

The merge gate reconciles the Desktop mocked and UI-ST summaries with
`.ci/desktop-report.mjs`. Hidden files are included when `.ci-results` is
uploaded because the result directory itself is hidden.

## Desktop browser setup

The shared Playwright dependency manifest lives in `test/e2e.package.json` and
`test/e2e.package-lock.json`. Synchronize it into `.e2e` before installing:

```bash
node test/sync-e2e.mjs --write
npm ci --prefix .e2e
node test/sync-e2e.mjs --link
.e2e/node_modules/.bin/playwright install chromium
```

The mocked configuration serves `apps/desktop` on port 4175. The real
configuration serves it on port 4176 and proxies API requests to the isolated
stack supplied by `E2E_BASE_URL`.

## Coverage

UT and ST collect coverage during the same execution that produced their
summaries. `pnpm coverage:report` merges the uploaded layer data. Desktop
browser runs are result and behavior gates and do not contribute to the Node
coverage report.

## Local result locations

When `CI_RESULTS_DIR` is unset, tagged layers write to `.test-runs/<slice>` and
Desktop browser runs write to `.ci-results`. Set `CI_RESULTS_DIR` and
`CI_RUNTIME_DIR` to writable directories when running outside the CI image.
