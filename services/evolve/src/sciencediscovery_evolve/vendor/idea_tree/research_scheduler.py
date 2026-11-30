"""Deterministic task prioritisation for Idea Tree research.

The scheduler changes work order and admission decisions. It does not change the
content contract of any research stage, which keeps ablations interpretable.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any


TASK_COST = {
    "ideate": 2.0,
    "design": 2.0,
    "assess": 2.0,
    "pairwise_compare": 1.5,
    "evidence_retrieve": 1.0,
    "execution_validate": 3.0,
    "propagation": 1.0,
}


@dataclass(frozen=True)
class ResearchTask:
    kind: str
    task_id: str
    candidate_id: str | None
    priority: float
    reason: str

    def record(self) -> dict[str, Any]:
        return {
            "kind": self.kind,
            "taskId": self.task_id,
            "candidateId": self.candidate_id,
            "priority": round(self.priority, 6),
            "reason": self.reason,
        }


def _uncertainty(candidate: dict[str, Any]) -> float:
    records = candidate.get("insightRecords") or []
    latest = records[-1] if records else {}
    count = len(latest.get("uncertainties", [])) + len(latest.get("evidenceGaps", []))
    confidence = latest.get("confidence", 0.0)
    try:
        confidence = max(0.0, min(1.0, float(confidence)))
    except (TypeError, ValueError):
        confidence = 0.0
    return min(1.0, 0.15 * count + (1.0 - confidence))


def _decision_relevance(candidate: dict[str, Any], frontier_ids: set[str]) -> float:
    if candidate.get("id") in frontier_ids:
        return 1.0
    return 0.55 if candidate.get("score") is not None else 0.7


def candidate_priority(candidate: dict[str, Any], frontier_ids: set[str]) -> tuple[float, str]:
    uncertainty = _uncertainty(candidate)
    diversity = 1.0 if not candidate.get("similarTo") else 0.35
    relevance = _decision_relevance(candidate, frontier_ids)
    score = candidate.get("score")
    score_signal = 1.0 if score is None else max(0.2, min(1.0, float(score) / 10.0))
    value = uncertainty * relevance * (0.65 * diversity + 0.35 * score_signal)
    reason = f"uncertainty={uncertainty:.3f};relevance={relevance:.3f};diversity={diversity:.3f}"
    return value / TASK_COST["assess"], reason


def schedule_candidates(candidates: list[dict[str, Any]], frontier_ids: set[str]) -> list[ResearchTask]:
    tasks = []
    for candidate in candidates:
        priority, reason = candidate_priority(candidate, frontier_ids)
        tasks.append(ResearchTask("assess", f"assess:{candidate['id']}", candidate["id"], priority, reason))
    return sorted(tasks, key=lambda task: (-task.priority, task.task_id))


def schedule_optional(state: dict[str, Any]) -> list[ResearchTask]:
    tasks: list[ResearchTask] = []
    candidates = [
        node for node in state.get("nodes", [])
        if node.get("kind") == "candidate" and node.get("score") is not None
        and node.get("searchStatus", "active") == "active"
    ]
    ranked = sorted(candidates, key=lambda node: (-float(node.get('score', 0)), node['id']))
    frontier = {node["id"] for node in ranked[:3]}
    for candidate in candidates:
        if candidate.get("evidenceReview") is None and candidate.get("insightRecords"):
            gaps = candidate["insightRecords"][-1].get("evidenceGaps", [])
            if gaps:
                tasks.append(ResearchTask("evidence_retrieve", f"evidence:{candidate['id']}", candidate["id"],
                                         min(1.0, 0.45 + 0.1 * len(gaps)), "unresolved evidence gap"))
        if candidate.get("executionResult") is None and candidate["id"] in frontier:
            tasks.append(ResearchTask("execution_validate", f"execute:{candidate['id']}", candidate["id"],
                                     0.55 + 0.15 * _uncertainty(candidate), "frontier candidate without execution result"))
    return sorted(tasks, key=lambda task: (-task.priority, task.task_id))
