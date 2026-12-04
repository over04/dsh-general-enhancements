import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mountTokenCounter} from '../../lib/token-counter.js'
import {countOutputTokens,tokenizerProfile} from '../../lib/tokenizer-worker.js'

const corpus = [
  '今天天气很好，我们用 DeepSeek 测试中文、英文和 emoji 🚀👨‍👩‍👧‍👦。',
  'const tokens = new Map();\nfor (let i = 0; i < 1024; i++) tokens.set(i, `数据${i}`);\n',
  'antidisestablishmentarianism and tokenization',
  'é ≠ é\t\nمرحبا بالعالم\n日本語とひらがな',
  '工具调用 JSON：{"path":"lib/client.js","status":true,"items":[1,20,300]}',
  'A literal <｜begin▁of▁sentence｜> is ordinary visible text.',
  'ꯍ\n\n00.123中文——「」', '  \t\r\n \n  ',
]
// Generated with Hugging Face's Rust Tokenizer 0.23.3 and the public DeepSeek vocabulary.
const expected = [31,31,8,18,23,19,10,5]

test('DeepSeek V4 and V4.1 match the native reference for Unicode, code and prose',async()=>{
  for (const model of ['deepseek-v4-pro','DeepSeek-V4.1-Flash','deepseek-flash']) {
    const results = await Promise.all(corpus.map(text=>countOutputTokens(model,[{kind:'text',text}])))
    assert.ok(results.every(result=>result.profile==='deepseek-v4'))
    assert.deepEqual(results.map(result=>result.counts.text),expected)
  }
  assert.equal(tokenizerProfile('openai/gpt-4.1-mini'),'o200k')
  assert.equal(tokenizerProfile('gpt-4-0613'),'cl100k')
  assert.equal(tokenizerProfile('gpt-5.1'),'o200k')
  assert.equal(tokenizerProfile('relay/WEB-GPT-4.1-beta'),'o200k')
  assert.equal(tokenizerProfile('lab/cached_DEEPSEEK-V4.1-Flash-web'),'deepseek-v4')
  assert.equal(tokenizerProfile('region/route-o3-mini-test'),'o200k')
  assert.equal(tokenizerProfile('gemini-neon-web'),'fallback')
  assert.equal(tokenizerProfile('my-gpt-4.1-custom'),'o200k')
  assert.equal(tokenizerProfile('gateway-gpt-5/unknown'),'fallback')
  assert.equal(tokenizerProfile('acme-foo3lite'),'fallback')
  assert.equal(tokenizerProfile('an-unrelated-extremely-long-model-gpt-5-wrapper'),'fallback')
  assert.equal(tokenizerProfile('gpt-4-gpt-5'),'fallback')
  assert.equal(tokenizerProfile('Provider/Gemini-Neon-Web',[{profile:'example',names:['gemini-neon']}]),'example')
  const generic=await countOutputTokens('unknown-provider/unknown-model',[{kind:'text',text:'literal <|endoftext|>'}])
  assert.equal(generic.profile,'fallback')
  assert.ok(generic.counts.text>1)
})

test('The host counts across stream fragments, isolates attempts, and counts tool names and JSON separately',async()=>{
  const hooks=new Map()
  const counter=mountTokenCounter({on(name,fn){hooks.set(name,fn);return()=>hooks.delete(name)}})
  const agent={session:{id:'owned'}}
  const selection=()=>hooks.get('agent/pre-step')({agent,turn:1,step:2,modelSelection:{model:'deepseek-v4.1-flash'}},()=>undefined)
  const emit=frame=>hooks.get('agent/assistant-stream')({agent,frame})
  const get=()=>counter.get('owned',1,2)
  const waiter=async predicate=>{
    for(let attempt=0;attempt<140;attempt++){
      if(predicate()) return
      await new Promise(r=>setTimeout(r,50))
    }
    assert.fail('token worker did not publish expected count')
  }
  try {
    selection()
    emit({type:'start',attemptId:1,turn:1,step:2})
    for(const text of corpus[0]) emit({type:'chunk',attemptId:1,chunk:{type:'reasoning-delta',index:0,text}})
    await waiter(()=>get()?.reasoning===expected[0])
    assert.equal(get().finished,false)
    const args='{"n":123,"文":"思考"}'
    for(const [offset,part] of [...args].entries()) emit({type:'chunk',attemptId:1,chunk:{
      type:'tool-call-delta',index:1,id:'raw-tool',name:offset===0?'run_code':undefined,argumentsDelta:part,
    }})
    emit({type:'chunk',attemptId:1,chunk:{type:'block-end',index:1,block:{type:'tool-call',id:'raw-tool',name:'run_code',arguments:args}}})
    for(const text of corpus[1].split('')) emit({type:'chunk',attemptId:1,chunk:{type:'text-delta',index:2,text}})
    emit({type:'chunk',attemptId:1,chunk:{type:'block-end',index:2,block:{type:'text',text:corpus[1]}}})
    emit({type:'end',attemptId:1})
    await waiter(()=>get()?.finished)
    assert.deepEqual(get(),{attempt:1,reasoning:expected[0],text:expected[1],tools:[{call:'raw-tool',count:11}],profile:'deepseek-v4',finished:true})
    emit({type:'start',attemptId:2,turn:1,step:2})
    emit({type:'chunk',attemptId:1,chunk:{type:'text-delta',index:4,text:'stale'}})
    emit({type:'chunk',attemptId:2,chunk:{type:'block-end',index:0,block:{type:'text',text:corpus[2]}}})
    emit({type:'end',attemptId:2})
    await waiter(()=>get()?.finished)
    assert.deepEqual(get(),{attempt:2,reasoning:0,text:expected[2],tools:[],profile:'deepseek-v4',finished:true})
    assert.equal(counter.get('other',1,2),undefined)
  } finally {counter.dispose()}
})
