# Shared tagged test plan

The tagged runner is the source of truth for L1, UT and ST selection. Each test
source declares its category, target, tier and capability requirements. The
runner freezes the plan before execution and records every planned identity in
its result directory.

Desktop browser coverage is maintained by `apps/desktop/e2e` and
`apps/desktop/e2e-real`. Those suites use `.ci/run-desktop-e2e.mjs` and
`.ci/run-desktop-real-isolated.mjs`, so they do not participate in the tagged
shared runner or its service-stack lifecycle.

The active local entry points are:

```bash
pnpm ci:l1
pnpm ci:ut
pnpm ci:st
pnpm ci:e2e
CI_ALLOW_REAL=1 pnpm ci:e2e:real
```

A layer passes only when all selected identities execute successfully. Missing
prerequisites are recorded in preflight results and fail the corresponding
layer. The repository's CI contract checks that package test files remain in
the shared collection scope and that the layer scripts keep their declared
entry points.
