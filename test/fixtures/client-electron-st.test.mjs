// Copyright (C) 2026-2026 Huawei Technologies Co., Ltd
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createTest } from "../support/tagged/compat.mjs";
import { runCase } from "../../scripts/client-electron-st-runner.mjs";

const manifest = JSON.parse(readFileSync(fileURLToPath(new URL("../st-client-electron/manifest.json", import.meta.url)), "utf8"));
const { test } = createTest(import.meta.url, { tags: ["category:st", "os:windows", "arch:amd64", "model:none", "tier:l2"] });

for (const entry of manifest.cases) {
  test(entry.scenario, { id: entry.id }, async () => {
    const result = await runCase(entry, { root: fileURLToPath(new URL("../..", import.meta.url)) });
    assert.ok(["PASS", "BLOCKED", "WEAK", "NOT_IMPLEMENTED", "FAIL"].includes(result.status), `${entry.id}: invalid final status`);
    assert.ok(result.action && result.finalStateAssertion, `${entry.id}: independent action and final-state assertion are required`);
    if (["BLOCKED", "WEAK", "NOT_IMPLEMENTED", "FAIL"].includes(result.status)) assert.ok(result.reason, `${entry.id}: non-PASS must include a reason`);
    if (result.status === "PASS") assert.ok(result.evidence?.length, `${entry.id}: PASS must include external final-state evidence`);
  });
}
