# JiuwenSwarm migration status

ScienceDiscovery uses JiuwenSwarm as the default execution backend for the
service stack. The Desktop client reaches the control API through the public
adapter port, while the API and Runner keep their private service boundaries.

## Current validation

- Unit and service tests exercise the adapter, API, Runner, gateway, and
  sandbox contracts through the shared L1, UT, and ST plans.
- `apps/desktop/e2e` validates the Desktop client against deterministic
  in-browser API fixtures.
- `apps/desktop/e2e-real` validates the Desktop client against an isolated API,
  Runner, and configured model at the merge, daily, and release profiles.
- The Biomni benchmark remains a separate research gate with its own dataset,
  measurements, and accounting artifacts.

## Runtime topology

```text
Desktop client ─▶ adapter :4310 ──proxy──▶ control API :4410
                                      └──▶ Runner :4311
```

The native execution path remains available for targeted service regression
work. Backend selection belongs to the service or benchmark entry point.

## Evidence

Desktop browser runs publish a frozen Playwright plan, execution report, and
reconciled summary under `desktop-mocked-results` or `desktop-real-results`.
Service and benchmark jobs publish their own summaries. A run is accepted only
when every planned identity has one matching result and the selected capability
requirements were available.
