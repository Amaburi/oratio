import {registerHooks} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
registerHooks({resolve(specifier,context,nextResolve){
  return nextResolve(['./slides','./ollama'].includes(specifier)?specifier+'.ts':specifier,context);
}});
const {decide,clarify,deckOverview}=await import('../src/session/exam.ts');
const source={id:1,slide:5,text:'Penomoran dokumen otomatis'};
const turn={source:1,question:'Apa yang mencegah nomor ganda?',answer:'Pasti otomatis.'};
test('ignore silence, specific claims and second probes',()=>{
  for (const answer of ['','Kami memakai indeks unik']) assert.equal(clarify(source,[{...turn,answer}]),undefined);
  assert.equal(clarify(source,[turn,turn]),undefined);
});
for (const [answer,expected] of [[turn.answer,'rule_probe'],['Kami memakai indeks unik','bank_fallback']]){
  test(expected,async t=>{
    t.mock.method(globalThis,'fetch',async()=>new Response('{}',{status:504}));
    const log=[];
    const {prompt}=await decide([source,{id:2,slide:6,text:'Alur persetujuan'}],[],'ERP',[{...turn,answer}],{slide:{depth:0}},new AbortController().signal,log,[{source:2,question:'Bagaimana Anda menguji akses?'}],false);
    assert.equal(log[0].used,expected);
    assert.equal(log[0].result,'ollama_timeout');
    assert.equal(prompt.slide.id,expected==='rule_probe'?1:2);
    assert.equal(prompt.slide.depth,expected==='rule_probe'?1:0);
  });
}
test('bounded deck includes beginning and end',()=>{
  const overview=deckOverview(Array.from({length:100},(_,i)=>({id:i+1,slide:i+1,text:'Materi '.repeat(80)})));
  assert.ok(overview.length<=1800);
  assert.match(overview,/^1 Materi/);
  assert.match(overview,/\n100 Materi/);
});
test('local follow-up includes a bounded set of report passages',async t=>{
  let input;
  t.mock.method(globalThis,'fetch',async (_,init)=>{
    input=JSON.parse(init.body);
    return new Response('{}',{status:504});
  });
  const pool=Array.from({length:24},(_,i)=>({page:i+1,text:'Nomor dokumen '+i}));
  for (const cloud of [false,true]){
    await decide([source],pool,'ERP',[turn],undefined,new AbortController().signal,[],[],cloud);
    if (cloud) assert.equal(input.passages,undefined);
    else assert.equal(input.passages.length,16);
  }
});
test('skip identity pages before requesting generation',async t=>{
  const fetchMock=t.mock.method(globalThis,'fetch',async()=>new Response('{}'));
  const result=await decide([{id:1,slide:16,text:'Arsyad NIM 103012300216'}],[],'ERP',[],undefined,new AbortController().signal,[],[],false);
  assert.ok(result.reason);
  assert.equal(fetchMock.mock.callCount(),0);
});
test('a complete answer advances with trace metadata, without storing transcript',async t=>{
  const log=[];
  const next={source:2,question:'Bagaimana Anda menguji akses?'};
  t.mock.method(globalThis,'fetch',async()=>Response.json({...next,action:'ask',policy:'advance',
    policy_reason:'supported_detail',decision_origin:'prepared',topic_hits:4,answer:'private'}));
  const {prompt}=await decide([source,{id:2,slide:6,text:'Alur persetujuan'}],[],'ERP',[turn],undefined,new AbortController().signal,log,[next],false);
  assert.equal(prompt.slide.id,2);
  assert.equal(log[0].decision_origin,'prepared');
  assert.equal(log[0].policy_reason,'supported_detail');
  assert.equal(log[0].topic_hits,4);
  assert.equal(log[0].answer,undefined);
});
test('reserves stay with their source and session',async t=>{
  const requests=[], bank=[], trace=[];
  const reserve={source:1,question:'Bukti apa yang menunjukkan nomor tetap unik saat transaksi gagal?'};
  t.mock.method(globalThis,'fetch',async (_,init)=>{
    const body=JSON.parse(init.body);
    requests.push(body);
    return Response.json(body.history.length ?
      {...reserve,action:'probe',decision_origin:'validated_reserve',generation_failure:'validation'} :
      {action:'ask',source:1,question:turn.question,reserves:[reserve,{...reserve,source:7}]});
  });
  const open=await decide([source],[],'ERP',[],undefined,new AbortController().signal,trace,bank,false);
  for (const session of [bank,[]])
    await decide([source],[],'ERP',[turn],open.prompt,new AbortController().signal,trace,session,false);
  assert.deepEqual(requests[1].reserves,[reserve]);
  assert.equal(requests[2].reserves,undefined);
  assert.equal(trace[1].used,'validated_reserve');
  assert.equal(trace[1].generation_failure,'validation');
});

test('bounded context retains both ends and one source per page', async () => {
  const {contextSlides}=await import('../src/session/exam.ts');
  const pages=Array.from({length:80},(_,i)=>({...source,id:i+1,slide:i+1}));
  const sample=contextSlides([...pages,pages[79]]);
  assert.equal(new Set(sample.map(x=>x.slide)).size,24);
  assert.equal(sample[0].slide,1);
  assert.equal(sample.at(-1).slide,80);
  assert.deepEqual(contextSlides([]),[]);
});

test('opening builds a local bank reused on the next turn',async t=>{
  const bank=[],trace=[], requests=[];
  const extra={id:2,slide:6,text:'Latensi diukur pada beberapa perangkat.'};
  const card={source:2,question:'Bagaimana mengukur latensi jika beban perangkat meningkat?'};
  t.mock.method(globalThis,'fetch',async (_,init)=>{
    const body=JSON.parse(init.body);
    requests.push(body);
    return Response.json(body.history.length ? {...card,action:'ask',decision_origin:'prepared'} :
      {action:'ask',source:1,question:turn.question,bank:[card],decision_origin:'model_with_evidence'});
  });
  const open=await decide([source,extra],[],'ERP',[],undefined,new AbortController().signal,trace,bank,false);
  assert.deepEqual(bank,[card]);
  await decide([source,extra],[],'ERP',[turn],open.prompt,new AbortController().signal,trace,bank,false);
  assert.deepEqual(requests[1].prepared,[card]);
  assert.equal(trace[0].decision_origin,'model_with_evidence');
  assert.equal(trace[1].used,'bank');
});

test('trace keeps inference counters without answer text',async t=>{
  const trace=[];
  t.mock.method(globalThis,'fetch',async()=>Response.json({
    action:'ask',source:1,question:turn.question,eval_count:45,prompt_eval_count:210,
    tokens_per_second:12.5,inference_ms:3600,answer:'private content'
  }));
  await decide([source],[],'ERP',[],undefined,new AbortController().signal,trace,[],false);
  assert.equal(trace[0].tokens_per_second,12.5);
  assert.equal(trace[0].inference_ms,3600);
  assert.equal(trace[0].eval_count,45);
  assert.equal(trace[0].prompt_eval_count,210);
  assert.equal(trace[0].answer,undefined);
});
