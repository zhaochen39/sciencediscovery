# BiomniBench-DA offline evaluation tools

The repository retains the BiomniBench-DA manifest, case data, rubric helpers,
local scoring, preparation, rescore, and verification utilities for research
work. The benchmark journey now runs through the Desktop real entry, while the
scoring and preparation tools remain independent of the browser runner.

The Desktop journey uses `apps/desktop/e2e-real/biomnibench-da.real.spec.ts` and
submits each task through the Desktop composer before collecting the same artifacts
and metrics used by the benchmark evaluator. Keep credentials and model
configuration outside scripts and reports.

The release profile runs the active public task set in isolated Desktop workers,
one task per worker. The `biomni-gate` job requires complete scored metrics for
all active tasks and evaluates `.ci/biomni-gate.json` before the release gate can
pass. Merge and daily Desktop real suites exclude these L5 tasks.

## Local checks

```bash
python -m unittest discover -s test/benchmarks/biomnibench-da -p test_local_rubrics.py
python -m unittest discover -s test/benchmarks/biomnibench-da -p test_repeat_grade.py
python test/benchmarks/biomnibench-da/verify.py --help
python test/benchmarks/biomnibench-da/rescore.py --help
python test/benchmarks/biomnibench-da/judge.py --help
```

`manifest.json` remains the provenance source for the public task set.
`l5-excluded.json` records the explicitly retired task IDs. `metrics.mjs` and
the Python scoring modules validate recorded result documents and preserve
per-task measurements without silently treating incomplete data as a pass.

The benchmark-specific scoring contract remains separate from the product journey,
but its browser execution uses the Desktop frontend. The real suite entry is
`apps/desktop/e2e-real/biomnibench-da.real.spec.ts`.
