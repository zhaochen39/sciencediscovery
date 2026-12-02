---
name: ci
description: Maintain the ScienceDiscovery CI policy and Desktop test gates
---

# CI

The repository has one shared tagged plan for L1, UT, and ST. Desktop browser
coverage is scheduled separately because the Desktop Vite app owns its fixture,
Playwright plan, and result format.

## Entry points

Use the repository scripts rather than composing a second workflow command.

```bash
pnpm ci:l1
pnpm ci:ut
pnpm ci:st
pnpm ci:e2e
CI_ALLOW_REAL=1 pnpm ci:e2e:real
pnpm ci:selftest
```

`pnpm ci:e2e` runs `.ci/run-desktop-e2e.mjs mocked`. The real entry uses
`.ci/run-desktop-real-isolated.mjs`. The shared tagged runner must not collect
or execute Desktop browser specs.

## Profiles

- `pr` runs L1 plus the selected Desktop mocked specs when a Desktop browser
  path changes.
- `merge` runs the full Desktop mocked and UI-ST suites plus Desktop real E2E.
- `daily` and `release` retain the merge coverage and add their distribution or
  release gates.

The policy job owns changed-path routing. The Desktop report gate reconciles
`desktop-mocked.json` and `desktop-ui-st.json`. The real job publishes
`desktop-real.json` and its Playwright evidence separately.

## Workflow changes

Keep job names synchronized with `.ci/tier-policy.mjs`. Jobs selected by a
profile must be successful, and jobs outside that profile must be skipped.
Documentation-only changes still run L1 documentation checks and the merge gate
while heavy jobs remain skipped.

When a job uploads a path beginning with `.`, set `include-hidden-files: true`.
Use overwrite for coverage artifacts that a later job downloads by exact name.
Preserve the original test exit code when uploading diagnostics.

## Failure review

Read the job log and the matching artifact for the exact commit. For Desktop
failures inspect the collected plan, Playwright report, summary, traces, and
screenshots. A missing prerequisite is a blocked run. A missing or duplicate
result is an accounting failure. Do not convert either condition into a pass.
