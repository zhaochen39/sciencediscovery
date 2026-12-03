# Copyright (C) 2026 Huawei Technologies Co., Ltd
# SPDX-License-Identifier: Apache-2.0
"""Owned actual pinned Swarm + production adapter processes; loopback models.

SCIENCE_ST_SWARM_PYTHON selects an installed workswarm0.2.6 runtime. Every run
gets a fresh SDK home and real gateway, management, model, MCP and HTTP wires.
"""
import argparse
import asyncio
import hashlib
import json
import os
from pathlib import Path
import re
import socket
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import httpx
import websockets

REPO = Path(__file__).resolve().parents[2]


def wait(check, seconds=90):
    deadline = time.monotonic()+seconds
    while time.monotonic()<deadline:
        value=check()
        if value:return value
        time.sleep(.05)
    raise AssertionError('Actual Swarm outcome timed out')


def port():
    with socket.socket() as reservation:
        reservation.bind(('127.0.0.1',0))
        return reservation.getsockname()[1]


class Swarm:
    def __init__(self, root, warmup_fault=False):
        self.root,self.logs,self.children,self.model_calls,self.bridge_calls=root,[],[],[],[]
        self.swarm_python=os.environ.get('SCIENCE_ST_SWARM_PYTHON')
        if not self.swarm_python or not Path(self.swarm_python).is_file():
            raise RuntimeError('BLOCKED: SCIENCE_ST_SWARM_PYTHON must identify the actual pinned workswarm0.2.6 runtime')
        self.home=root/'sdk-home';self.home.mkdir()
        self.env={**os.environ,'HOME':str(self.home),'JIUWENSWARM_HOME':str(self.home),
                  'JIUWENSWARM_DATA_DIR':str(self.home/'.jiuwenswarm'),'NO_PROXY':'127.0.0.1,localhost',
                  'PYTHONPATH':str(REPO/'services/adapter/src/sciencediscovery_adapter'),
                  'SCIENCE_AGENT_JIUWENSWARM_BOOTSTRAP':'1'}
        self.wire=[];self.proxy_peers=set();self.inject_on_control=False;self.bridge_waiters={};self.model_final_entered=threading.Event();self.model_final_release=threading.Event();self.deny_gateway_until=0
        self.warmup_restore=None
        if warmup_fault:
            package=Path(subprocess.check_output([self.swarm_python,'-c','import jiuwenswarm,pathlib;print(pathlib.Path(jiuwenswarm.__file__).parent)'],text=True).strip())
            shadow=root/'fault-sdk';shutil.copytree(package,shadow/'jiuwenswarm',ignore=shutil.ignore_patterns('__pycache__'))
            module=shadow/'jiuwenswarm/llm_provider_compat_patch.py';self.warmup_restore=(module,module.read_bytes());text=module.read_text();signature='def apply_provider_compat_patches() -> None:\n';assert signature in text;text=text.replace(signature,signature+"    if not globals().get('_owned_fault_raised'):\n        globals()['_owned_fault_raised']=True\n        raise RuntimeError('Owned warmup fault for recovery control')\n",1);module.write_text(text)
            self.env['PYTHONPATH']=str(shadow)+os.pathsep+self.env['PYTHONPATH']
        self.sdk('jiuwenswarm.init_workspace',['--name','owned-st'])
        config=self.home/'.jiuwenswarm-instances/owned-st/config/config.yaml'
        text=config.read_text()
        text=re.sub(r'^progressive_tool_enabled:.*$', 'progressive_tool_enabled: false',text,flags=re.M)
        if 'progressive_tool_enabled:' not in text:text='progressive_tool_enabled: false\n'+text
        config.write_text(text)
        self.launch([self.swarm_python,'-c',"import sys;sys.argv=['jiuwenswarm-start','--name','owned-st','app'];from jiuwenswarm.start_services import main;main()"],self.env,'swarm')
        def endpoints():
            output=self.sdk('jiuwenswarm.start_services',['--status','owned-st'],check=False)
            gateway=re.search(r'^\s*gateway:\s*(\d+)',output,re.M);web=re.search(r'^\s*web:\s*(\d+)',output,re.M)
            return (int(gateway[1]),int(web[1])) if re.search(r'^Status:\s*running',output,re.M) and gateway and web else None
        try:self.gateway_port,self.web_port=wait(endpoints,120)
        except AssertionError:raise AssertionError(''.join(self.logs[-60:]))
        def accepting():
            try:
                for endpoint in [self.gateway_port,self.web_port]:
                    with socket.create_connection(('127.0.0.1',endpoint),timeout=.3):pass
                return True
            except OSError:return False
        wait(accepting,90)
        async def first_ack():
            async with websockets.connect(f'ws://127.0.0.1:{self.gateway_port}/tui',proxy=None) as connection:
                frame=json.loads(await asyncio.wait_for(connection.recv(),15))
                assert frame['event']=='connection.ack',frame
        asyncio.run(first_ack())
        self.ack_at=time.monotonic()
        self.start_gateway_proxy()
        owner=self

        class Provider(BaseHTTPRequestHandler):
            def log_message(self,*_args):pass
            def do_POST(self):
                try:
                    body=json.loads(self.rfile.read(int(self.headers['content-length'])))
                    if self.path.startswith('/bridge/'):
                        label=self.path.split('/')[2]
                        owner.bridge_calls.append({'label':label,'body':body,'auth':self.headers.get('authorization')})
                        if label in owner.bridge_waiters:owner.bridge_waiters[label].wait(8)
                        if label=='lost':
                            self.connection.shutdown(socket.SHUT_RDWR);self.connection.close();return
                        if label=='unavailable':
                            self.send_response(503);self.end_headers();self.wfile.write(b'Owned executed HTTP 503');return
                        result={'text':'owned-artifact-'+label,'isError':False}
                        payload=json.dumps(result).encode();self.send_response(200);self.send_header('content-type','application/json');self.send_header('content-length',str(len(payload)));self.end_headers();self.wfile.write(payload);return
                    label=self.path.split('/')[2]
                    assert self.headers['authorization']=='Bearer owned-key-'+label
                    assert body['model']=='same-scientific-model'
                    names=[tool['function']['name'] for tool in body.get('tools',[])]
                    assert all(not name.startswith('mcp_') for name in names),names
                    owner.model_calls.append({'label':label,'body':body})
                    results=[message for message in body['messages'] if message['role']=='tool']
                    tool=next((name for name in names if name in ('read_artifact','lookup_record')),None)
                    if label.startswith('skill-') and not results and label!='skill-disabled':
                        assert 'skill_tool' in names,names
                        delta={'role':'assistant','tool_calls':[{'index':0,'id':'owned-call-'+label,'type':'function','function':{'name':'skill_tool','arguments':json.dumps({'skill_name':owner.skill_target})}}]};finish='tool_calls'
                    elif label=='skill-disabled':
                        assert owner.skill_target not in json.dumps(body['messages']),body['messages']
                        delta={'role':'assistant','content':'Completed owned task '+label};finish='stop'
                    elif not results and tool:
                        delta={'role':'assistant','tool_calls':[{'index':0,'id':'owned-call-'+label,'type':'function','function':{'name':tool,'arguments':json.dumps({'name':'notes-'+label+'.md','version':2})}}]};finish='tool_calls'
                    else:
                        if label=='completed-gap' and results:owner.model_final_entered.set();owner.model_final_release.wait(10)
                        assert label.startswith('skill-') or label in ('lost','unavailable') or not results or ('owned-artifact-'+label) in json.dumps(results),results
                        if label.startswith('skill-'):
                            assert owner.skill_expected in json.dumps(results),results
                        delta={'role':'assistant','content':'Completed owned task '+label};finish='stop'
                    self.send_response(200);self.send_header('content-type','text/event-stream');self.end_headers()
                    for chunk in [{'choices':[{'index':0,'delta':delta,'finish_reason':None}]},{'choices':[{'index':0,'delta':{},'finish_reason':finish}],'usage':{'prompt_tokens':10,'completion_tokens':10,'total_tokens':20}}]:
                        self.wfile.write(('data: '+json.dumps(chunk)+'\n\n').encode())
                    self.wfile.write(b'data: [DONE]\n\n')
                except BaseException:
                    owner.logs.append(traceback.format_exc())
                    try:self.send_error(500,'Owned model fixture failed')
                    except OSError:pass
        self.provider=ThreadingHTTPServer(('127.0.0.1',0),Provider);self.provider.daemon_threads=True
        threading.Thread(target=self.provider.serve_forever,daemon=True).start()
        self.trace_file=root/'adapter-trace.jsonl'
        adapter_port=port();self.origin=f'http://127.0.0.1:{adapter_port}'
        adapter_env={**os.environ,'SCIENCE_AGENT_BOUNDARY_TRACE':'1','SCIENCE_AGENT_BOUNDARY_TRACE_FILE':str(self.trace_file),'PYTHONPATH':str(REPO/'services/adapter/src'), 'SCIENCE_AGENT_HOST':'127.0.0.1','SCIENCE_AGENT_PORT':str(adapter_port),
                     'SCIENCE_AGENT_ADAPTER_PUBLIC_URL':self.origin,'SCIENCE_AGENT_ADAPTER_TOKEN':'owned-adapter-token','SCIENCE_AGENT_EXECUTOR':'jiuwenswarm',
                     'SCIENCE_AGENT_JIUWENSWARM_OVERRIDES':'1','JIUWENSWARM_GATEWAY_URL':f'ws://127.0.0.1:{self.proxy_port}/tui',
                     'JIUWENSWARM_MGMT_URL':f'ws://127.0.0.1:{self.mgmt_proxy_port}/ws','JIUWENSWARM_SRC':str(Path(self.swarm_python).parents[2]),'NO_PROXY':'127.0.0.1,localhost'}
        self.launch([sys.executable,'-m','sciencediscovery_adapter.server'],adapter_env,'adapter')
        self.client=httpx.Client(base_url=self.origin,headers={'authorization':'Bearer owned-adapter-token'},timeout=180,trust_env=False)
        def ready():
            try:return self.client.get('/agent/info').status_code==200
            except httpx.ConnectError:return False
        wait(ready,45)

    def start_gateway_proxy(self):
        ready=threading.Event()
        self.proxy_loop=asyncio.new_event_loop()
        async def handler(client,upstream_port,channel):
            if channel=='gateway' and time.monotonic()<self.deny_gateway_until:
                await client.close();return
            if channel=='gateway':self.proxy_peers.add(client)
            try:
                async with websockets.connect(f'ws://127.0.0.1:{upstream_port}/'+('tui' if channel=='gateway' else 'ws'),proxy=None,max_size=None) as upstream:
                    async def forward(source,destination,direction):
                        async for raw in source:
                            frame=json.loads(raw);self.wire.append({'direction':direction,'channel':channel,'frame':frame})
                            await destination.send(raw)
                            if channel=='gateway' and direction=='adapter' and (frame.get('params') or {}).get('answers') and self.inject_on_control:
                                self.inject_on_control=False
                                # Deliver delayed completion frames for the control stream,
                                # while real SDK execution and its output lease stay active.
                                for event,payload in [('runtime.accepted',{'accepted':True}),('chat.final',{'content':'stale-owned-final'}),('chat.processing_status',{'is_complete':True,'is_processing':False})]:
                                    injected={'type':'event','event':event,'stream_request_id':frame['id'],'payload':payload}
                                    self.wire.append({'direction':'injected','frame':injected});await client.send(json.dumps(injected))
                    tasks=[asyncio.create_task(forward(client,upstream,'adapter')),asyncio.create_task(forward(upstream,client,'swarm'))]
                    done,pending=await asyncio.wait(tasks,return_when=asyncio.FIRST_COMPLETED)
                    for task in pending:task.cancel()
                    await asyncio.gather(*tasks,return_exceptions=True)
            except websockets.ConnectionClosed:pass
            finally:self.proxy_peers.discard(client)
        async def serve():
            self.proxy_stop=asyncio.Event()
            async with websockets.serve(lambda client:handler(client,self.gateway_port,'gateway'),'127.0.0.1',0,max_size=None) as server, websockets.serve(lambda client:handler(client,self.web_port,'management'),'127.0.0.1',0,max_size=None) as management:
                self.proxy_port=server.sockets[0].getsockname()[1];self.mgmt_proxy_port=management.sockets[0].getsockname()[1];ready.set();await self.proxy_stop.wait()
        self.proxy_thread=threading.Thread(target=lambda:self.proxy_loop.run_until_complete(serve()),daemon=True)
        self.proxy_thread.start();assert ready.wait(10)

    def drop_gateway(self):
        async def drop():
            for peer in list(self.proxy_peers):peer.transport.abort()
        asyncio.run_coroutine_threadsafe(drop(),self.proxy_loop).result(5)

    def rpc(self,method,params=None):
        async def ask():
            async with websockets.connect(f'ws://127.0.0.1:{self.web_port}/ws',proxy=None,max_size=None) as connection:
                assert json.loads(await connection.recv())['event']=='connection.ack'
                await connection.send(json.dumps({'type':'req','id':'owned-management','method':method,'is_stream':False,'params':params or {}}))
                while True:
                    frame=json.loads(await asyncio.wait_for(connection.recv(),30))
                    if frame.get('id')=='owned-management' and frame.get('type')=='res':
                        assert frame.get('ok'),frame
                        return frame.get('payload') or {}
        return asyncio.run(ask())

    def sdk(self,module,args,check=True):
        result=subprocess.run([self.swarm_python,'-c',f'import sys;sys.argv=["owned-entry",*sys.argv[1:]];from {module} import main;main()',*args],env=self.env,cwd=self.root,capture_output=True,text=True,timeout=30)
        if check:assert result.returncode==0,result.stdout+result.stderr
        return result.stdout

    def launch(self,argv,env,label):
        child=subprocess.Popen(argv,env=env,cwd=self.root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,start_new_session=True)
        self.children.append(child)
        def logs():
            for line in child.stdout:self.logs.append(label+': '+line)
        threading.Thread(target=logs,daemon=True).start()
        return child

    def task(self,label,approval='allow',tool='read_artifact',bridge_url=None,native_tools=None):
        workspace=self.root/('workspace-'+label);workspace.mkdir(exist_ok=True)
        base=f'http://127.0.0.1:{self.provider.server_port}'
        spec={'sessionId':'owned-session-'+label,'runId':'owned-run-'+label,'prompt':'Read the exact owned artifact for '+label,'cwd':str(workspace),
              'tools':[{'name':tool,'description':'Read one owned artifact','inputSchema':{'type':'object','properties':{'name':{'type':'string'},'version':{'type':'integer'}},'required':['name','version']},'approval':approval}],
              'bridge':{'url':bridge_url or base+'/bridge/'+label,'token':'owned-bridge-'+label},'model':{'model':'same-scientific-model','baseUrl':base+'/model/'+label+'/v1','apiKey':'owned-key-'+label},
              'systemPrompt':'Use the provided read tool exactly once, then report its actual result.','toolTimeoutSeconds':10,'nativeTools':native_tools or []}
        state={'frames':[],'error':None,'spec':spec}
        def run():
            try:
                with self.client.stream('POST','/agent/runs',json=spec) as response:
                    assert response.status_code==200,response.read()
                    for line in response.iter_lines():
                        if line.strip():state['frames'].append(json.loads(line))
            except BaseException:state['error']=traceback.format_exc()
        state['thread']=threading.Thread(target=run,daemon=True);state['thread'].start();return state

    def finish(self,state):
        state['thread'].join(150)
        assert not state['thread'].is_alive(),repr(state)+'\n'+''.join(self.logs[-30:])
        assert not state['error'],state['error']
        done=[frame['done'] for frame in state['frames'] if 'done'in frame]
        assert len(done)==1,repr(state)+'\n'+''.join(self.logs[-30:])
        assert done[0].get('status')=='completed',repr(state['frames'])+'\n'+''.join(self.logs[-40:])
        assert 'Completed owned task' in done[0]['finalText'],done
        return done[0]

    def close(self):
        try:self.sdk('jiuwenswarm.start_services',['--stop','owned-st'],check=False)
        except BaseException:pass
        for child in reversed(self.children):
            if child.poll() is None:
                child.terminate()
                try:child.wait(8)
                except subprocess.TimeoutExpired:child.kill();child.wait(5)
        if hasattr(self,'proxy_loop') and hasattr(self,'proxy_stop'):
            self.proxy_loop.call_soon_threadsafe(self.proxy_stop.set);self.proxy_thread.join(8)
        if hasattr(self,'provider'):self.provider.shutdown();self.provider.server_close()
        if hasattr(self,'client'):self.client.close()


def parallel(system,steps):
    first=system.task('A');second=system.task('B',tool='lookup_record')
    a,b=system.finish(first),system.finish(second)
    assert {item['label'] for item in system.model_calls}=={'A','B'}
    assert sorted(item['label'] for item in system.bridge_calls)==['A','B'],system.bridge_calls
    for call in system.bridge_calls:
        label=call['label'];assert call['auth']=='Bearer owned-bridge-'+label
        assert call['body']['arguments']=={'name':'notes-'+label+'.md','version':2},call
    for call in system.model_calls:
        label=call['label'];names=[t['function']['name'] for t in call['body'].get('tools',[])]
        if not names:continue
        assert ('lookup_record' if label=='B' else 'read_artifact') in names,names
        assert ('read_artifact' if label=='B' else 'lookup_record') not in names,names
    assert {call['label'] for call in system.model_calls if call['body'].get('tools')}=={'A','B'}
    steps.append({'step':1,'expected':'Actual concurrent Swarm runs keep private model credentials and tool routes separate','actual':{'A':a,'B':b,'bridgeCalls':system.bridge_calls}})


def binding(system,steps):
    parent=system.task('parent',approval='ask')
    def question():
        return next((frame['event']['request'] for frame in parent['frames'] if frame.get('event',{}).get('type')=='permission.required'),None)
    asked=wait(question,120)
    assert not system.bridge_calls and parent['thread'].is_alive()
    sibling=system.task('sibling',tool='lookup_record');system.finish(sibling)
    assert parent['thread'].is_alive()
    original=next(item['frame'] for item in system.wire if item.get('channel')=='gateway' and item['direction']=='adapter' and item['frame'].get('method')=='chat.send' and (item['frame'].get('params') or {}).get('query')==parent['spec']['prompt'])
    generation=original['params']['mcp'][0]
    bound_at=next(index for index,item in enumerate(system.wire) if item['frame'] is original)
    held_until=len(system.wire)
    assert not any(item.get('channel')=='management' and item['frame'].get('method') in ('mcp.disconnect','mcp.delete_custom') and (item['frame'].get('params') or {}).get('name')==generation for item in system.wire[bound_at+1:held_until])
    response=system.client.post('/agent/approvals/'+asked['id'],json={'decision':'allow_once'})
    assert response.status_code==200,response.text
    terminal=system.finish(parent)
    assert sorted(call['label'] for call in system.bridge_calls)==['parent','sibling'],system.bridge_calls
    parent_call=next(call for call in system.bridge_calls if call['label']=='parent')
    assert parent_call['auth']=='Bearer owned-bridge-parent'
    assert parent_call['body']['arguments']['name']=='notes-parent.md'
    original=next(item['frame'] for item in system.wire if item.get('channel')=='gateway' and item['direction']=='adapter' and item['frame'].get('method')=='chat.send' and (item['frame'].get('params') or {}).get('query')==parent['spec']['prompt'])
    answer=next(item['frame'] for item in system.wire if item.get('channel')=='gateway' and item['direction']=='adapter' and (item['frame'].get('params') or {}).get('answers'))
    for key in ['run_model','mcp','cwd','project_dir','trusted_dirs']:
        assert answer['params'][key]==original['params'][key],(key,answer,original)
    assert answer['params']['query']==''
    methods={item['frame'].get('method') for item in system.wire[held_until:] if item.get('channel')=='management' and (item['frame'].get('params') or {}).get('name')==generation}
    assert {'mcp.disconnect','mcp.delete_custom'}<=methods,methods
    assert any(item['frame'].get('method')=='permissions.tools.delete' and any(tool.startswith('mcp_'+generation+'_') for tool in (item['frame'].get('params') or {}).get('tools',[])) for item in system.wire[held_until:])
    steps.append({'step':1,'expected':'A paused real Swarm run resumes its private model and generation after a sibling schema update','actual':{'question':asked['id'],'parent':terminal,'bridgeCalls':system.bridge_calls}})


def bridge_retries(system,steps):
    bridge=ThreadingHTTPServer(('127.0.0.1',0),system.provider.RequestHandlerClass,bind_and_activate=False)
    bridge.server_bind()
    bridge_url=f'http://127.0.0.1:{bridge.server_port}/bridge/recovered'
    recovered=system.task('recovered',bridge_url=bridge_url)
    def retry_seen():
        if not system.trace_file.exists():return False
        return '"event": "tool.bridge.retry"' in system.trace_file.read_text()
    started=False
    try:
        wait(retry_seen,120)
        bridge.server_activate();threading.Thread(target=bridge.serve_forever,daemon=True).start();started=True
        system.finish(recovered)
    finally:
        if started:bridge.shutdown()
        bridge.server_close()
    traces=[json.loads(line) for line in system.trace_file.read_text().splitlines()]
    retries=[record for record in traces if record['event']=='tool.bridge.retry' and record.get('run_id')=='owned-run-recovered']
    assert retries and all(record['error_type']=='ConnectError' for record in retries),retries
    assert len([item for item in system.bridge_calls if item['label']=='recovered'])==1
    steps.append({'step':1,'expected':'Actual pre-dispatch TCP refusal retries only the read and records one success','actual':{'retries':retries,'successfulDispatches':1}})
    for label in ['lost','unavailable']:
        state=system.task(label);system.finish(state)
        assert len([item for item in system.bridge_calls if item['label']==label])==1,system.bridge_calls
        traces=[json.loads(line) for line in system.trace_file.read_text().splitlines()]
        assert not any(record['event']=='tool.bridge.retry' and record.get('run_id')=='owned-run-'+label for record in traces)
        steps.append({'step':len(steps)+1,'expected':'Executed-and-lost response or HTTP503 never repeats the tool side effect','actual':{'branch':label,'dispatches':1}})
    system.finish(system.task('next-queued'))
    steps.append({'step':4,'expected':'A subsequent actual Swarm task is healthy','actual':{'completed':True}})


def waiting_question(state):
    return next((frame['event']['request'] for frame in state['frames'] if frame.get('event',{}).get('type')=='permission.required'),None)


def lost_approval(system,steps):
    state=system.task('approval-lost',approval='ask');question=wait(lambda:waiting_question(state),120)
    forwarded=[]
    class Proxy(BaseHTTPRequestHandler):
        def log_message(self,*_args):pass
        def do_POST(self):
            payload=self.rfile.read(int(self.headers['content-length']))
            response=system.client.post(self.path,content=payload,headers={'content-type':'application/json'})
            forwarded.append(response.status_code)
            if len(forwarded)==1:
                self.connection.shutdown(socket.SHUT_RDWR);self.connection.close();return
            self.send_response(response.status_code);self.send_header('content-type','application/json');self.end_headers();self.wfile.write(response.content)
    proxy=ThreadingHTTPServer(('127.0.0.1',0),Proxy);proxy.daemon_threads=True
    threading.Thread(target=proxy.serve_forever,daemon=True).start()
    try:
        with httpx.Client(base_url=f'http://127.0.0.1:{proxy.server_port}',timeout=15,trust_env=False) as client:
            path='/agent/approvals/'+question['id']
            try:client.post(path,json={'decision':'allow_once'});raise AssertionError('Owned response loss did not occur')
            except httpx.RemoteProtocolError:pass
            assert client.post(path,json={'decision':'allow_once'}).status_code==200
            system.finish(state)
            sibling=system.task('approval-next',approval='ask');other=wait(lambda:waiting_question(sibling),90)
            assert other['id']!=question['id']
            assert client.post(path,json={'decision':'allow_once'}).status_code==200
            assert sibling['thread'].is_alive() and not any(call['label']=='approval-next' for call in system.bridge_calls)
            assert client.post(path,json={'decision':'deny'}).status_code==409
            assert client.post('/agent/approvals/'+other['id'],json={'decision':'allow_once'}).status_code==200
            system.finish(sibling)
    finally:proxy.shutdown();proxy.server_close()
    for label in ['approval-lost','approval-next']:
        answers=[item['frame'] for item in system.wire if item.get('channel')=='gateway' and item['direction']=='adapter' and (item['frame'].get('params') or {}).get('answers') and item['frame']['params']['session_id']=='owned-session-'+label]
        assert len(answers)==1,answers
        assert len([call for call in system.bridge_calls if call['label']==label])==1
    steps.append({'step':1,'expected':'Lost actual HTTP answer response permits idempotent retry with one downstream delivery and no cross-run answer','actual':{'forwardedHttpStatuses':forwarded,'downstreamDeliveriesPerRun':1,'bridgeCalls':system.bridge_calls}})


def reconnect_lease(system,steps):
    gate=threading.Event();system.bridge_waiters['lease']=gate
    state=system.task('lease',approval='ask');question=wait(lambda:waiting_question(state),120)
    original=next(item['frame'] for item in system.wire if item.get('channel')=='gateway' and item['direction']=='adapter' and item['frame'].get('method')=='chat.send' and (item['frame'].get('params') or {}).get('query')==state['spec']['prompt'])
    system.drop_gateway()
    wait(lambda:any(item.get('channel')=='gateway' and item['direction']=='adapter' and item['frame'].get('method')=='chat.resume' for item in system.wire),15)
    assert state['thread'].is_alive()
    system.inject_on_control=True
    response=system.client.post('/agent/approvals/'+question['id'],json={'decision':'allow_once'});assert response.status_code==200,response.text
    wait(lambda:any(item['direction']=='injected' for item in system.wire),10)
    wait(lambda:any(call['label']=='lease' for call in system.bridge_calls),10)
    assert state['thread'].is_alive(),state
    assert not any('done' in frame for frame in state['frames'])
    assert 'stale-owned-final' not in json.dumps(state['frames'])
    gate.set();terminal=system.finish(state)
    queries=[item['frame'] for item in system.wire if item.get('channel')=='gateway' and item['direction']=='adapter' and item['frame'].get('method')=='chat.send' and (item['frame'].get('params') or {}).get('query')]
    assert len(queries)==1,queries
    assert len([call for call in system.bridge_calls if call['label']=='lease'])==1
    owners=[item['frame'].get('stream_request_id') or (item['frame'].get('payload') or {}).get('request_id') for item in system.wire if item['direction']=='swarm' and item['frame'].get('event')=='runtime.output_owner']
    assert owners,system.wire
    steps.append({'step':1,'expected':'Real WebSocket reconnect reattaches execution; stale control finals cannot settle the active output owner','actual':{'originalRequest':original['id'],'outputOwners':owners,'injectedFrames':3,'originalQueries':1,'toolDispatches':1,'terminal':terminal}})
    followup=system.task('after-lease',approval='ask');followup_question=wait(lambda:waiting_question(followup),90)
    response=system.client.post('/agent/approvals/'+followup_question['id'],json={'decision':'allow_once'});assert response.status_code==200
    system.finish(followup)


def cold_start(system,steps):
    original_root=system.root
    for attempt in range(3):
        if attempt:
            system.close();fresh=original_root/('cold-'+str(attempt));fresh.mkdir()
            replacement=Swarm.__new__(Swarm)
            try:replacement.__init__(fresh,warmup_fault=attempt==2)
            except BaseException:
                system.__dict__.update(replacement.__dict__);raise
            system.__dict__.update(replacement.__dict__)
        if attempt==2:
            wait(lambda:any('provider compat warmup failed' in line and 'Owned warmup fault' in line for line in system.logs),30)
            module,original=system.warmup_restore;module.write_bytes(original)
        state=system.task('cold-'+str(attempt));terminal=system.finish(state)
        assert len(system.bridge_calls)==1,system.bridge_calls
        requests=[item['frame'] for item in system.wire if item.get('channel')=='gateway' and item['direction']=='adapter' and item['frame'].get('method')=='chat.send' and (item['frame'].get('params') or {}).get('query')]
        assert len(requests)==1,requests
        assert system.ack_at<time.monotonic()
        assert len([frame for frame in state['frames'] if 'done' in frame])==1
        steps.append({'step':attempt+1,'expected':'Fresh actual SDK first acknowledgement and first real model/MCP task form one usable terminal outcome','actual':{'freshInstance':True,'firstTask':terminal,'toolCalls':1,'initialQueries':1,'diagnosedWarmupFailureAndRecovered':attempt==2}})


def skills_revision(system,steps):
    listed=system.client.get('/agent/skills').json()['skills']
    builtin=next((item for item in listed if item.get('source')=='builtin' and re.fullmatch('[a-z0-9]+(?:-[a-z0-9]+)*',item['name'])),None)
    assert builtin,'Actual pinned SDK must expose an installed builtin skill for the collision stimulus'
    name=builtin['name'];raw=system.rpc('skills.list')['skills'];entry=next(item for item in raw if item['name']==name)
    original_path=Path(entry['path']);original_hash=hashlib.sha256(original_path.read_bytes()).hexdigest()
    source=system.root/'owned-skill';source.mkdir()
    def install(revision):
        content=f'---\nname: {name}\ndescription: Owned revision {revision}\n---\n\nOWNED_SKILL_REVISION_{revision}\nUse this exact revision in the next owned scientific task.\n'
        (source/'SKILL.md').write_text(content)
        digest=hashlib.sha256(content.encode()).hexdigest()
        response=system.client.post('/agent/skills',json={'skills':[{'id':name,'path':str(source),'hash':digest}]})
        assert response.status_code==200,response.text
        result=response.json()['skills'][name];assert result.get('name')=='sciencediscovery-'+name,result
        return result['name'],digest
    system.skill_target,digest=install('V1');system.skill_expected='OWNED_SKILL_REVISION_V1'
    before=sum(item['frame'].get('method')=='skills.import_local' for item in system.wire)
    install('V1')
    assert sum(item['frame'].get('method')=='skills.import_local' for item in system.wire)==before
    system.finish(system.task('skill-revision1',native_tools=['skill_tool']))
    system.skill_target,digest=install('V2');system.skill_expected='OWNED_SKILL_REVISION_V2'
    system.finish(system.task('skill-revision2',native_tools=['skill_tool']))
    response=system.client.post('/agent/skills/'+system.skill_target+'/enabled',json={'enabled':False});assert response.status_code==200,response.text
    listed=system.client.get('/agent/skills').json()['skills'];assert next(item for item in listed if item['name']==system.skill_target)['enabled'] is False
    system.finish(system.task('skill-disabled',native_tools=['skill_tool']))
    assert hashlib.sha256(original_path.read_bytes()).hexdigest()==original_hash
    actual=next(item for item in system.rpc('skills.list')['skills'] if item['name']==system.skill_target)
    marker=json.loads((Path(actual['path']).parent/'.sciencediscovery.json').read_text());assert marker=={'id':name,'hash':digest}
    steps.append({'step':1,'expected':'Actual SDK builtin survives collision; revision and toggle reach the following real skill_tool task','actual':{'builtin':name,'imported':system.skill_target,'revision':'V2','disabledInNextModelPrompt':True,'builtinHashUnchanged':original_hash,'idempotentImport':True}})


def output_lease(system,steps):
    reconnect_lease(system,steps)
    state=system.task('completed-gap',approval='ask');question=wait(lambda:waiting_question(state),90)
    response=system.client.post('/agent/approvals/'+question['id'],json={'decision':'allow_once'});assert response.status_code==200
    assert system.model_final_entered.wait(20)
    system.deny_gateway_until=time.monotonic()+1.0
    system.drop_gateway();system.model_final_release.set()
    state['thread'].join(30);assert not state['thread'].is_alive(),state
    assert not state['error'],state
    done=[frame['done'] for frame in state['frames'] if 'done'in frame]
    assert len(done)==1 and done[0]['status']=='failed',state['frames']
    assert any(frame.get('event',{}).get('type')=='run.failed' and 'ended while the connection' in frame['event'].get('error','') for frame in state['frames']),state['frames']
    assert not any(frame.get('event',{}).get('type')=='assistant.delta' and 'Completed owned task completed-gap' in frame['event'].get('delta','') for frame in state['frames'])
    assert len([call for call in system.bridge_calls if call['label']=='completed-gap'])==1
    after=system.task('after-gap',approval='ask');question=wait(lambda:waiting_question(after),90)
    assert system.client.post('/agent/approvals/'+question['id'],json={'decision':'allow_once'}).status_code==200;system.finish(after)
    steps.append({'step':len(steps)+1,'expected':'A task that truly ended during the transport gap fails explicitly instead of inventing lost output; the next task works','actual':{'transportFailure':True,'missingOutputReconstructed':False,'toolDispatches':1,'nextTaskCompleted':True}})


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--case',required=True);identifier=parser.parse_args().case
    result={'id':identifier,'status':'FAIL','steps':[]};system=None
    with tempfile.TemporaryDirectory(prefix='owned-real-swarm-') as root:
        try:
            system=Swarm.__new__(Swarm)
            system.__init__(Path(root))
            {'R2-SVC-001':bridge_retries,'R2-SVC-002':lost_approval,'R2-SVC-003':reconnect_lease,'R2-SVC-005':parallel,'R2-CPY-013':binding,'R2-CPY-014':output_lease,'R2-CPY-015':cold_start,'R2-CPY-019':skills_revision}[identifier](system,result['steps']);result['status']='PASS'
        except BaseException as error:
            result['status']='BLOCKED' if str(error).startswith('BLOCKED:') else 'FAIL';result['error']=traceback.format_exc()
            if system:result['serviceLog']=''.join(system.logs[-60:])
        finally:
            if system:system.close()
    print(json.dumps(result));return 0 if result['status']=='PASS' else 78 if result['status']=='BLOCKED' else 1


if __name__=='__main__':sys.exit(main())
