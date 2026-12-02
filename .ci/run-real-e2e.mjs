// Copyright (C) 2026 Huawei Technologies Co., Ltd
// SPDX-License-Identifier: Apache-2.0
import { execFileSync, spawnSync } from 'node:child_process';
import { globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { canonical, createPlan, fileDigest, subplan, validatePlan, verifyResults } from '../test/support/tagged/plan.mjs';
import { preflight } from '../test/support/tagged/environment.mjs';
import { executionConfig, realShards } from '../test/support/tagged/execution.mjs';
import { assertPlaywrightCatalog, planGrep } from '../test/support/tagged/playwright-selection.mjs';
import { profiles } from '../test/support/tagged/profiles.mjs';
import { isProviderFaultOnlyWorkerFailure } from '../test/support/tagged/provider-fault.mjs';
import { retryableCaseFailures, shouldRetryFailedCases } from '../test/support/tagged/retry.mjs';

const [command, inputPath] = process.argv.slice(2);
const profile = profiles[process.env.CI_PROFILE];
const execution = executionConfig();
const results = resolve(process.env.CI_RESULTS_DIR || '.ci-results');
const reporter = './test/support/tagged/playwright-reporter.mjs';
const playwrightArgs = [
  '.e2e/node_modules/playwright/cli.js', 'test', '--config', 'apps/desktop/e2e-real/playwright.config.ts',
];
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const writeJson = (path, doc) => writeFileSync(path, JSON.stringify(doc, null, 2) + '\n');
const revision = () => execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();

function playwrightEnv(extra) {
  const env = { ...process.env, CI: '1', SCIENCE_TAG_PW_CATALOG: '', ...extra };
  // The frozen plan owns selection, including cases selected by benchmark CLIs locally.
  delete env.E2E_BIOMNI_CASE_IDS;
  delete env.E2E_DRB_CASE_IDS;
  return env;
}

function collect(path, args = []) {
  rmSync(path, { force: true });
  const collected = spawnSync(process.execPath, [...playwrightArgs, ...args, '--list', '--reporter', reporter], {
    env: playwrightEnv({ SCIENCE_TAG_PW_CATALOG: path }), stdio: 'inherit',
  });
  if (collected.status !== 0) throw new Error('PLAYWRIGHT_COLLECTION_FAILED');
  return readJson(path).catalog;
}

function evaluatorRevision() {
  const sources = globSync([
    'test/benchmarks/**/*.py', 'test/benchmarks/**/*.json', 'test/benchmarks/**/*.ts', 'test/benchmarks/**/*.mjs',
    'test/helpers/*result.mjs', 'test/helpers/real-delivery.*',
    'apps/desktop/e2e-real/biomnibench-da.real.spec.ts', '.ci/biomni-gate.mjs',
  ]).map(path => path.replaceAll('\\', '/')).sort();
  return fileDigest(sources.map(path => path + '\n' + fileDigest(readFileSync(path))).join('\n'));
}

function freezePlan() {
  mkdirSync(inputPath, { recursive: true });
  const catalog = collect(resolve(inputPath, 'playwright-catalog.json'));
  const plan = createPlan(catalog, {
    revision: revision(), profile: profile.name, execution, targets: profile.targets,
    selector: `(${profile.selector}) and (category:e2e and model:real)`,
  });
  writeJson(resolve(inputPath, 'plan.json'), subplan({ ...plan, evaluatorRevision: evaluatorRevision() }, plan.entries));
}

function runAttempt(plan, name) {
  const directory = resolve(results, name);
  mkdirSync(directory, { recursive: true });
  const planPath = resolve(directory, 'plan.json');
  const report = resolve(directory, 'playwright-tagged-results.json');
  rmSync(report, { force: true });
  writeJson(planPath, plan);
  const grep = planGrep(plan.entries.map(entry => ({
    ...entry, id: `playwright:${entry.source}::${entry.desktopTitle.map(encodeURIComponent).join('/')}`,
  })));
  const args = ['--grep', grep.source, '--output', resolve(directory, 'test-results')];
  try {
    assertPlaywrightCatalog(plan.entries, collect(resolve(directory, 'playwright-catalog.json'), args));
  } catch (error) {
    return { code: 1, results: [], errors: [error.message] };
  }
  const env = playwrightEnv({
    CI_RESULTS_DIR: directory, SCIENCE_TAG_PLAN: planPath, SCIENCE_TAG_PW_REPORT: report,
    E2E_JOURNEY_REPORTS: resolve(directory, 'journey-reports'),
    ...(plan.entries.some(entry => entry.requirements.includes('managed-python')) ? { E2E_SCIENTIFIC_ENVS: '1' } : {}),
  });
  const worker = spawnSync('bash', [
    '.ci/run-desktop-research.sh', process.execPath, ...playwrightArgs, ...args, '--reporter', `list,${reporter}`,
  ], {
    env, stdio: 'inherit',
  });
  try {
    return { code: worker.status ?? 1, ...readJson(report) };
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return { code: worker.status ?? 1, results: [], errors: ['PLAYWRIGHT_REPORT_MISSING'] };
  }
}

async function executeShard() {
  const fullPlan = validatePlan(readJson(inputPath));
  if (fullPlan.revision !== revision() || fullPlan.profile !== profile.name || fullPlan.evaluatorRevision !== evaluatorRevision()
    || canonical(fullPlan.execution) !== canonical(execution)) throw new Error('PLAN_EXECUTION_MISMATCH');
  const shard = realShards(fullPlan).find(item => item.name === process.env.CI_REAL_SHARD);
  if (!shard) throw new Error(`Unknown real E2E shard: ${process.env.CI_REAL_SHARD}`);
  const plan = subplan(fullPlan, fullPlan.entries.filter(entry => shard.keys.includes(entry.key)));
  const accounting = resolve(results, 'e2e-real/tagged');
  mkdirSync(accounting, { recursive: true });
  writeJson(resolve(accounting, 'plan.json'), plan);
  const checked = await preflight(plan);
  if (execution.backend !== 'jiuwenswarm') {
    for (const entry of plan.entries.filter(entry => entry.requirements.includes('swarm-task'))) {
      checked.problems.push({ key: entry.key, code: 'UNVERIFIED_CAPABILITY', requirement: 'swarm-task' });
    }
  }
  writeJson(resolve(accounting, 'preflight.json'), { ...checked, ok: checked.problems.length === 0 });
  const errors = checked.problems.map(problem => `${problem.code}: ${problem.key} ${problem.requirement ?? ''}`);
  const retryHistory = [];
  let finalResults = [];
  if (!errors.length) {
    const first = runAttempt(plan, 'real-standard');
    errors.push(...first.errors);
    finalResults = first.results;
    const failed = shouldRetryFailedCases(profile.name) ? retryableCaseFailures(first.results) : [];
    if (failed.length) {
      const keys = new Set(failed.map(result => result.key));
      const retry = runAttempt(subplan(plan, plan.entries.filter(entry => keys.has(entry.key))), 'real-standard-retry');
      errors.push(...retry.errors);
      const retried = new Map(retry.results.map(result => [result.key, result]));
      finalResults = first.results.map(result => {
        if (!keys.has(result.key)) return result;
        const again = retried.get(result.key);
        const recovered = again?.outcome === 'PASS';
        retryHistory.push({ key: result.key, firstOutcome: result.outcome,
          secondOutcome: again?.outcome ?? null, recovered, passed_after_retry: recovered });
        if (!again) return result;
        return {
          ...again, retriedAfterRetry: true, passed_after_retry: recovered,
          ...(result.providerFault ? { retriedAfterProviderFault: true } : {}),
          firstAttempt: { outcome: result.outcome, ...(result.providerFault ? { providerFault: result.providerFault } : {}) },
        };
      });
      if (retry.code && !isProviderFaultOnlyWorkerFailure(retry.code, retry.results)) errors.push(`PLAYWRIGHT_RETRY_FAILED: ${retry.code}`);
    }
    const allRecovered = retryHistory.length > 0 && retryHistory.every(result => result.recovered) && !first.errors.length;
    if (first.code && !allRecovered && !isProviderFaultOnlyWorkerFailure(first.code, first.results)) errors.push(`PLAYWRIGHT_WORKER_FAILED: ${first.code}`);
  }
  const summary = verifyResults(plan, finalResults, errors);
  writeJson(resolve(accounting, 'summary.json'), { ...summary, retryHistory });
  console.log(`${shard.name}: ${summary.status}; planned ${summary.planned}, executed ${summary.executed}, passed ${summary.passed}`);
  return summary.exitCode;
}

if (!['merge', 'daily', 'release'].includes(profile?.name) || !inputPath || !['plan', 'run'].includes(command)) {
  throw new Error('Set CI_PROFILE to merge, daily or release. Usage: run-real-e2e.mjs plan <output-dir> | run <plan.json>');
}
if (command === 'plan') freezePlan();
else process.exitCode = await executeShard();
