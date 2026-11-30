import json
import tempfile
import unittest
from pathlib import Path

from sciencediscovery_evolve.vendor.idea_tree.research import IdeaTreeEngine, ResearchStore, node, now
from sciencediscovery_evolve.vendor.idea_tree.research_scheduler import schedule_candidates
from sciencediscovery_evolve.vendor.idea_tree.research_service import Settings
from sciencediscovery_evolve.vendor.idea_tree.templates import snapshot


class LaterCoScientistTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.store = ResearchStore(Path(self.temp.name))
        self.state = dict(
            id='later-research', projectId='p', sessionId='s', objective='Compare reusable catalyst routes',
            materials='bounded fixture', modelId='jiuwen',
            settings=Settings(templateId='water-treatment-materials/v1', candidatesPerRound=1,
                               maxDepth=4, coScientist={'scheduler': True, 'execution': True, 'memory': True}).model_dump(),
            template=snapshot('water-treatment-materials/v1'), status='paused', phase='ideate', round=1,
            batch=[], batchCompleted=0, tokens=0, usageKnown=True, reason=None, currentNodeId=None,
            createdAt=now(), updatedAt=now(), nodes=[node('ROOT', None, 'Goal', 'direction', 0)],
            researchFeedback=[], executionRecords=[], schedulerLog=[], memoryRecords=[])

    async def test_scheduler_prioritizes_uncertain_frontier_candidate(self):
        certain = node('certain', 'ROOT', 'Certain route', 'candidate', 1)
        certain.update(score=8.5, status='done', insightRecords=[{'confidence': 0.95}])
        uncertain = node('uncertain', 'ROOT', 'Uncertain route', 'candidate', 1)
        uncertain.update(score=8.2, status='done', insightRecords=[{'confidence': 0.2, 'uncertainties': ['u'], 'evidenceGaps': ['g']}])
        tasks = schedule_candidates([certain, uncertain], {'certain', 'uncertain'})
        self.assertEqual(tasks[0].candidate_id, 'uncertain')
        self.assertGreater(tasks[0].priority, tasks[1].priority)

    async def test_execution_failure_is_persisted_as_a_negative_result(self):
        candidate = node('c1', 'ROOT', 'A route that fails the bounded screen', 'candidate', 1)
        candidate.update(score=7.5, status='done')
        self.state['nodes'].append(candidate)

        async def model(role, payload):
            self.assertEqual(role, 'execute')
            self.assertEqual(payload['mode'], 'simulated-jiuwenswarm')
            return json.dumps({
                'text': 'The simulated screen found insufficient stability',
                'status': 'failed',
                'observations': ['stability below threshold'],
                'failureReason': 'FAIL_stability',
                'resultHandle': 'sim-exec-c1',
            }), 12

        engine = IdeaTreeEngine(self.state, self.store, {}, model)
        result = await engine.execute_candidate(candidate)
        self.assertEqual(result['status'], 'failed')
        self.assertEqual(candidate['score'], 7.5)
        self.assertEqual(self.state['executionRecords'][0]['failureReason'], 'FAIL_stability')
        engine.persist_memory()
        memory = self.store.read_memory('p')
        self.assertTrue(any(item['kind'] == 'negative_result' for item in memory))

    async def test_execution_respects_existing_token_cap(self):
        candidate = node('c-cap', 'ROOT', 'Budget-protected route', 'candidate', 1)
        candidate.update(score=7.0, status='done')
        self.state['nodes'].append(candidate)
        self.state['settings']['maxTokens'] = 100
        called = False

        async def model(role, payload):
            nonlocal called
            called = True
            return json.dumps(dict(text='should not be called', status='failed', observations=[])), 10

        result = await IdeaTreeEngine(self.state, self.store, {}, model).execute_candidate(candidate)
        self.assertEqual(result['status'], 'budget_skipped')
        self.assertFalse(called)
        self.assertEqual(self.state['executionRecords'], [])

    async def test_feedback_and_memory_are_visible_to_next_round_context(self):
        self.state['researchFeedback'] = [{
            'id': 'feedback-1', 'type': 'revise_candidate', 'nodeId': 'c1',
            'text': 'Keep the mechanism and remove the expensive precursor',
            'hardConstraints': ['no noble metals'], 'createdBy': 'scientist', 'createdAt': now(),
        }]
        self.state['memoryRecords'] = [{
            'kind': 'negative_result', 'hypothesis': 'The failed precursor route',
            'failureReason': 'unavailable precursor', 'sourceResearchId': 'old',
        }]
        context = IdeaTreeEngine(self.state, self.store, {}).context()
        self.assertIn('scientistFeedback', context)
        self.assertIn('no noble metals', context['hardConstraints'])
        self.assertEqual(context['persistentResearchMemory'][0]['kind'], 'negative_result')

    async def test_full_later_features_complete_one_round_without_npu(self):
        self.state['settings'].update(maxRounds=1, maxSearchRounds=1, candidatesPerRound=1, candidateConcurrency=1)
        self.state['round'] = 0

        async def model(role, payload):
            if role == 'ideate':
                value = dict(candidates=[dict(parentId='ROOT', direction='low-cost route',
                                              hypothesis='A bounded route for the supplied fixture',
                                              explorationType='explore', rationale='Different mechanism')],
                             reason='one candidate')
            elif role == 'design':
                value = dict(text='fixed validation design')
            elif role in ('activity', 'stability', 'sustainability'):
                value = dict(text='assessment', score=7)
            elif role == 'aggregate':
                value = dict(text='aggregate', strengths=['clear'], failureModes=['unknown'], uncertainties=['u'],
                             evidenceGaps=[], recommendedNextMoves=['execute'], constraintFlags=[], confidence=.4)
            elif role == 'execute':
                value = dict(text='simulated failure', status='failed', observations=['fixture rejected'],
                             failureReason='FAIL_fixture', resultHandle='sim-full')
            else:
                value = dict(text=f'{role} summary')
            return json.dumps(value), 10

        await IdeaTreeEngine(self.state, self.store, {}, model).run()
        self.assertEqual(self.state['status'], 'completed', self.state['reason'])
        self.assertTrue(self.state['schedulerLog'])
        self.assertTrue(any(entry['phase'] == 'candidate_assessment' for entry in self.state['schedulerLog']))
        self.assertEqual(self.state['executionRecords'][0]['status'], 'failed')
        self.assertTrue(any(item['kind'] == 'negative_result' for item in self.store.read_memory('p')))

    async def test_memory_is_bounded_and_survives_store_round_trip(self):
        for index in range(205):
            self.store.append_memory('p', {'kind': 'candidate', 'candidateId': str(index)})
        memory = self.store.read_memory('p')
        self.assertEqual(len(memory), 200)
        self.assertEqual(memory[0]['candidateId'], '5')
        self.assertEqual(memory[-1]['candidateId'], '204')


if __name__ == '__main__':
    unittest.main()
