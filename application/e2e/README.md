# Packaged Electron Desktop Client E2E (`tier:l4`)

Automated end-to-end smoke tests for the real packaged ScienceDiscovery Electron client
(`application/`, `sd-shell`) on **Windows x64** and **macOS arm64**.

## Tags (reusing closed vocabulary in `test/support/tagged/schema.json`)

- **Windows x64**: `@category:e2e @tier:l4 @os:windows @arch:amd64 @model:mock @sandbox:none`
- **macOS arm64**: `@category:e2e @tier:l4 @os:macos @arch:arm64 @model:mock @sandbox:seatbelt`

No new tag group is added. Linux `pr` (L2) and `merge` (L3) plans automatically exclude these
tests because they target `linux/amd64`; they run on Windows/macOS runners after packaging in
`daily` (L4), `release` (L5), and on-demand `package` workflows.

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
# Against an already-unpacked build:
node application/e2e/run-packaged-smoke.mjs --exe application/release/win-unpacked/ScienceDiscovery.exe

# Against a Windows NSIS installer:
node application/e2e/run-packaged-smoke.mjs --installer application/release/ScienceDiscovery-0.4.0-win-x64-setup.exe

# Against a macOS DMG:
node application/e2e/run-packaged-smoke.mjs --installer application/release/ScienceDiscovery-0.4.0-arm64.dmg
```
