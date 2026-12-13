const vm = require('node:vm'), fs = require('node:fs')
const {strictEqual:eq} = require('node:assert')
const src = fs.readFileSync(__dirname+'/AtCoderBoost/main.js','utf8')
const start = Date.parse('2026-12-14T00:00:00+09:00')/1000
const day=86400, week=7*day
let time=start, data, rows=[], fail=false, pages=[]
const ac=(problem_id,t)=>({problem_id,epoch_second:start+t,result:'AC'})
const other=[], db = new Map(), input={}, error={}, urls=[]
function boot(){
  let mod
  let hooks={}, exit, hud={style:{}}, next, clock=0
  data ??= null
  vm.runInNewContext(src,{
    Game:{ClosePrompt(){},registerMod(id,m){eq(id,'AtCoderBoost');mod=m;m.init()},registerHook(k,f){hooks[k]=f}},
    document:{getElementById:id=>id==='acBoostId'?input:error,createElement:()=>hud,body:{appendChild(){}}},
    window:{addEventListener(k,f){exit=f}},
    localStorage:{getItem:k=>db.get(k)??null,setItem(k,v){db.set(k,v);if(k==='AtCoderBoost.Player_1.v1')data=v}},
    Date:{now:()=>time*1000},performance:{now:()=>clock},
    AbortController,clearTimeout(){},setTimeout(f,n){if(n<25000)f();else if(n>25000)next=f},
    fetch:async url=>{
      urls.push(url)
      if(url.includes('models')){
        if(fail)throw Error('offline')
        return {ok:true,json:()=>({a:{difficulty:-155},b:{difficulty:123},c:{difficulty:0}})}
      }
      const from=Number(url.split('=').pop())
      pages.push(from)
      const history=url.includes('user=Other_1&')?other:rows
      return {ok:true,json:()=>history.filter(r=>r.epoch_second>=from).slice(0,500)}
    }
  })
  hooks.logic()
  return {exit,change(id){input.value=id;mod.changeId()},advance(ms){clock+=ms;hooks.logic()},cps:()=>hooks.cps(7),
    poll:()=>next(),hud}
}
const settle=()=>new Promise(r=>setImmediate(r))
const ms=()=>JSON.parse(data).ms
;(async()=>{
  rows=Array.from({length:500},(_,i)=>ac('old',i-501))
  let g=boot();await settle()
  eq(urls.length,0);eq(g.hud.textContent.includes('IDを設定'),true)
  g.change('Player_1');await settle()
  eq(pages.length,2);eq(g.cps(),7)
  time+=60;rows.push(ac('old',1),ac('a',2))
  fail=true;await g.poll();eq(ms(),0)
  fail=false;await g.poll();eq(g.cps(),28);eq(ms(),900000)
  g.advance(10000);time+=10
  rows.push(ac('b',65));await g.poll();eq(g.cps(),98);eq(ms(),2390000)
  g.exit();time+=2*day;g=boot();await settle()
  eq(g.cps(),98);eq(ms(),2390000)
  rows.push(ac('c',2*day),ac('x',2*day+1))
  await g.poll();eq(ms(),2390000+300000+147*6000+300000+300000)
  g.advance(0);eq(g.hud.textContent.includes('今週 2日'),true)
  const before=ms();time+=day;rows.push(ac('y',3*day))
  await g.poll();await g.poll();eq(ms(),before+900000)
  eq(g.cps(),7*((700+197*3+50*4+50*10)/50))
  g.advance(0);eq(g.hud.textContent.includes('5コンボ'),true)
  g.advance(ms());eq(g.cps(),7);eq(ms(),0)
  time=start+2*week
  rows.push(ac('expired',week-1),ac('valid',week),ac('expired',week+1))
  await g.poll();eq(ms(),300000);eq(g.cps(),14)
  g.advance(0);eq(g.hud.textContent.includes('今週 0日'),true)
  g.change('bad&id');eq(!!error.textContent,true);eq(g.cps(),14)
  const pending=g.poll()
  g.change(' Other_1 ');eq(g.cps(),7)
  await pending;await settle()
  eq(urls.at(-1).includes('user=Other_1&'),true)
  time+=5;other.push(ac('a',2*week+4))
  await g.poll();eq(g.cps(),28)
  g.exit();g=boot();await settle();eq(g.cps(),28)
  g.change('Player_1');await settle();eq(g.cps(),14);eq(ms(),300000)
  g.change('Other_1');await settle();eq(g.cps(),28)
  const legacy=JSON.parse(data)
  delete legacy.combo
  db.set('AtCoderBoost.Player_1.v1',JSON.stringify(legacy))
  g.change('Player_1');await settle();eq(g.cps(),14)
  rows.push(ac('new',2*week+3));await g.poll();eq(g.cps(),28)
  console.log('PASS')
})()
