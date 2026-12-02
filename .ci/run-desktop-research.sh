#!/usr/bin/env bash
# Copyright (C) 2026 Huawei Technologies Co., Ltd
# SPDX-License-Identifier: Apache-2.0
# Provision the product's full source stack; Playwright serves only the Desktop UI.
set -euo pipefail
cd -- "$(dirname -- "$0")/.."

if [[ "${CI_ALLOW_REAL:-}" != 1 || ! -f "${SCIENCE_TAG_PLAN:-}" || $# -eq 0 ]]; then
  echo 'BLOCKED: a real Desktop worker requires opt-in and a frozen shard plan' >&2
  exit 2
fi

results="${CI_RESULTS_DIR:-.ci-results}"
mkdir -p "$results"
root="$(mktemp -d "${RUNNER_TEMP:-/tmp}/sd-desktop-research.XXXXXXXX")"
stack_pid=""
swarm_setup=0
cleanup() {
  if [[ -n "$stack_pid" ]]; then
    kill -TERM -- "-$stack_pid" 2>/dev/null || true
    wait "$stack_pid" 2>/dev/null || true
  fi
  if [[ "$swarm_setup" == 1 ]]; then
    bash scripts/jiuwenswarm.sh stop >> "$results/stack.log" 2>&1 || true
  fi
  rm -rf -- "$root"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

export SCIENCE_DISCOVERY_DATA_DIR="$root/data"
export JIUWENSWARM_HOME="$root/swarm-home"
export JIUWENSWARM_ROOT="$root/swarm-install"
export JIUWENSWARM_SRC="${JIUWENSWARM_SRC:-$JIUWENSWARM_ROOT/src}"
export JIUWENSWARM_INSTANCE=sd-desktop-research
export SCIENCE_AGENT_JIUWENSWARM_OVERRIDES=1 SCIENCE_AGENT_JIUWENSWARM_SUBAGENTS=task
export SCIENCE_AGENT_HOST=127.0.0.1 SCIENCE_AGENT_PORT=4410 SCIENCE_AGENT_LEGACY_PORT=4510
export SCIENCE_AGENT_RUNNER_HOST=127.0.0.1 SCIENCE_AGENT_RUNNER_PORT=4411
export SCIENCE_AGENT_RUNNER_URL=http://127.0.0.1:4411
export SCIENCE_AGENT_MEMORY_GRAPH_PORT=17774 SCIENCE_AGENT_MEMORY_GRAPH_URL=http://127.0.0.1:17774
export SCIENCE_AGENT_MEMORY_GRAPH_DATA_DIR="$SCIENCE_DISCOVERY_DATA_DIR/memory-graph"
export SCIENCE_AGENT_MEMORY_GRAPH_BACKEND=local SCIENCE_AGENT_MODEL_CATALOG_PATH="$PWD/test/fixtures/model-catalog.json"
export SCIENCE_AGENT_SAMPLE_SESSION=0 SCIENCE_AGENT_NPU_BROKER=0 SCIENTIFIC_ENVS="${E2E_SCIENTIFIC_ENVS:-0}"
export SCIENCE_AGENT_AUTH_TOKEN="$(node -p 'require("node:crypto").randomBytes(24).toString("hex")')"
export SCIENCE_AGENT_RUNNER_TOKEN="$(node -p 'require("node:crypto").randomBytes(24).toString("hex")')"
export E2E_API_TOKEN="$SCIENCE_AGENT_AUTH_TOKEN" E2E_BASE_URL=http://127.0.0.1:4410 E2E_MODEL_ID=
export E2E_API_URL="$E2E_BASE_URL"
if [[ -n "${CI_BIOMNI_CASE_ID:-}" ]]; then
  # The sampler and the session fixture must see the same root as API/Runner.
  export E2E_BIOMNI_FIXTURE_ROOT="$SCIENCE_DISCOVERY_DATA_DIR"
fi

for port in 4410 4411 4510 17774 4176; do
  if [[ -n "$(ss -H -ltn "sport = :$port")" ]]; then
    echo "BLOCKED: port $port is already in use" >&2
    exit 2
  fi
done
stack=(./scripts/start-stack.sh --mode local --no-node-build)
: > "$results/stack.log"
if [[ "${CI_E2E_BACKEND:-jiuwenswarm}" == jiuwenswarm ]]; then
  swarm_setup=1
  bash scripts/jiuwenswarm.sh setup >> "$results/stack.log" 2>&1
  export E2E_SWARM_TASK=1
  stack+=(--jiuwenswarm)
else
  stack+=(--no-jiuwenswarm)
fi
printf -v E2E_STARTUP_COMMAND '%q ' "${stack[@]}"
export E2E_STARTUP_COMMAND="${E2E_STARTUP_COMMAND% }"
setsid "${stack[@]}" >> "$results/stack.log" 2>&1 &
stack_pid=$!
for ((seconds=0; seconds<900; seconds++)); do
  if curl --noproxy 127.0.0.1 --max-time 2 --silent --fail "$E2E_BASE_URL/health" >/dev/null; then
    node .ci/configure-real-e2e.mjs >> "$results/stack.log" 2>&1
    "$@"
    exit
  fi
  kill -0 "$stack_pid" 2>/dev/null || break
  sleep 1
done
echo "BLOCKED: Desktop research stack did not become healthy; see $results/stack.log" >&2
exit 2
