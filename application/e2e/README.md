# Packaged Electron Desktop Client E2E (`tier:l4`)

Automated end-to-end smoke tests for the real packaged ScienceDiscovery Electron client
(`application/`, `sd-shell`) on **Windows x64** and **macOS arm64**.

## Tags (reusing closed vocabulary in `test/support/tagged/schema.json`)

- **Windows x64**: `@category:e2e @tier:l4 @os:windows @arch:amd64 @model:mock @sandbox:none`
- **macOS arm64**: `@category:e2e @tier:l4 @os:macos @arch:arm64 @model:mock @sandbox:seatbelt`

Windows L4 runs after installation of the current build in the PR/merge,
daily/release and Windows package jobs. Desktop UI Mock keeps its existing
changed-path selection; Desktop Stack Mock runs as a separate Linux L2 job.
Windows real-model L5 runs only in daily (Nightly) and release, after the L4
installer job succeeds. The final gate requires those jobs to pass. macOS
packaged E2E runs in the client workflow.

The Windows L5 job reuses repository variables `E2E_LLM_BASE_URL`,
`E2E_LLM_MODEL`, `E2E_JUDGE_BASE_URL`, `E2E_JUDGE_MODEL`, and secrets
`E2E_LLM_TOKEN`, `E2E_JUDGE_TOKEN`, `HF_TOKEN`. HF access must be authorized
for the pinned BiomniBench dataset. Missing configuration fails the job.

## What is covered

1. **Silent install & uninstall** (`run-packaged-smoke.mjs`):
   - Windows: NSIS `/S /D=<tmp>` silent install → Electron smoke → silent uninstall `/S`.
   - macOS: `hdiutil attach -nobrowse` → copy `.app` → Electron smoke → `hdiutil detach`.
2. **Cold-start wizard & `userData` isolation**: verifies `SD_SHELL_USER_DATA_DIR` isolates
   Electron `userData` (and single-instance lock) without touching host user data.
3. **Embedded stack lifecycle & stub-model turn**: boots the bundled API/Runner/JiuwenSwarm
   stack, completes a deterministic stub-model conversation turn, verifies main-process native
   `dialog.showSaveDialog` stubbing, and asserts clean backend shutdown with no orphan processes.

## Running locally

```bash
# Against an already-unpacked build (L4 mock smoke, free & fast):
node application/e2e/run-packaged-smoke.mjs --exe application/release/win-unpacked/ScienceDiscovery.exe

# Slow-motion visual demo on your desktop (e.g. 800ms pause between clicks/keystrokes):
SD_E2E_SLOW_MO=800 node application/e2e/run-packaged-smoke.mjs --exe "D:\software\sd\ScienceDiscovery\ScienceDiscovery.exe"

# L5 real-model Windows Electron journeys (adapted from J5 / Idea Tree L5 / SRBench Evolve):
CI_ALLOW_REAL=1 E2E_LLM_BASE_URL=... E2E_LLM_MODEL=... E2E_LLM_TOKEN=... \
  node application/e2e/run-packaged-smoke.mjs --l5 --exe "D:\software\sd\ScienceDiscovery\ScienceDiscovery.exe"

# Against a Windows NSIS installer:
node application/e2e/run-packaged-smoke.mjs --installer application/release/ScienceDiscovery-0.4.0-win-x64-setup.exe

# Against a macOS DMG:
node application/e2e/run-packaged-smoke.mjs --installer application/release/ScienceDiscovery-0.4.0-arm64.dmg
```

## Fast client validation in CI

In Nightly's **Run workflow**, enable **clients-only** to run just the new
client chain. Leave GitCode publishing and macOS signing disabled. The same
chain can be dispatched directly as **Client E2E** (`client-e2e.yml`).
It runs alongside External ST and the core Gate during a full Nightly and has
its own **Client E2E result** verdict. A failure in unrelated core UT/ST cannot
prevent client jobs from starting. Full Nightly still requires all three chains.

Client jobs run the five new UI Mock cases, Desktop Stack Mock, installed
Windows L4 and six Windows L5 cases. Linux Runner SEA resources are built
without producing or testing the full Linux distribution; the Windows installer
is built from the checked-out commit. Installer build time and paid L5 analysis
remain part of the client chain. Existing broad UI Mock coverage remains in the
core Gate. Release and PR gates retain their original integrated client jobs.

The L5 job uses the `nightly-research` GitHub Environment. Its secrets/variables
must be configured on the personal fork as well. Workflow selection does not
bypass environment approvals or turn missing credentials into a pass.
