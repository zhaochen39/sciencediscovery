#!/usr/bin/env python3
"""Real memory sidecar process/HTTP/disk journeys; no production imports.

Run: services/memory-graph/.venv/bin/python test/api/memory-durability-journey.py --case ID
Uses loopback only, a private token and disposable persistent graph directory.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import traceback
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
STEPS = []


class Sidecar:
    def __init__(self, directory):
        self.directory = directory; self.graph = directory / "graph"; self.graph.mkdir(exist_ok=True)
        self.log = (directory / "service.log").open("a+")
        self.token = "owned-memory-durability-token"
        self.process = None
        self.http = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def start(self, overrides=None):
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
        self.origin = f"http://127.0.0.1:{port}"
        env = {**os.environ, "PYTHONPATH": str(ROOT / "services/memory-graph/src"),
               "SCIENCE_AGENT_MEMORY_GRAPH_PORT": str(port), "SCIENCE_AGENT_MEMORY_GRAPH_HOST": "127.0.0.1",
               "SCIENCE_AGENT_MEMORY_GRAPH_DATA_DIR": str(self.graph), "SCIENCE_AGENT_MEMORY_GRAPH_BACKEND": "local",
               "SCIENCE_AGENT_MEMORY_GRAPH_INTERNAL_TOKEN": self.token, "NO_PROXY": "127.0.0.1,localhost"}
        env.update(overrides or {})
        self.process = subprocess.Popen([sys.executable, "-m", "sciencediscovery_memory_graph.server"], cwd=ROOT,
                                        env=env, stdout=self.log, stderr=subprocess.STDOUT)
        deadline = time.monotonic() + 30
        while time.monotonic() < deadline:
            if self.process.poll() is not None:
                self.log.flush(); raise RuntimeError((self.directory / "service.log").read_text()[-5000:])
            try:
                self.call("/internal/ping"); return
            except (OSError, urllib.error.URLError):
                time.sleep(0.05)
        raise TimeoutError("actual memory service did not start")

    def stop(self):
        if self.process and self.process.poll() is None:
            self.process.terminate()
            try: self.process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                self.process.kill(); self.process.wait(timeout=5)
        self.process = None

    def call(self, path, body=None, expected=200):
        request = urllib.request.Request(self.origin + path, data=None if body is None else json.dumps(body).encode(),
            headers={"authorization": "Bearer " + self.token, "content-type": "application/json"})
        started = time.monotonic()
        try:
            with self.http.open(request, timeout=30) as response:
                code, value = response.status, json.load(response)
        except urllib.error.HTTPError as error:
            code, value = error.code, json.load(error)
        STEPS.append({"step": len(STEPS) + 1, "path": path, "expected_status": expected,
                      "actual_status": code, "seconds": round(time.monotonic() - started, 3),
                      "response": value if len(str(value)) < 6000 else {"summary": "large graph response", "total": value.get("total")}})
        assert code == expected, STEPS[-1]
        return value

    def observe(self, name, status="running", **extra):
        return self.call("/observe/subagent", {"subagent_id": name, "session_id": "owned-session", "turn_id": "turn",
            "objective": "Unicode provenance α", "created_at": "2026-11-01T00:00:00Z", "status": status, **extra})

    def snapshot(self):
        return self.call("/internal/research-package/export", {"session_ids": ["owned-session"]})


def torn_tail(sidecar):
    sidecar.start(); sidecar.observe("original"); before = sidecar.snapshot(); sidecar.stop()
    target = sidecar.graph / "nodes.jsonl"; valid = target.read_bytes()
    with target.open("ab") as stream: stream.write(b'{"id":"torn-utf8","props":{"text":"\xe4\xb8')
    sidecar.start(); sidecar.observe("after-restart"); got = sidecar.snapshot()
    properties = [x["properties"] for x in got["nodes"]]
    assert {x["task_id"] for x in properties} == {"subtask:subagent:original", "subtask:subagent:after-restart"}
    assert len(before["nodes"]) == 1 and all(x["objective"] == "Unicode provenance α" for x in properties)
    rows = [json.loads(line) for line in target.read_text(encoding="utf-8").splitlines()]
    assert rows and all(x.get("id") != "torn-utf8" for x in rows)
    assert target.read_bytes().startswith(valid)


def unavailable_backend(sidecar):
    sidecar.start(); sidecar.observe("retained"); original = sidecar.snapshot()
    target = sidecar.graph / "nodes.jsonl"; before = hashlib.sha256(target.read_bytes()).hexdigest()
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0)); unavailable_port = s.getsockname()[1]
    sidecar.call("/internal/neo4j-password", {"password": "owned-unused", "http_uri": f"http://127.0.0.1:{unavailable_port}", "user": "neo4j"})
    selected = sidecar.call("/internal/backend", {"backend": "neo4j"})
    assert selected["status"] == "degraded"
    assert sidecar.observe("must-not-pollute") == {"status": "degraded", "written": 0}
    assert hashlib.sha256(target.read_bytes()).hexdigest() == before
    sidecar.call("/internal/backend", {"backend": "local"})
    assert sidecar.snapshot() == original
    sidecar.observe("next-local")
    assert len(sidecar.snapshot()["nodes"]) == 2


def terminal_first(sidecar):
    sidecar.start()
    finish = "2026-11-01T00:00:05Z"
    sidecar.observe("completed-first", "completed", finished_at=finish, summary="")
    sidecar.observe("timeout-first", "timed_out", finished_at=finish)
    got = sidecar.snapshot(); props = {x["properties"]["task_id"]: x["properties"] for x in got["nodes"]}
    completed = props["subtask:subagent:completed-first"]; timeout = props["subtask:subagent:timeout-first"]
    assert completed.get("finished_at") == finish, completed
    assert completed.get("summary") == "Subagent completed without a text response.", completed
    assert timeout.get("status") == "failed" and timeout.get("failure_reason") == "timed_out", timeout
    assert timeout.get("finished_at") == finish and completed["seq"] != timeout["seq"]
    sidecar.stop(); sidecar.start(); assert sidecar.snapshot() == got
    sidecar.observe("completed-first", "completed", finished_at=finish, summary="")
    sidecar.observe("timeout-first", "timed_out", finished_at=finish)
    assert sidecar.snapshot() == got


def query_budget(sidecar):
    # Persisted graph is the supported on-disk input, not a monkeypatched
    # interpreter budget. More than 50k candidates crosses the production cap.
    with (sidecar.graph / "nodes.jsonl").open("w") as handle:
        for i in range(50001):
            handle.write(json.dumps({"id": f"n{i}", "labels": ["WebPage"], "props": {"session_id": "owned-session", "web_page_id": f"p{i}", "url": f"https://example.test/{i}", "title": "fixture"}}) + "\n")
    sidecar.start()
    failed = sidecar.call("/query/by-node-type", {"session_id": "owned-session", "node_types": ["WebPage"]}, expected=503)
    assert "memory_graph_query_limit" in str(failed), failed
    started = time.monotonic(); ping = sidecar.call("/internal/ping")
    assert ping == {"status": "ok"} and time.monotonic() - started < 2


CASES = {"R2-BPY-014": torn_tail, "R2-BPY-015": unavailable_backend, "R2-BPY-016": query_budget, "R2-DPY-003": terminal_first}


def main():
    parser = argparse.ArgumentParser(description=__doc__); parser.add_argument("--case", choices=CASES, required=True)
    args = parser.parse_args(); error = None; status = "FAIL"
    with tempfile.TemporaryDirectory(prefix="memory-durability-") as directory:
        sidecar = Sidecar(Path(directory))
        try:
            CASES[args.case](sidecar); status = "PASS"
        except Exception:
            error = traceback.format_exc()
        finally:
            sidecar.stop(); sidecar.log.close()
            logs = (Path(directory) / "service.log").read_text()[-8000:]
    print(json.dumps({"id": args.case, "status": status, "steps": STEPS, "error": error, "service_log": logs}))
    return 0 if status == "PASS" else 1


if __name__ == "__main__": raise SystemExit(main())
