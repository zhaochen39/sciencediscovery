#!/usr/bin/env python3
# Copyright (C) 2026 Huawei Technologies Co., Ltd
# SPDX-License-Identifier: Apache-2.0
"""Extract blind inputs and summarize public metrics from one Playwright ablation report."""

import argparse
from base64 import b64decode
from collections import Counter
from datetime import datetime
import json
from pathlib import Path
import re
from statistics import mean
from uuid import UUID


FLAGS = ('audit', 'evidence', 'pairwise', 'proximity')
ARMS = ['baseline', *FLAGS, '+'.join(FLAGS), *('+'.join(f for f in FLAGS if f != off) for off in FLAGS)]
TITLE = re.compile(r'^Co-scientist live (packaging|water-treatment) (\S+)$')


def results(suites):
    for suite in suites:
        yield from results(suite.get('suites', []))
        for spec in suite.get('specs', []):
            match = TITLE.fullmatch(spec['title'])
            if match and match[2] in ARMS:
                for test in spec['tests']:
                    for row in test['results']:
                        yield *match.groups(), row


def attachment(result, name):
    value = next((item for item in result.get('attachments', []) if item['name'] == name), None)
    if value is None:
        return None
    if 'body' in value:
        return json.loads(b64decode(value['body']))
    return json.loads(Path(value['path']).read_text(encoding='utf-8'))


def error_category(result, outcome, attachment_error):
    if result['status'] == 'interrupted':
        return 'run_cancelled'
    reason = (attachment_error or {}).get('reason', '') + ' ' + ((outcome or {}).get('research', {}).get('reason') or '')
    if match := re.search(r'(?i)\bHTTP[ :]+([45]\d{2})\b', reason):
        return 'http_' + match[1]
    if re.search(r'(?i)time(?:out|d out)', reason):
        return 'timeout'
    return 'other'


def score_of(candidate):
    return sum(candidate['scores'].values()) * 100 / 12


def mechanism_count(candidates):
    return len({c['mechanism'].casefold().strip() for c in candidates})


def rubric_top(outcome):
    active = [n for n in outcome['graph']['nodes'] if n['kind'] == 'candidate' and n['score'] is not None
              and n.get('searchStatus') != 'pruned']
    direction = outcome['research']['settings']['scoreDirection']
    return sorted(active, key=lambda n: n['score'], reverse=direction == 'maximize')[:3]


def pool_blind_candidates(review, outcome):
    selected_ids = outcome['topCandidateIds']
    if len(review['candidates']) != len(selected_ids):
        raise ValueError('Slate length differs from the recorded recommendations')
    ranks = {node_id: rank for rank, node_id in enumerate(selected_ids, 1)}
    pooled = list(review['candidates'])
    rubric_ranks = []
    for node in rubric_top(outcome):
        if node['id'] not in ranks:
            evidence = node.get('evidenceReview') or {}
            pooled.append({'hypothesis': node['hypothesis'], 'assessment': node.get('insight'),
                           'plan': (node.get('stages') or {}).get('design', {}).get('text'),
                           'evidence': evidence.get('result', {}).get('sourceIds', [])})
            ranks[node['id']] = len(pooled)
        rubric_ranks.append(ranks[node['id']])
    return {**review, 'candidates': pooled}, rubric_ranks


def quality(judge, selected_count, rubric_ranks):
    if not judge or judge['status'] != 'scored':
        return {}
    by_rank = {c['rank']: c for c in judge['candidates']}
    candidates = [by_rank[rank] for rank in range(1, selected_count + 1)]
    scores = [score_of(c) for c in candidates]
    rubric = [by_rank[rank] for rank in rubric_ranks]
    measured = {
        'top1Score': round(scores[0], 2),
        'top3MeanScore': round(mean(scores), 2),
        'top3Dimensions': {d: round(mean(c['scores'][d] for c in candidates), 2) for d in candidates[0]['scores']},
        'distinctMechanisms': mechanism_count(candidates),
        'evidenceAdoptions': sum(len(set(c['adoptedSourceIds'])) for c in candidates),
        'judgeTokens': sum((a.get('usage') or {}).get('total_tokens', 0) for a in judge['attempts']) or None,
    }
    if rubric:
        measured.update(top1DeltaVsOwnRubric=round(scores[0] - score_of(rubric[0]), 2),
                        top3DeltaVsOwnRubric=round(mean(scores) - mean(map(score_of, rubric)), 2),
                        coverageDeltaVsOwnRubric=mechanism_count(candidates) - mechanism_count(rubric))
    return measured


def metrics(outcome):
    research = outcome['research']
    graph = outcome['graph']
    activities = research.get('activities', [])
    candidates = [n for n in graph['nodes'] if n['kind'] == 'candidate' and n['score'] is not None]
    reviews = [n['evidenceReview'] for n in graph['nodes'] if n.get('evidenceReview')]
    comparisons = research.get('pairwiseComparisons', [])
    rubric = rubric_top(outcome)
    elapsed = datetime.fromisoformat(research['updatedAt']) - datetime.fromisoformat(research['createdAt'])
    return {
        'researchStatus': research['status'], 'rounds': research['round'], 'wallSeconds': round(outcome['wallMs'] / 1000, 3),
        'evolveSeconds': round(elapsed.total_seconds(), 3),
        'rankingChanged': outcome['topCandidateIds'] != [node['id'] for node in rubric],
        'top1Changed': outcome['topCandidateIds'][:1] != [node['id'] for node in rubric[:1]],
        'evolveTokens': research['tokens'] if research.get('usageKnown') else None,
        'evolveStageCalls': len(activities), 'stageFailures': sum(a['status'] == 'failed' for a in activities),
        'auditedCompleted': sum(bool(a.get('inputHash') and a.get('resultHash')) for a in activities),
        'completedStages': sum(a['status'] == 'completed' for a in activities),
        'scoredCandidates': len(candidates), 'recommendedCandidates': len(outcome['topCandidateIds']),
        'evidenceReviews': dict(Counter(r['status'] for r in reviews)),
        'evidenceCitations': sum(len(r.get('result', {}).get('sourceIds', [])) for r in reviews),
        'evidenceOutcomes': dict(Counter(r['result']['outcome'] for r in reviews if r.get('result'))),
        'pairwiseComparisons': len(comparisons), 'pairwiseAgreement': sum(bool(c.get('winner')) for c in comparisons),
        'pairwiseBallots': sum(len(c['ballots']) for c in comparisons),
        'nearDuplicates': sum(bool(n.get('similarTo')) for n in candidates),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--report', required=True, type=Path)
    parser.add_argument('--review-dir', required=True, type=Path)
    parser.add_argument('--judge-dir', type=Path)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    args.review_dir.mkdir(parents=True, exist_ok=True)
    data = json.loads(args.report.read_text(encoding='utf-8'))
    rows = []
    for task, arm, result in results(data['suites']):
        row = {'task': task, 'arm': arm, 'testStatus': result['status']}
        outcome = attachment(result, 'research-outcome')
        if result['status'] not in ('passed', 'skipped'):
            row['failure'] = error_category(result, outcome, attachment(result, 'ablation-error'))
        if outcome:
            row.update(metrics(outcome), repetition=outcome['repetition'])
        review = attachment(result, 'review-input')
        if result['status'] == 'passed' and outcome and review and review['candidates']:
            name = str(UUID(review['reviewKey'])) + '.json'
            blind, rubric_ranks = pool_blind_candidates(review, outcome)
            (args.review_dir / name).write_text(json.dumps(blind, ensure_ascii=False), encoding='utf-8')
            if args.judge_dir:
                path = args.judge_dir / name
                judge = json.loads(path.read_text(encoding='utf-8')) if path.exists() else None
                row['judgeStatus'] = judge['status'] if judge else 'missing'
                row.update(quality(judge, len(review['candidates']), rubric_ranks))
        rows.append(row)
    args.output.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
