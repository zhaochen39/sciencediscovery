# Copyright (C) 2026 Huawei Technologies Co., Ltd
# SPDX-License-Identifier: Apache-2.0
"""Real Evolve process, real PUCT, owned HTTP model and sandbox executions.

Run with services/evolve/.venv/bin/python and --case R2-BPY-008.
No engine injection, ASGI client, or production helper imports are used.
"""
import argparse
import copy
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import threading
import time
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import httpx

REPO = Path(__file__).resolve().parents[2]
CARD = {"aggregate": "weighted_sum", "constraints": [], "criteria": [{
    "direction": "maximize", "id": "score", "name": "score", "measure": {
        "kind": "custom_script", "scriptCas": "sha256:owned-evaluator",
        "split": {"gateShards": 4, "rolloutShards": 4, "testShards": 2, "seed": 0, "shardRows": 0},
    }, "normalize": {"kind": "identity"}, "weight": 1.0,
}], "hash": "sha256:owned-card", "schemaVersion": 1, "solvedThreshold": 0.999}
EVALUATOR = '''import json, os, candidate
with open(os.environ['SCIENCE_AGENT_RESULT'], 'w') as output:
    json.dump({'valid': True, 'metrics': {'score': candidate.solve(0)}, 'error': ''}, output)
'''


def wait(check, seconds=30):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        value = check()
        if value:
            return value
        time.sleep(0.05)
    raise AssertionError("Timed out waiting for real process outcome")


class Journey:
    def __init__(self, root):
        self.root, self.log, self.calls = root, [], []
        self.release, self.requested = threading.Event(), threading.Event()
        self.answer = lambda body: "```python\ndef solve(x):\n    return 0.7\n```"
        owner = self

        class Provider(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass

            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers['content-length'])))
                owner.calls.append(body)
                owner.requested.set()
                owner.release.wait(50)
                payload = json.dumps({"choices": [{"message": {"content": owner.answer(body)}, "finish_reason": "stop"}], "usage": {"total_tokens": 20, "completion_tokens": 10}}).encode()
                try:
                    self.send_response(200)
                    self.send_header('content-type', 'application/json')
                    self.send_header('content-length', str(len(payload)))
                    self.end_headers()
                    self.wfile.write(payload)
                except (BrokenPipeError, ConnectionResetError):
                    pass

        self.provider = ThreadingHTTPServer(('127.0.0.1', 0), Provider)
        self.provider.daemon_threads = True
        threading.Thread(target=self.provider.serve_forever, daemon=True).start()
        env = {**os.environ, 'PYTHONPATH': str(REPO / 'services/evolve/src'),
               'SCIENCE_AGENT_DATA_DIR': str(root / 'data'), 'SCIENCE_AGENT_EVOLVE_INTERNAL_TOKEN': 'owned-local-only',
               'NO_PROXY': '127.0.0.1,localhost'}
        self.process = subprocess.Popen([sys.executable, '-m', 'uvicorn', 'sciencediscovery_evolve.server:app', '--host', '127.0.0.1', '--port', '0'],
                                        env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        self.origin = None

        def logs():
            for line in self.process.stdout:
                self.log.append(line)
                match = re.search(r'Uvicorn running on (http://127.0.0.1:\d+)', line)
                if match:
                    self.origin = match.group(1)

        threading.Thread(target=logs, daemon=True).start()
        wait(lambda: self.origin or (self.process.poll() is not None and self.fail_logs()), 90)
        self.client = httpx.Client(base_url=self.origin, headers={'authorization': 'Bearer owned-local-only'}, timeout=70, trust_env=False)
        assert self.client.get('/health').json()['status'] == 'healthy'

    def fail_logs(self):
        raise AssertionError(''.join(self.log))

    def fail_state(self, state):
        raise AssertionError(repr(state) + ''.join(self.log))

    def spec(self, identifier):
        return {'search_id': identifier, 'scorecard_hash': CARD['hash'], 'engine': 'puct', 'algorithm': 'puct', 'expansions': 2,
                'scorecard': copy.deepcopy(CARD), 'script': EVALUATOR, 'baseline_code': 'def solve(x):\n    return 0.4\n',
                'candidate_timeout_seconds': 15, 'resume_from_sequence': 0,
                'sandbox': {'backend': 'bwrap', 'bwrap_path': 'bwrap'},
                'llm': {'url': f'http://127.0.0.1:{self.provider.server_port}/v1/chat/completions', 'token': 'owned-model-only'}}

    def stream(self, spec):
        state = {'lines': [], 'events': [], 'error': None}

        def run():
            try:
                with self.client.stream('POST', '/runs', json=spec) as response:
                    assert response.status_code == 200, response.read()
                    for line in response.iter_lines():
                        state['lines'].append(line)
                        if line.strip():
                            state['events'].append(json.loads(line))
            except BaseException as error:
                state['error'] = error

        thread = threading.Thread(target=run, daemon=True)
        thread.start()
        state['thread'] = thread
        return state

    def finish(self, state):
        state['thread'].join(90)
        assert not state['thread'].is_alive(), ''.join(self.log[-20:])
        if state['error']:
            raise state['error']
        assert state['events'][-1]['event']['type'] == 'search_finished', state
        return state['events'][-1]['event']

    def stop(self, identifier, cause):
        response = self.client.post('/runs/' + identifier + '/stop', json={'cause': cause})
        assert response.status_code == 200
        return response.json()

    def close(self):
        self.release.set()
        self.process.terminate()
        try:
            self.process.wait(8)
        except subprocess.TimeoutExpired:
            self.process.kill()
            self.process.wait(5)
        self.provider.shutdown()
        self.provider.server_close()
        self.client.close()


def duplicate(journey, steps):
    spec = journey.spec('duplicate-live')
    state = journey.stream(spec)
    wait(lambda: journey.requested.is_set() or (not state['thread'].is_alive() and journey.fail_state(state)), 90)
    response = journey.client.post('/runs', json=spec)
    assert response.status_code == 409, response.text
    assert response.json()['detail']['code'] == 'already_running'
    assert journey.client.get('/health').json()['running'] == '1'
    steps.append({'step': 1, 'expected': 'Concurrent real run refused', 'actual': response.json()})
    journey.release.set()
    terminal = journey.finish(state)
    assert terminal['status'] == 'succeeded', terminal
    wait(lambda: journey.client.get('/health').json()['running'] == '0')
    again = journey.stream(spec)
    assert journey.finish(again)['status'] == 'succeeded'
    steps.append({'step': 2, 'expected': 'Completed stream releases identity', 'actual': {'running': journey.client.get('/health').json()['running'], 'resubmitted': True}})


def causes(journey, steps):
    for index, (first, second, score) in enumerate([('budget', 'user', True), ('user', 'budget', False), ('unknown-future-cause', 'budget', False)]):
        journey.requested.clear()
        journey.release.clear()
        spec = journey.spec('stop-cause-' + str(index))
        state = journey.stream(spec)
        wait(lambda: journey.requested.is_set() or (not state['thread'].is_alive() and journey.fail_state(state)), 90)
        assert journey.stop(spec['search_id'], first)['stopped']
        journey.stop(spec['search_id'], second)
        terminal = journey.finish(state)
        assert terminal['status'] == 'stopped', terminal
        assert ('bestTestScore' in terminal) == score, terminal
        text = json.dumps(state['events'])
        expected_reason = 'the search budget' if first == 'budget' else 'a user stop'
        assert expected_reason in text, text
        forbidden = 'a user stop' if first == 'budget' else 'the search budget'
        assert forbidden not in text, text
        steps.append({'step': index + 1, 'expected': 'First cause owns terminal and held-out branch', 'actual': {'first': first, 'second': second, 'terminal': terminal}})
        journey.release.set()


def research_command(journey, operation, identifier='', **kwargs):
    response = journey.client.post('/idea-tree/research/command', json={
        'projectId':'owned-project', 'sessionId':'owned-session', 'researchId':identifier,
        'operation':operation, **kwargs})
    assert response.status_code == 200, response.text
    return response.json()


def research_endpoint(journey):
    return {'url':f'http://127.0.0.1:{journey.provider.server_port}/v1/chat/completions', 'token':'owned-model-only'}


def research_restart(journey, steps):
    # The parent owns cleanup; replace its process/client with the real restart.
    for operation in ['pause','end']:
        identifier = 'research-' + operation
        journey.requested.clear()
        research_command(journey, 'create', identifier, objective='Owned restart persistence experiment', llm=research_endpoint(journey), settings={'maxRounds':2})
        assert journey.requested.wait(30)
        pending = research_command(journey, operation, identifier)
        assert pending['research']['status'] == 'pausing', pending
        state_path = journey.root / 'data/idea-research/owned-project/owned-session' / (identifier+'.json')
        saved = json.loads(state_path.read_text())
        assert saved['pendingStop'] == operation and saved['status'] == 'pausing'
        assert any(activity['status']=='running' for activity in saved['activities'])
        journey.process.kill()
        journey.process.wait(5)
        journey.close()
        replacement = Journey(journey.root)
        journey.__dict__.update(replacement.__dict__)
        restored = research_command(journey, 'get', identifier)
        expected = 'paused' if operation == 'pause' else 'ended'
        assert restored['research']['status'] == expected, restored
        saved = json.loads(state_path.read_text())
        assert 'pendingStop' not in saved
        assert all(activity['status'] != 'running' for activity in saved['activities'])
        listed = research_command(journey, 'list')['items']
        assert any(item['research']['id']==identifier and item['research']['status']==expected for item in listed)
        with journey.client.stream('POST','/idea-tree/research/events',json={'projectId':'owned-project','sessionId':'owned-session','researchId':identifier,'operation':'events'}) as response:
            frames = [json.loads(line[6:]) for line in response.iter_lines() if line.startswith('data: ')]
        assert len(frames)==1 and frames[0]['graph']['full']
        assert frames[0]['research']['status']==expected
        assert not journey.calls
        if operation == 'end':
            response = journey.client.post('/idea-tree/research/command',json={'projectId':'owned-project','sessionId':'owned-session','researchId':identifier,'operation':'continue','llm':research_endpoint(journey)})
            assert response.status_code==409 and not journey.calls, response.text
        else:
            research_command(journey, 'continue', identifier, llm=research_endpoint(journey))
            assert journey.requested.wait(30)
            assert json.loads(state_path.read_text())['round']==saved['round']
            # End the resumed real engine before testing the other restart branch.
            journey.process.kill(); journey.process.wait(5); journey.close()
            replacement=Journey(journey.root); journey.__dict__.update(replacement.__dict__)
        steps.append({'step':len(steps)+1,'expected':'Persisted '+operation+' survives an actual killed process and boot reconciliation','actual':{'status':expected,'pendingStopRemoved':True,'continuedOnlyWhenExplicit':operation=='pause'}})


def research_answer(body):
    payload=json.loads(body['messages'][-1]['content'])
    if 'selectedParentIds' in payload:
        value={'candidates':[{'parentId':payload['selectedParentIds'][0],'direction':'Owned distinct mechanism','hypothesis':'Owned scientific hypothesis'}], 'reason':'One bounded direction'}
    else:
        value={'text':'Owned independent assessment','score':6,'strengths':[],'failureModes':[],'uncertainties':[],'evidenceGaps':[],'recommendedNextMoves':[],'constraintFlags':[],'confidence':0.5}
    time.sleep(0.15)
    return json.dumps(value)


def research_subscribers(journey, steps):
    journey.answer=research_answer
    identifier='research-subscribers'
    research_command(journey,'create',identifier,objective='Compare one bounded scientific direction',llm=research_endpoint(journey),settings={'maxRounds':1,'candidatesPerRound':1,'maxSearchRounds':1})
    assert journey.requested.wait(30)
    bodies={'projectId':'owned-project','sessionId':'owned-session','researchId':identifier,'operation':'events'}
    def subscriber(slow=False, first_only=False):
        state={'frames':[],'error':None}
        def read():
            try:
                with journey.client.stream('POST','/idea-tree/research/events',json=bodies) as response:
                    assert response.status_code==200
                    for line in response.iter_lines():
                        if line.startswith('data: '):
                            state['frames'].append(json.loads(line[6:]))
                            if first_only:return
                            if slow:time.sleep(0.25)
            except BaseException as error:state['error']=error
        state['thread']=threading.Thread(target=read,daemon=True);state['thread'].start();return state
    first=subscriber(slow=True); disconnected=subscriber(first_only=True)
    wait(lambda:first['frames'] and disconnected['frames'])
    disconnected['thread'].join(3)
    assert not disconnected['thread'].is_alive()
    journey.release.set()
    wait(lambda:len(first['frames'])>=3)
    reconnect=subscriber()
    for state in [first,reconnect]:
        state['thread'].join(45)
        assert not state['thread'].is_alive(),state
        assert state['error'] is None,state
        assert state['frames'][0]['graph']['full'] is True
        assert state['frames'][-1]['research']['status']=='completed',state['frames'][-1]
    calls=len(journey.calls)
    full=research_command(journey,'get',identifier)['graph']
    for state in [first,reconnect]:
        nodes={};edges={};revision=None
        for frame in state['frames']:
            graph=frame['graph']
            if graph['full']:
                nodes={};edges={}
            else:assert graph['since']==revision,graph
            revision=graph['revision']
            for item in graph['nodes']:nodes[item['id']]=item
            for item in graph['edges']:edges[(item['source'],item['target'],item['type'])]=item
            for removed in graph['removed']:nodes.pop(removed,None)
        assert set(nodes)=={item['id'] for item in full['nodes']}
        assert edges=={(item['source'],item['target'],item['type']):item for item in full['edges']}
        # Command GET carries heavy text; live graph intentionally omits it.
        for item in full['nodes']:
            assert nodes[item['id']]['status']==item['status']
    assert len(journey.calls)==calls
    assert any(not frame['graph']['full'] and len(frame['graph']['nodes'])<len(full['nodes']) for frame in first['frames'][1:])
    steps.append({'step':1,'expected':'Two actual SSE subscribers and reconnect converge through independent cursors','actual':{'slowFrames':len(first['frames']),'reconnectFrames':len(reconnect['frames']),'revision':full['revision'],'nodes':len(full['nodes']),'modelCalls':calls}})


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--case', required=True)
    identifier = parser.parse_args().case
    steps, result = [], {'id': identifier, 'status': 'FAIL'}
    with tempfile.TemporaryDirectory(prefix='evolve-process-st-') as root:
        journey = None
        try:
            journey = Journey(Path(root))
            {'R2-BPY-008': duplicate, 'R2-BPY-010': causes, 'R2-DPY-001': research_restart, 'R2-DPY-002': research_subscribers}[identifier](journey, steps)
            result['status'] = 'PASS'
        except BaseException:
            result['error'] = traceback.format_exc()
            if journey:
                result['serviceLog'] = ''.join(journey.log[-30:])
        finally:
            if journey:
                journey.close()
    result['steps'] = steps
    print(json.dumps(result))
    return 0 if result['status'] == 'PASS' else 1


if __name__ == '__main__':
    sys.exit(main())
