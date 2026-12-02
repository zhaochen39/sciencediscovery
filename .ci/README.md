# ScienceDiscovery CI

The shared tagged runner freezes the L1, UT, and ST plan from source
declarations. Desktop Playwright entry points collect and reconcile their own
plans. Distribution jobs build and validate the deliverable artifacts.

## Five cumulative tiers, one source catalog

| Profile | Trigger and coverage |
| --- | --- |
| L1 | Every PR, including drafts, runs architecture, catalog, metadata, and documentation checks. Documentation-only changes use the documentation fast path. |
| L2 / `pr` | Non-draft PRs add hermetic UT/ST and Linux binary and Docker gates. Changed paths can also select Desktop browser checks and manifest-driven ST groups. |
| L3 / `merge` | The merge queue reruns L1, UT, and ST on the group SHA and adds Desktop mocked checks, UI-ST, the basic real shard, and the isolated Desktop smoke. Changed paths also select applicable system ST. |
| L4 / `daily` | Nightly adds the full scheduled real plan, Linux binary, Windows installer, macOS ARM64 DMG/ZIP, and Docker gates. Nightly also requires native real ST and Linux external ST. |
| L5 / `release` | Release adds the active public release benchmark cases and requires Linux external ST. A passing version-tag run prepares the draft Release and its assets for maintainer publication. |
| `package` | Manual packaging runs L1 and the selected distribution builds. |

`ci.yml` accepts `pr`, `merge`, and `release` for direct dispatch. Use the
**Nightly** workflow for a manual full L4 run and **Release** for a manual full
L5 run. Direct **CI** dispatch with `profile=release` runs the reusable L5 jobs.
Nightly and Release separately call `external-st.yml` for its three Linux
fixture groups (`standard`, `sdk`, and `privileged`). Both manual L5 entry points
collect UT/ST coverage. Version-tag
runs skip coverage.

### Local entry points

Run from the repository root. Use a writable results and scratch directory in
a local shell.

```bash
export CI_RESULTS_DIR=.tmp/ci-results CI_RUNTIME_DIR=.tmp/ci-runtime
pnpm ci:l1
pnpm ci:ut
pnpm ci:st
pnpm ci:summary
pnpm ci:e2e
node .ci/run-desktop-e2e.mjs ui-st
```

`pnpm test:shared` runs the combined tagged L1/UT/ST plan. `pnpm ci:summary`
defaults to `.tmp/ci-results` and reports tagged plans. Use the Desktop result
files below for browser counts. Direct tagged runs default to
`.test-runs/<slice>`, the UT/ST layer wrappers default to `/ci-results`, and
Desktop browser runs default to `.ci-results`.

`pnpm test:policy` prints the source-tag selection. Use `pnpm test:list --profile
merge --slice st` for the selected ST plan. The opt-in NPU ST layer requires a
dedicated Linux/amd64 host with Ascend support and a MindSpore-enabled
interpreter. Its preflight checks that MindSpore reports an Ascend device.

```bash
CI_ALLOW_NPU=1 SCIENCE_AGENT_NPU_PYTHON=/path/to/npu/python pnpm ci:st:npu
```

### Desktop browser setup

The Playwright dependency manifest and lockfile live in `test/e2e.package.json`
and `test/e2e.package-lock.json`.

```bash
node test/sync-e2e.mjs --write
npm ci --prefix .e2e
node test/sync-e2e.mjs --link
pnpm --filter '@sciencediscovery/desktop^...' build
node .e2e/node_modules/playwright/cli.js install chromium
```

The mocked suite serves Desktop Vite on port 4175 and answers API routes from
a per-page fixture. UI-ST selects the `@ui-st` subset. The Desktop System Chromium job runs the selected system ST slices.
See [the ST suite inventory](../test/st-legacy.md) for manifest-driven coverage.

For the isolated real smoke, build the workspace with `pnpm build` and supply `E2E_LLM_BASE_URL`, `E2E_LLM_MODEL`, and `E2E_LLM_TOKEN` and run
`CI_ALLOW_REAL=1 pnpm ci:e2e:real` on a Linux host with the required sandbox
and stack dependencies. Its Vite server runs on 4176 with the isolated
`E2E_BASE_URL` as its API target. See the
[Desktop suite instructions](../apps/desktop/e2e-real/README.md) for the
real and [stack-backed suites](../apps/desktop/e2e-stack/README.md) for the
deterministic service-backed journeys.

### Real cases, prerequisites and usage

The reusable Real E2E workflow collects Desktop Playwright cases and freezes
their identities from the real tier profile before it starts a worker.
The verified frozen plan includes the five upstream additions.

| Profile | Planned identities | Shards |
| --- | ---: | --- |
| L3 / `merge` | 10 | `basic` |
| L4 / `daily` | 27 | `basic` and 17 research workers (`research-1` through `research-17`) |
| L5 / `release` | 72 | `basic` and 62 research workers (`research-1` through `research-62`) |

The `basic` shard runs its cases serially. Each research worker runs one
planned identity. The merge profile also runs the isolated Desktop smoke and
reports it separately from the frozen matrix. Real E2E uses the
`nightly-research` Environment. Scheduled profiles also run native real ST
through `CI_ALLOW_REAL=1 pnpm ci:st:real`.

The matrix workers start a fresh stack through `.ci/run-desktop-research.sh`.
Daily and Release retry eligible failed cases once on a fresh stack. The case
accounting job reconciles the frozen plan and reported results.

Manual **CI** and **Release** dispatches offer `max-parallel` values of 1, 2,
or 4. The default is 2. Merge queue, Nightly, and version-tag Release runs
use the default. Keep backend selection independent of tier selection.

### Documentation-only changes

PR and merge-group changes classified as documentation-only run
`pnpm docs:check` in L1. The merge gate checks the L1 result for non-draft PRs
and merge groups. Heavy test and distribution jobs skip. The same command runs Markdown lint and checks repository-local
link and image targets.

### On-demand package artifacts

In **Actions → Package → Run workflow**, select the branch and the
`package-platform` input.

| Target | Artifacts and signing |
| --- | --- |
| `linux-windows` (default) | Native x86_64 and ARM64 Linux binaries, then a Windows x64 NSIS installer. |
| `macos` | Apple Silicon DMG and ZIP with ad-hoc signing for build verification. |
| `macos-signed` | Apple Silicon DMG and ZIP with Developer ID signing and notarization. Requires the `SD_MAC_*` repository secrets. |
| `all` | Linux and Windows builds, plus signed and notarized macOS artifacts. Requires the same macOS secrets. |

The `package-gate` job checks the selected builds. Artifacts carry the revision
and are retained for seven days. The macOS upload includes the DMG, updater
ZIP, `latest-mac.yml`, and ZIP blockmap. Signed builds also upload the uninstaller.
Nightly and Release verify the ad-hoc signed macOS artifacts. See the
[signed macOS release instructions](../application/scripts/README-signed-release.md).

The Windows NSIS job waits for both Linux Runner SEA artifacts and requires
them during backend assembly. It uses uv 0.13.7 and the Windows x64 CPython
archive and checksum in [windows-packaging-python.json](windows-packaging-python.json).
Packaging normalizes shipped venv launchers to the bundled interpreter and
checks the staged `python/BUILD`. Look for `windows-desktop-diagnostics-<sha>`
when the job uploads failure or cancellation evidence.

```bash
gh workflow run package.yml --ref <branch> -f package-platform=macos-signed
```

### Merge queue and credentials: repository setup

In the default-branch ruleset, enable **Require status checks to pass** with
`merge-gate` from GitHub Actions and enable **Require merge queue**.
Require approval of the current PR head and dismiss stale approvals.
Review the current head before choosing **Merge when ready**. The queue reruns the gate on the merged
candidate and merges automatically when required checks and reviews pass.
Configure `nightly-research` as the Environment holding real-model secrets.
The queue's maintainer review is the authorization for running the candidate
with those credentials. Planning reads non-secret Environment variables. Real workers receive the
secrets after planning.

- Variables include `E2E_LLM_BASE_URL`, `E2E_LLM_MODEL`, `E2E_JUDGE_BASE_URL`,
  and `E2E_JUDGE_MODEL`.
- Secrets include `E2E_LLM_TOKEN`, `E2E_JUDGE_TOKEN`, `JINA_API_KEY`, and
  `HF_TOKEN`.
- If the Environment restricts branches and tags, allow the default branch,
  intended queue refs, version tags, and trusted dispatch refs.

An opt-in `CI_SELF_HOSTED_MERGE_QUEUE=true` routes merge-queue UT, ST, and
Desktop mocked checks to the `sciencediscovery` pool. Credential-free
policy, L1, coverage, gate, and real plan/accounting jobs use
`sciencediscovery-light`. `CI_SELF_HOSTED_REAL_E2E=true` additionally routes
credentialed L3 workers to `sciencediscovery` when both variables are enabled.
The `nightly-research` Environment still supplies credentials. Scheduled
research and distribution jobs use GitHub-hosted runners.

Turn on merge-queue routing after the light and heavy runner pools are
available and warm. The self-hosted jobs reuse the local `/ci-cache` and
require working Bubblewrap and Chromium system dependencies. Clearing
`CI_SELF_HOSTED_MERGE_QUEUE` affects newly queued runs. Requeue runs waiting on
an unavailable pool. The job-completed hook clears temporary run data.

#### Self-hosted routing for trusted pull requests

The GitHub-hosted policy job routes a PR to `sciencediscovery-pr` when its
author has association `OWNER`, `MEMBER`, or `COLLABORATOR`, the author owns
the head repository, and the triggering GitHub actor is that author.
The policy log records the decision. Register PR runners only with the `sciencediscovery-pr` pool label and keep
their `/ci-cache` and `/runner-state` mounts separate from the merge-queue
pools. Use the job-completed hook to clear temporary state. Distribution jobs
use GitHub-hosted runners. Keep fork approval configured in **Settings →
Actions → General → Fork pull request workflows → Require approval for all
external contributors**.

## Results and artifacts

| Result | Evidence |
| --- | --- |
| `<CI_RESULTS_DIR>/<layer>/tagged/` | Tagged `plan.json`, `preflight.json`, and `summary.json` with planned, executed, passed, failed, and skipped counts. |
| `desktop-mocked-results` | `desktop-mocked.json` and `desktop-ui-st.json` for the modes CI selected. Each mode writes its raw `plan.json`, `playwright-results.json`, and test outputs under `desktop-runs/<mode>/`. |
| `desktop-real-results` | `desktop-real.json` plus isolated Desktop smoke evidence. |
| `real-e2e-plan`, `real-e2e-results-*`, `real-e2e-verdict` | Frozen real matrix, per-worker evidence, and reconciled suite verdict. |
| `desktop-system-results-*` | Desktop System Chromium report and evidence per selected slice. |
| `st-external-results-*` | Linux external ST evidence for each fixture group. |

The merge gate uses `.ci/desktop-report.mjs` to check Desktop summaries.
Uploads of hidden result directories set `include-hidden-files: true`.

## Coverage reporting

UT and ST collect coverage on the same execution that produced their summaries.
CI uploads the manifests and data as `ut-coverage` and `st-coverage`.
`pnpm coverage:report` merges those layers without executing tests. The
report reflects the affected ST selection for PR and merge-queue runs.
Desktop browser evidence is reported separately from Node and Python coverage.

```bash
export CI_RESULTS_DIR=$PWD/.ci-results CI_RUNTIME_DIR=$PWD/.ci-runtime
pnpm ci:ut -- --profile pr --coverage
pnpm ci:st -- --profile pr --coverage
pnpm coverage:report -- --layer ut=.ci-results/ut/tagged/coverage \
  --layer st=.ci-results/st/tagged/coverage
```

## CI image

The image provides Node.js, pnpm, Python, uv, Bubblewrap, build tools, and
Chromium dependencies. Build it with the dedicated `.ci` context. For a multi-architecture image,
use `docker buildx build` with `--platform linux/amd64,linux/arm64`.

```bash
docker build --file .ci/Dockerfile --tag sciencediscovery-ci:test .ci
```

Mount a checkout at `/src` and a writable results directory at `/ci-results`.
Use a checkout with its own `.git` directory when running inside the container.
Run as the checkout owner. Container installs bind `node_modules` to the
container store, so use a dedicated checkout for container runs or reinstall
workspace dependencies on the host before switching back. Bubblewrap tests require Linux user namespaces on
the host. See [the sandbox capability](../CONTRIBUTING.md#the-sandbox-capability).

```bash
docker run --rm --user "$(id -u):$(id -g)" \
  --security-opt seccomp=unconfined --security-opt apparmor=unconfined \
  --security-opt systempaths=unconfined \
  -v <repo>:/src -v <host-results>:/ci-results \
  sciencediscovery-ci:test pnpm ci:ut
```
