/* Repeatable offline checks. Expectations use the proposed controls, not the generated rungs.
   Replay each case from an empty scanner state, applying partial input patches cumulatively. */
(function(root){
'use strict';
const plain=s=>s.replace(/^!/,'');
const fmt=v=>typeof v==='boolean'?String(+v):typeof v==='number'?String(+v.toPrecision(7)):String(v);
const cap=15;
class Manual extends Error {}
function run(spec,plan){
 const dt=spec.sampleMs||100, cases=[], models=[...(plan.automation||[]),...plan.rules];
 const ports=new Map(spec.ports.map(p=>[p.ref,p]));
 const blocks=spec.blocks.map(b=>({...b,m:models[b.index]}));
 const byOutput=new Map();
 for(const b of blocks){
   if(b.kind==='timer')byOutput.set(b.m.out,b);
   if(b.kind==='sequence')byOutput.set(b.m.done,b);
   if(b.kind==='logic')byOutput.set(b.m.then,b);
 }
 const size=spec.fb.nets.reduce((n,r)=>n+(r.call?15:r.when.reduce((v,row)=>v+row.length,0)),0);
 let remaining=Math.min(1300,Math.max(16,Math.floor(320000/(size+spec.fb.nets.length*3))));
 const maxTicks=Math.min(620,Math.max(10,Math.floor(remaining*0.6)));
 function need(ok,msg){if(!ok)throw new Manual(msg)}
 function source(ref){
   const p=ports.get(plain(ref));
   need(p?.side==='输入','请联动上游信号 '+plain(ref)+'，核实实际动作。');
   return p.tag;
 }
 function write(...entries){
   const patch={};
   for(const [ref,val] of entries){
     const k=source(ref),v=ref.startsWith('!')?!val:val;
     need(!(k in patch)||patch[k]===v,'同一输入需要不同的状态，请核实名为 '+plain(ref)+' 的信号。');
     patch[k]=v;
   }
   return patch;
 }
 const out=ref=>ports.get(ref)?.tag||ref;
 const ticks=t=>Math.ceil(t/dt);
 const permit={MasterPermit:true,ResetReq:true};
 function test(name,description,expected,recipe){
   const steps=[], checks=[];
   let length=0,pass=null,actual='';
   function step(inputs,ticks=1,assertions=[],label=''){
     length+=ticks;
     need(Number.isSafeInteger(ticks)&&ticks>0&&length<=maxTicks,'单项试验在当前周期下超过 '+maxTicks+' 拍，请手动延长仿真。');
     steps.push({ticks,inputs});checks.push({assertions,label});
   }
   function arm(set={}){
     step({...set,...permit},1,[['LogicReady',false]],'复位中');
     step({ResetReq:false},1,[['LogicReady',true]],'许可就绪');
   }
   try {
     const summary=recipe(step,arm);
     need(length<=remaining,'本轮试算已达到计算上限，请单独复核此项。');
     remaining-=length;
     let state={},n=0;const inputs={MasterPermit:true};
     for(let i=0;i<steps.length;i++){
       const s=steps[i];
       Object.assign(inputs,s.inputs);
       for(let j=0;j<s.ticks;j++){
         state=root.MinePLC.scan(spec,state,inputs,dt);n++;
       }
       for(const [ref,want] of checks[i].assertions){
         const got=state.mem[out(ref)];
         if(got!==want){
           actual='第 '+n+' 拍'+(checks[i].label?' · '+checks[i].label:'')+'，'+ref+' 应为 '+fmt(want)+'，实测 '+fmt(got)+'。';
           pass=false;
           // Leave replay paused on the first offending scan.
           steps.length=i+1;
           break;
         }
       }
       if(pass===false)break;
     }
     if(pass!==false){
       need(checks.some(c=>c.assertions.some(([r])=>r!=='LogicReady'))||name==='复位与总许可','没有可核验的输出。');
       pass=true;actual=summary+'（'+length+' 拍）';
     }
   }catch(e){
     if(e instanceof Manual){actual=e.message;steps.length=0}
     else {actual='模拟器未能完成该项。'+String(e?.message||'请复核程序。').slice(0,150);pass=false;steps.length=0}
   }
   cases.push({name,description,pass,expected,actual,steps});
 }
 test('复位与总许可','冷启动后复位，撤销并恢复总许可。','复位后使能，撤销许可时物理请求归零，许可恢复后等待复位。',(step,arm)=>{
   const zeros=spec.ports.filter(p=>p.side==='输出'&&['DO','AO'].includes(p.io)).map(p=>[p.ref,p.type==='Bool'?false:0]);
   step({MasterPermit:true,ResetReq:false},1,[['LogicReady',false],...zeros],'未复位');
   arm();
   // Exercise demand when possible. No direct output forcing.
   const stimulus=Object.fromEntries(spec.ports.filter(p=>p.side==='输入'&&p.type==='Bool').map(p=>[p.tag,true]));
   step(stimulus,1,[['LogicReady',true]],'有许可');
   step({MasterPermit:false},1,[['LogicReady',false],...zeros],'撤销许可');
   step({MasterPermit:true},1,[['LogicReady',false],...zeros],'恢复许可');
   return '使能位 0、0、1、1、0、0'+(zeros.length?'，撤销后 '+zeros.length+' 路物理请求为零':'');
 });
 function logic(b){
   const m=b.m;
   test(b.name+' · 开关组合','切换参与判断的开关输入，逐组对照串并联条件。','逐组核对 '+m.then+'，观察条件成立和不成立时的状态。',(step,arm)=>{
     const refs=new Set(),seen=new Set();
     function collect(mm){
       if(seen.has(mm))return;seen.add(mm);
       for(const ref of mm.when.flat().map(plain)){
         const parent=byOutput.get(ref);
         if(parent?.kind==='logic')collect(parent.m);
         else refs.add(source(ref));
       }
     }
     collect(m);
     need(refs.size<=5,'涉及 '+refs.size+' 路输入，请手动分组复核。');
     const keys=[...refs],total=2**keys.length;
     arm();let highs=0;
     for(let n=0;n<total;n++){
       const p=Object.fromEntries(keys.map((k,i)=>[k,!!(n&(1<<i))]));
       const cache=new Map();
       function read(ref){
         const positive=plain(ref),driver=byOutput.get(positive);
         if(!cache.has(positive))cache.set(positive,driver?.kind==='logic'?calc(driver.m):p[source(positive)]);
         return ref.startsWith('!')?!cache.get(positive):cache.get(positive);
       }
       const calc=mm=>mm.when.some(branch=>branch.every(read));
       const want=calc(m);highs+=Number(want);
       step(p,1,[[m.then,want]],'第 '+(n+1)+' 组');
     }
     need(highs!==0&&highs!==total,'所有组合下 '+m.then+' 恒为 '+(highs?1:0)+'，请检查条件是否矛盾或重复。');
     return total+' 组均一致，'+m.then+' 有 '+highs+' 组为 1';
   });
 }
 function seqPath(b,step,arm,timeoutAt=-1){
   const m=b.m,prefix='B'+(b.index+1)+'_Step',writes=[...new Set(m.steps.flatMap(s=>s.outputs))];
   const cmd=active=>writes.map(k=>[k,active.includes(k)]);
   const status=(i,trip=false,entered=false)=>[[m.trip,trip],[m.done,!trip&&(m.holdLast?entered&&i===m.steps.length-1:i===m.steps.length)],
     ...m.steps.map((s,j)=>[prefix+(j+1),j===i]),...cmd(m.steps[i]?.outputs||[])];
   const init=[[m.start,false],[m.stop,false],[m.fault,false]];
   arm(write(...init));
   step(write([m.start,true]),1,status(0),'启动');
   for(let i=0;i<m.steps.length;i++){
     const s=m.steps[i],bad=i===timeoutAt,edges=[...init];
     if(m.holdLast&&i===m.steps.length-1){
       step(write(...init),2,status(i),'末步保持');
       step(write([m.stop,true]),1,status(-1),'停止撤销');return;
     }
     if(s.advance)edges.push([s.advance,!bad]);
     if(s.jumpIf&&!bad)edges.push([s.jumpIf,false]);
     const set=write(...edges);
     const t=Math.max(0,ticks(bad?s.timeoutMs:s.holdMs)-Number(!bad&&!!m.timedFromEntry&&!s.advance));
     if(t)step(set,t,status(i),s.name+' 计时中');
     if(bad){
       step(t?{}:set,1,status(-1,true),s.name+' 超时');
       step(write([m.start,true]),1,status(-1,true),'保持闭锁');
       step({ResetReq:true},1,status(-1,false),'复位解除');
       return;
     }
     step(t?{}:set,1,status(i+1,false,true),s.name+' 结束');
   }
 }
 function sequence(b){
   const m=b.m;
   test(b.name+' · 正常顺控','启动后逐步给出反馈，按不跳步的路径前进。','核对 '+m.steps.length+' 个步骤的动作和延时，完成信号只亮一拍。',(step,arm)=>{
     seqPath(b,step,arm);
     step({},1,[[m.done,false],[m.trip,false]],'完成脉冲结束');
     return m.steps.length+(m.holdLast?' 步依次启动，末步保持，停止后撤销':' 步依次完成，完成标志回落');
   });
   const i=m.steps.findIndex(s=>s.advance&&s.timeoutMs);
   if(i>=0)test(b.name+' · 缺少反馈','不给「'+m.steps[i].name+'」的确认信号 '+m.steps[i].advance+'。','等待 '+m.steps[i].timeoutMs+' ms 后闭锁，复位解除。',(step,arm)=>{
      seqPath(b,step,arm,i);return '超时撤销动作，重新启动仍闭锁，复位后解除';
   });
 }
 function timer(b){
   const m=b.m;
   test(b.name+' · '+m.mode,'测试 '+m.input+' 的边沿，核对 '+m.out+'。',(m.mode==='TON'?'持续接通后置位':m.mode==='TOF'?'断开后延时撤销':'上升沿产生脉冲')+'，预置 '+m.ms+' ms。',(step,arm)=>{
     const upstream=byOutput.get(m.input),on=[[m.out,true]],off=[[m.out,false]],t=ticks(m.ms);
     let deactivate={};
     if(upstream?.kind==='timer'&&upstream.m.mode==='TON'){
       const r=upstream.m.input;
       arm(write([r,false]));step(write([r,true]),ticks(upstream.m.ms)+1,[[m.input,true],...(m.mode==='TON'?off:on)],'上游置位');
       deactivate=write([r,false]);
     }else if(upstream?.kind==='sequence'&&m.mode==='TP'){
       seqPath(upstream,(p,t,a,l)=>step(p,t,a.some(([ref,v])=>ref===m.input&&v)?[...a,...on]:a,l),arm);
     }else{
       deactivate=write([m.input,false]);arm(deactivate);
       step(write([m.input,true]),1,m.mode==='TON'?off:on,'输入接通');
     }
     if(m.mode==='TOF')step(deactivate,1,on,'输入断开');
     if(t>1)step(m.mode==='TP'?deactivate:{},t-1,m.mode==='TON'?off:on,'计时未结束');
     step(m.mode==='TP'&&t===1?deactivate:{},1,m.mode==='TON'?on:off,'定时到达');
     if(m.mode==='TON')step(deactivate,1,off,'断开复归');
     return t*dt+' ms 时 '+m.out+' 变为 '+(m.mode==='TON'?1:0);
   });
 }
 function rotation(b){
   const m=b.m,n=m.units.length,k=m.duty;
   test(b.name+' · 轮值与补位','发起两次需求，再撤销首台值班设备的可用信号。','首台依序轮换，跳过不可用设备，台数不足时提示。',(step,arm)=>{
     const status=(lead,omit=-1)=>{
       const ids=Array.from({length:n},(_,i)=>(lead+i)%n).filter(j=>j!==omit).slice(0,k);
       return [[m.shortage,ids.length<k],...m.units.map((u,i)=>[u.out,ids.includes(i)])];
     };
     const req=v=>write([m.demand,v],...m.units.map(u=>[u.available,true]));
     arm(req(false));
     step(req(true),1,status(0),'首次值班');
     step(req(false),1,[[m.shortage,false],...m.units.map(u=>[u.out,false])],'撤销需求');
     step(req(true),1,status(1),'再次值班');
     const avail=(fn)=>write([m.demand,true],...m.units.map((u,i)=>[u.available,fn(i)]));
     step(avail(i=>i!==1),1,status(1,1),'不可用时补位');
     step(avail(i=>i<k-1),1,[[m.shortage,true],...m.units.map((u,i)=>[u.out,i<k-1])],'台数不足');
     return (n>k?'已切换并补位':'全员值班，失去一台后无备用')+'，不足提示有效';
   });
 }
 function pid(b){
   const m=b.m;
   test(b.name+' · 手自动','先给手动值，再切换到自动并撤销调节许可。','手动输出受上下限约束，转自动第一拍保持，撤销许可后归零。',(step,arm)=>{
     const v=typeof m.manual==='number'?m.manual:m.min+(m.max-m.min)*0.6;
     const want=Math.min(Math.fround(m.max),Math.max(Math.fround(m.min),Math.fround(v)));
     const manual=typeof m.manual==='number'?[]:[[m.manual,v]];
     arm(write([m.enable,false],[m.auto,false]));
     const target=[[m.out,want],[m.error,false]];
     step(write([m.enable,true],[m.auto,false],...manual),1,target,'手动输出');
     step(write([m.enable,true],[m.auto,true]),1,target,'切换自动');
     step(write([m.enable,false]),1,[[m.out,0],[m.error,false]],'撤销调节');
     return m.out+' 从 '+fmt(want)+' 保持一拍后随许可撤销归零';
   });
 }
 const methods={logic,sequence,timer,rotation,pid};
 // One per control family first, then additional blocks within the global bound.
 const first=[...new Set(blocks.map(b=>b.kind))].map(k=>blocks.find(b=>b.kind===k));
 const ordered=[...first,...blocks.filter(b=>!first.includes(b))];
 let count=0;
 for(const b of ordered){
   if(cases.length>=cap-1)break;
   if(Object.hasOwn(methods,b.kind))methods[b.kind](b);
   else test(b.name,'此控制类型需单独复核。','请确认输入与预期输出。',()=>need(false,'尚未提供该模块的自动测试。'));
   count++;
 }
 if(count<ordered.length)test('其他模块','本次仅抽测部分模块。','请逐项核对其余功能。',()=>need(false,'另有 '+(ordered.length-count)+' 个模块未抽测。'));
 return {cases};
}
root.PLCChecks={run};
})(window);
