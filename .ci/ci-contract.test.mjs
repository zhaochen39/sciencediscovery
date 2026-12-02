// Copyright (C) 2026-2026 Huawei Technologies Co., Ltd
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import { createTest } from "../test/support/tagged/compat.mjs";
const { test } = createTest(import.meta.url, { tags: ["category:ut", "os:linux", "arch:amd64", "arch:arm64"] });
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";


import {
  assertCiContract,
  catalogProblems,
  defaultRepositoryRoot,
  utContractProblems,
  workspaceProjects,
} from "./ci-contract.mjs";
import * as catalog from "./test-catalog.mjs";
import { coverageSourceMapStep, resultsLabel } from "../test/support/tagged/shared.mjs";

// Repository-local, like the other script tests, so a fixture never lands
// outside the checkout CI cleans up.
const testRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", ".tmp", "ci-script-tests");

test("coverage source-map preparation selects TypeScript workspaces, not source-loaded JavaScript", async t => {
  await mkdir(testRoot, { recursive: true });
  const root = await mkdtemp(join(testRoot, "coverage-projects-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const directory of ["packages/network", "packages/model", "services/api", "config"]) {
    await mkdir(join(root, directory), { recursive: true });
    await writeFile(join(root, directory, "package.json"), "{}");
    if (directory !== "packages/network") await writeFile(join(root, directory, "tsconfig.json"), "{}");
  }
  assert.deepEqual(coverageSourceMapStep(root), ["pnpm", ["--recursive", "--filter", "./config", "--filter", "./packages/model", "--filter", "./services/api", "exec", "tsc", "-p", "tsconfig.json", "--sourceMap"]]);
  // Invalid configuration is still selected: tsc must report it, not silently skip it.
  await writeFile(join(root, "packages/model/tsconfig.json"), "invalid-json");
  assert.ok(coverageSourceMapStep(root)[1].includes("./packages/model"));
});

test("coverage source-map preparation does not run an unfiltered command without TS projects", async t => {
  await mkdir(testRoot, { recursive: true });
  const root = await mkdtemp(join(testRoot, "coverage-js-only-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "packages/network"), { recursive: true });
  await writeFile(join(root, "packages/network/package.json"), "{}");
  assert.equal(coverageSourceMapStep(root), undefined);
});

function mutableCatalog() {
  return {
    layers: structuredClone(catalog.layers),
    tagDimensions: structuredClone(catalog.tagDimensions),
    testCases: structuredClone(catalog.testCases),
  };
}

function utCase(copy, id) {
  const found = copy.testCases.find((testCase) => testCase.id === id);
  assert.ok(found, `${id} is missing from the catalog`);
  return found;
}

/** A workspace whose one package's tests sit where the caller puts them. */
async function workspaceFixture(t, testFiles) {
  await mkdir(testRoot, { recursive: true });
  const root = await mkdtemp(join(testRoot, "ci-contract-"));
  t.after(() => rm(root, { force: true, recursive: true }));
  await writeFile(join(root, "pnpm-workspace.yaml"), "packages:\n  - services/*\n");
  await writeFile(join(root, "package.json"), JSON.stringify({
    scripts: {
      "ci:l1": "node test/support/tagged/shared.mjs run --profile l1 --slice l1",
      "ci:e2e": "node .ci/run-desktop-e2e.mjs mocked",
      "ci:st": "node .ci/run-layer.mjs st",
      "ci:ut": "node .ci/run-layer.mjs ut",
    },
  }));
  await mkdir(join(root, "services", "runner"), { recursive: true });
  await writeFile(join(root, "services", "runner", "package.json"),
    JSON.stringify({ name: "@sciencediscovery/runner", scripts: { test: "node --test" } }));
  for (const name of testFiles) await writeFile(join(root, "services", "runner", name), "// a test\n");
  return root;
}

test("the checked-in catalog satisfies the whole CI contract", async () => {
  await assertCiContract();
});

test("UT is one layer case and it runs the UT slice", () => {
  const utCases = catalog.testCases.filter((testCase) => testCase.tags.includes("layer:ut"));
  assert.deepEqual(utCases.map((testCase) => testCase.id), ["ut.all"]);
  assert.deepEqual(utCases[0].command, ["pnpm", "ci:ut"]);
  // No wrapper: the shared runner starts JiuwenSwarm only for tests that declare it.
  assert.deepEqual(catalog.layers.ut, [["node", ["test/support/tagged/shared.mjs", "run", "--slice", "ut"]]]);
});

test("a layer:ut case that runs something other than ci:ut is rejected", async () => {
  const copy = mutableCatalog();
  utCase(copy, "ut.all").command = ["pnpm", "ci:ut:host"];
  const problems = await utContractProblems(copy);
  assert.match(problems.join("\n"), /ut\.all: a layer:ut case must run pnpm ci:ut/);
});

test("an unknown tag value in the scheduler catalog is rejected", () => {
  const copy = mutableCatalog();
  const target = utCase(copy, "ut.all");
  target.tags = target.tags.map((tag) => (tag === "layer:ut" ? "layer:unclassified" : tag));
  assert.match(catalogProblems(copy).join("\n"), /ut\.all: unknown tag layer:unclassified/);
});

test("a case missing a required dimension is rejected", () => {
  const copy = mutableCatalog();
  const target = utCase(copy, "ut.all");
  target.tags = target.tags.filter((tag) => !tag.startsWith("sandbox:"));
  assert.match(catalogProblems(copy).join("\n"), /ut\.all: expected exactly one sandbox:\* tag, found 0/);
});

test("a layer that runs something other than a slice of the shared plan is rejected", async () => {
  const copy = mutableCatalog();
  copy.layers.ut = [["pnpm", ["--recursive", "test"]]];
  const problems = await utContractProblems(copy);
  assert.match(problems.join("\n"), /layer ut runs pnpm --recursive test, which is not a slice of the shared plan/);
});

test("no wrapper may hand JiuwenSwarm to every process of a layer", async () => {
  const copy = mutableCatalog();
  copy.layers.ut = [["bash", ["scripts/with-jiuwenswarm.sh", "node", "test/support/tagged/shared.mjs", "run", "--slice", "ut"]]];
  const problems = await utContractProblems(copy);
  assert.match(problems.join("\n"), /layer ut runs bash scripts\/with-jiuwenswarm\.sh node test\/support\/tagged\/shared\.mjs run --slice ut, which is not a slice of the shared plan/);
  copy.layers.ut = [["bash", ["scripts/some-other-wrapper.sh", "node", "test/support/tagged/shared.mjs", "run", "--slice", "ut"]]];
  assert.match((await utContractProblems(copy)).join("\n"), /some-other-wrapper\.sh .* is not a slice of the shared plan/);
});

test("a package test file outside the collection scope is rejected", async (t) => {
  // `services/runner/src/**/*.test.ts` is collected; a sibling directory is not.
  const root = await workspaceFixture(t, ["stray.test.mjs"]);
  const problems = await utContractProblems(catalog, root);
  assert.match(problems.join("\n"), /services\/runner\/stray\.test\.mjs is outside the shared runner's collection scope/);
});

test("a package with a test script and no test file is rejected", async (t) => {
  const root = await workspaceFixture(t, []);
  const problems = await utContractProblems(catalog, root);
  assert.match(problems.join("\n"), /@sciencediscovery\/runner has a test script but no test file/);
});

test("a second UT entry point is rejected", async (t) => {
  const root = await workspaceFixture(t, []);
  const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  manifest.scripts["ci:ut:macos"] = "pnpm build && node --test services/runner/dist/macos-seatbelt.test.js";
  await writeFile(join(root, "package.json"), JSON.stringify(manifest));
  const problems = await utContractProblems(catalog, root);
  assert.match(problems.join("\n"), /script ci:ut:macos is a second UT entry point/);
});

test("an entry point that drifts off the shared runner is rejected", async (t) => {
  const root = await workspaceFixture(t, []);
  const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  manifest.scripts["ci:e2e"] = "bash .ci/removed-browser-runner.sh";
  await writeFile(join(root, "package.json"), JSON.stringify(manifest));
  const problems = await utContractProblems(catalog, root);
  assert.match(problems.join("\n"), /script ci:e2e must run node \.ci\/run-desktop-e2e\.mjs mocked/);
});

test("an entry point's arguments reach the shared runner, also behind the JiuwenSwarm wrapper", () => {
  const forwarded = ["--", "--profile", "daily", "--coverage"];
  const [ut] = catalog.layers.ut;
  // The wrapper starts the backend; the planner's flags still have to arrive,
  // or a nightly would quietly run the merge-gate profile without coverage.
  assert.deepEqual(catalog.stepArguments(ut, forwarded).slice(-4), forwarded);
  assert.deepEqual(catalog.stepArguments(["node", ["test/support/tagged/shared.mjs", "run", "--slice", "st"]], forwarded).slice(-4), forwarded);
  // A step that is not the planner gets none of them.
  assert.deepEqual(catalog.stepArguments(["pnpm", ["install", "--frozen-lockfile"]], forwarded), ["install", "--frozen-lockfile"]);
});

/**
 * The actions/upload-artifact steps of a workflow: each step's name, the paths
 * it uploads and excludes, and whether it asks for hidden files. Read as text,
 * since the steps are regular and nothing here parses YAML.
 */
function artifactUploads(workflow) {
  return workflow.split(/\n(?= *- )/).filter((step) => /uses: actions\/upload-artifact@/.test(step)).map((step) => {
    const lines = step.split("\n");
    const at = lines.findIndex((line) => /^\s*path:/.test(line));
    const inline = lines[at].replace(/^\s*path:\s*/, "").trim();
    const block = [];
    for (const line of lines.slice(at + 1)) {
      if (!line.trim() || line.search(/\S/) <= lines[at].search(/\S/)) break;
      block.push(line.trim());
    }
    const listed = inline === "|" ? block : [inline];
    return {
      name: step.match(/- name:\s*(.+)/)?.[1] ?? "(unnamed)",
      artifact: step.match(/^\s+name:\s*(.+)$/m)?.[1],
      always: /^\s*if:\s*always\(\)\s*$/m.test(step),
      condition: step.match(/^\s*if:\s*(.+)$/m)?.[1],
      retention: Number(step.match(/^\s*retention-days:\s*(\d+)/m)?.[1]),
      missing: step.match(/^\s*if-no-files-found:\s*(\S+)/m)?.[1],
      paths: listed.filter((path) => !path.startsWith("!")),
      excluded: listed.filter((path) => path.startsWith("!")).map((path) => path.slice(1)),
      hidden: /^\s*include-hidden-files:\s*true\s*$/m.test(step),
      overwrite: /^\s*overwrite:\s*true\s*$/m.test(step),
    };
  });
}

/** Artifact names a workflow downloads exactly, not by pattern. */
function exactArtifactDownloads(workflow) {
  return workflow.split(/\n(?= *- )/).filter((step) => /uses: actions\/download-artifact@/.test(step)).flatMap((step) => {
    const name = step.match(/^\s+name:\s*(.+)$/m)?.[1];
    return name && !name.includes("${{") ? [name] : [];
  });
}

/** The text of each job of a workflow, by job id. */
function workflowJobs(workflow) {
  workflow = workflow.replaceAll("\r\n", "\n");
  const body = workflow.slice(workflow.search(/^jobs:\s*$/m));
  return Object.fromEntries(body.split(/\n(?= {2}[\w-]+:\s*$)/m).slice(1).map((job) => [job.match(/^ {2}([\w-]+):/)[1], job]));
}

const throughDotDirectory = (upload) =>
  upload.paths.some((path) => path.split("/").some((segment) => segment.startsWith(".")));

test("every artifact upload from a dot-directory includes hidden files", async () => {
  // upload-artifact@v4 leaves out whatever is named with a leading dot, the
  // given path included: `path: .ci-results` uploads nothing and only warns.
  const directory = join(defaultRepositoryRoot, ".github", "workflows");
  const uploads = [];
  for (const file of (await readdir(directory)).filter((name) => name.endsWith(".yml"))) {
    for (const upload of artifactUploads(await readFile(join(directory, file), "utf8"))) uploads.push({ file, ...upload });
  }
  const fromDotDirectories = uploads.filter(throughDotDirectory);
  assert.deepEqual(fromDotDirectories.filter((upload) => !upload.hidden).map((upload) => `${upload.file}: ${upload.name}`), []);
  // Not vacuous: the layers' results are among the uploads it checked.
  for (const name of ["Upload UT results", "Upload ST results", "Upload combined E2E results"]) {
    assert.ok(fromDotDirectories.some((upload) => upload.name === name), `${name} was not found`);
  }
  // And it catches the step as it was.
  const [before] = artifactUploads(
    "      - name: Upload E2E results\n        uses: actions/upload-artifact@v4\n        with:\n          name: e2e-results\n          path: .ci-results\n          if-no-files-found: warn\n",
  );
  assert.ok(throughDotDirectory(before) && !before.hidden);
});

test("each layer uploads the coverage its run wrote, whichever profile ran it", async () => {
  // Nightly runs the gate with `profile: daily`. The runner used to put that
  // run under `daily-ut/`, the fixed `ut/` upload found nothing, and the
  // Coverage job failed on artifacts that were never uploaded. Every profile
  // now writes to the slice's own directory and records itself in plan.json.
  const ci = await readFile(join(defaultRepositoryRoot, ".github", "workflows", "ci.yml"), "utf8");
  const jobs = workflowJobs(ci);
  for (const layer of ["ut", "st"]) {
    const uploads = artifactUploads(jobs[layer]);
    const coverage = uploads.find((upload) => upload.name === `Upload ${layer.toUpperCase()} coverage data`);
    const results = uploads.find((upload) => upload.name === `Upload ${layer.toUpperCase()} results`);
    assert.ok(coverage && results, `${layer}: upload steps not found`);
    const written = `.ci-results/${resultsLabel(layer)}/tagged/coverage`;
    assert.deepEqual(coverage.paths, [written]);
    // The results artifact leaves out the same directory, which the coverage artifact carries.
    assert.deepEqual(results.excluded, [written]);
  }
  // The directory does not depend on the profile: the runner takes none.
  assert.equal(resultsLabel.length, 1);
});

test("release coverage is enabled for manual runs and disabled for version tag pushes", async () => {
  const directory = join(defaultRepositoryRoot, ".github", "workflows");
  const [ci, release] = await Promise.all(["ci.yml", "release.yml"].map(async (name) =>
    (await readFile(join(directory, name), "utf8")).replaceAll("\r\n", "\n")));
  assert.match(ci, /^  workflow_call:\n    inputs:\n(?: {6,}[^\n]*\n)*?      skip-coverage:\n(?: {8}description:[^\n]*\n)? {8}type: boolean\n {8}default: false$/m);
  const gate = workflowJobs(release).gate;
  assert.match(gate, /^      profile: release$/m);
  assert.match(gate, /^      skip-coverage: \$\{\{ github\.event_name == 'push' && github\.ref_type == 'tag' \}\}$/m);

  const jobs = workflowJobs(ci);
  const enabled = "!inputs['skip-coverage']";
  for (const layer of ["ut", "st"]) {
    const command = jobs[layer].split("\n").find((line) => line.includes(`run: pnpm ci:${layer} --`));
    assert.ok(command?.includes(`\${{ ${enabled} && '--coverage' || '' }}`), `${layer} coverage flag`);
    const upload = artifactUploads(jobs[layer]).find(({ artifact }) => artifact === `${layer}-coverage`);
    assert.equal(upload?.condition, `always() && ${enabled}`);
  }
  assert.ok(jobs.coverage.split("\n").some((line) => line.startsWith("    if:") && line.endsWith(`&& ${enabled} }}`)));
  assert.doesNotMatch(ci, /github\.workflow != 'Release'/);
});

test("a later job downloads the artifact from the latest attempt", async () => {
  // Re-running a job leaves the previous attempt's artifact beside the new one.
  // download-artifact resolves a name to one package, and that package can be
  // the older attempt: Coverage then treats a passed re-run as incomplete
  // because the manifest still says the first attempt failed. overwrite
  // deletes the previous package before the new upload.
  const directory = join(defaultRepositoryRoot, ".github", "workflows");
  const uploads = [];
  const downloads = new Set();
  for (const file of (await readdir(directory)).filter((name) => name.endsWith(".yml"))) {
    const workflow = await readFile(join(directory, file), "utf8");
    for (const upload of artifactUploads(workflow)) uploads.push(upload);
    for (const name of exactArtifactDownloads(workflow)) downloads.add(name);
  }
  assert.ok(downloads.has("ut-coverage") && downloads.has("st-coverage"));
  const missing = [...downloads].filter((name) => !uploads.some((upload) => upload.artifact === name && upload.overwrite));
  assert.deepEqual(missing, []);
});

test("Windows distribution gate builds the native Electron installer", async () => {
  const ci = await readFile(join(defaultRepositoryRoot, ".github", "workflows", "ci.yml"), "utf8");
  const job = workflowJobs(ci)["windows-desktop"];
  assert.ok(job, "windows-desktop job was not found");
  assert.match(job, /runs-on: windows-latest/);
  assert.match(job, /needs\.policy\.outputs\.windows_desktop == 'true'/);
  assert.match(job, /needs: \[policy, l1, binary\]/);
  assert.match(job, /PYTHONUTF8:\s*["']1["']/,
    "Windows JiuwenSwarm setup must force Python UTF-8 stdio");
  assert.match(job, /uv sync --locked --extra candidates/);
  assert.match(job, /node scripts\/jiuwenswarm\.mjs setup/);
  assert.match(job, /fetch-managed-micromamba\.mjs[\s\S]*--platform win32/);
  assert.match(job, /actions\/download-artifact@v4[\s\S]*pattern: windows-runner-sea-\*/);
  assert.match(job, /merge-multiple: true/);
  assert.match(job, /shell: bash\n\s+run: bash scripts\/package-sd-windows\.sh dist --force/,
    "the Windows gate must use the local packaging entry point with prebuilt SEA assets");
  // A single pwsh block reports only the last command's exit code, so the
  // desktop suite must have its own step; otherwise a failing suite is recorded
  // as a green step (#1182 review F1, #1187 review F2). Pinned here so the
  // split cannot be folded back into one step unnoticed.
  assert.match(job, /name: Test the desktop shell\n\s+run: pnpm --dir application test/,
    "the desktop suite must run in its own step");
  assert.match(job, /name: Typecheck the desktop shell\n\s+run: pnpm --dir application typecheck/,
    "typecheck must be a separate step, not a second command in the test step");
  assert.doesNotMatch(job, /Test and typecheck the desktop shell/,
    "the combined step masked a failing suite and must not return");
  const packagingScript = await readFile(join(defaultRepositoryRoot, "scripts", "package-sd-windows.sh"), "utf8");
  // Without the flag, electron-builder may attempt an implicit GitHub publish.
  assert.match(packagingScript, /pnpm -C "\$WIN_DESKTOP" dist --publish never/,
    "the shared installer entry point must build only (#1187)");
  const installer = artifactUploads(job).find((upload) => upload.artifact.includes("windows-desktop-installer"));
  assert.ok(installer, "Windows installer artifact was not found");
  assert.deepEqual(installer.paths, ["application/release/ScienceDiscovery-*-win-x64-setup.exe"]);
  assert.equal(installer.condition, undefined, "upload must run only when all preceding steps succeed");
  assert.match(job, /Get-ChildItem -Path 'application\/release\/ScienceDiscovery-\*-win-x64-setup\.exe' -File/);
  assert.match(job, /if \(\$installers\.Count -ne 1\) \{\s+throw/);
  assert.match(job, /if \(\$installers\[0\]\.Length -le 0\) \{\s+throw/);
  assert.equal(installer.missing, "error");

  const diagnostics = artifactUploads(job).find((upload) => upload.artifact.includes("windows-desktop-diagnostics-"));
  assert.ok(diagnostics, "Windows packaging diagnostics artifact was not found");
  assert.equal(diagnostics.condition, "failure() || cancelled()");
  assert.equal(diagnostics.missing, "warn");
  assert.deepEqual(diagnostics.paths, [
    "${{ runner.temp }}/windows-package.log",
    "application/release/builder-debug.yml",
    "application/build/resources/version.json",
    "application/build/resources/python/BUILD",
  ]);
});
