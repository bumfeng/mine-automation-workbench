/* Symbolic program synthesis. All model fields are data. No absolute address is generated. */
(function(root){
'use strict';
const types={timer:'定时',sequence:'顺控',rotation:'轮换',pid:'PID 调节',logic:'开关逻辑'};
const bad=msg=>{throw Error(msg)};
const ok=(cond,msg)=>{if(!cond)bad(msg)};
const list=(v,a,b,msg)=>{ok(Array.isArray(v)&&v.length>=a&&v.length<=b,msg);return v};
function shape(o,s){
 ok(o&&typeof o==='object'&&!Array.isArray(o),'缺少控制参数');
 const unknown=Object.keys(o).filter(k=>!s.split(' ').includes(k));
 ok(!unknown.length,'有未识别字段，不能忽略 '+unknown.join('、'));
}
const millis=(v,zero=false)=>ok(Number.isInteger(v)&&v>=(zero?0:1)&&v<=2147483647,'时间应为'+(zero?'非负':'正')+'整数毫秒，不能超过 TIME 范围');
const numeric=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e15;
function real(v){ok(numeric(v),'PID 参数应为有效数字');const v1=String(v);return /[.eE]/.test(v1)?v1:v1+'.0'}
const strip=s=>s.startsWith('!')?s.slice(1):s;
const flip=s=>s.startsWith('!')?s.slice(1):'!'+s;
const ordinal=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const defs={
 MA_Timer:{Permit:'Bool',Reset:'Bool',Signal:'Bool',Mode:'Int',Preset:'Time',Done:'Bool',Elapsed:'Time',Fault:'Bool'},
 MA_PID:{Permit:'Bool',Reset:'Bool',AutoMode:'Bool',Invert:'Bool',Setpoint:'Real',ProcessValue:'Real',ManualValue:'Real',Kp:'Real',Ki:'Real',Kd:'Real',SampleMs:'DInt',OutMin:'Real',OutMax:'Real',OutputValue:'Real',Fault:'Bool'}
};
function prepare(plan){
 const points=new Map(),stations=new Set(),drivers=new Map(),jobs=[],issues=[];
 for(const d of plan.devices){
   stations.add(d.station);
   for(const p of d.points)points.set(d.id+'.'+p.id,{...p,station:d.station,tag:d.id+'_'+p.id,device:d.name});
 }
 const automation=plan.automation??[];
 if(!Array.isArray(automation)||automation.length>100)bad('扩展逻辑应为数组，每份工程最多 100 个控制模块，请分工段导出。');
 const models=[...automation,...plan.rules.map((r,i)=>({...r,kind:'logic',name:'R'+(i+1)+' '+r.name}))];
 for(const [index,m] of models.entries()){
   const label=index<automation.length?'模块 '+(index+1):'网络 R'+(index-automation.length+1);
   try{
    const station=new Set(),write=new Set(),read=new Set();
    function ref(s,out=false,analog=false,neg=false){
      ok(typeof s==='string'&&s.length&&(neg||s[0]!=='!'),'缺少有效的'+(out?'输出':'输入')+'点位');
      const key=strip(s),pt=points.get(key);ok(pt,'找不到信号 '+key);
      station.add(pt.station);
      ok((out?analog?['AO']:['DO','M']:analog?['AI','AO']:['DI','M','DO']).includes(pt.io),key+' 的信号类别与用途不符');
      if(out){ok(!write.has(key),'同一输出被重复分配 '+key);write.add(key)}
      else read.add(key);
    }
    const si=s=>ref(s,false,false,true),so=s=>ref(s,true);
    const common='kind name req ';
    ok(m&&typeof m.name==='string'&&m.name.trim()&&m.name.length<95,'请填写简短模块名');
    if(index<automation.length){
      ok(Array.isArray(m.req)&&m.req.length&&m.req.every(n=>Number.isInteger(n)&&n>0&&n<=plan.requirements.length),'需要对应的原文序号 req');
    }
    switch(m.kind){
     case 'logic':
       ok(index>=automation.length,'开关组合请放在 rules 里');
       so(m.then);m.when.flat().forEach(si);break;
     case 'timer':
       shape(m,common+'mode input out ms');
       ok(['TON','TOF','TP'].includes(m.mode),'模式须为 TON、TOF 或 TP');si(m.input);so(m.out);millis(m.ms);break;
     case 'pid':
       shape(m,common+'enable auto sp pv manual out error kp ki kd sampleMs min max invert');
       si(m.enable);si(m.auto);ref(m.pv,false,true);ref(m.out,true,true);so(m.error);
       for(const v of [m.sp,m.manual])if(typeof v==='string')ref(v,false,true);else ok(numeric(v),'请指定设定值和手动值或实际信号');
       ok([m.kp,m.ki,m.kd].every(v=>numeric(v)&&v>=0)&&[m.kp,m.ki,m.kd].some(v=>v>0),'请补充非负 PID 系数，至少一项大于零');
       ok(numeric(m.min)&&numeric(m.max)&&Math.fround(m.min)<Math.fround(m.max),'输出范围必须下限小于上限');
       ok(typeof m.invert==='boolean','请确认 PID 调节方向');
       ok(Number.isInteger(m.sampleMs)&&m.sampleMs>=1&&m.sampleMs<=60000,'固定调用周期需要 1～60000 毫秒');break;
     case 'rotation':
       shape(m,common+'demand units duty switchMs shortage');
       si(m.demand);so(m.shortage);millis(m.switchMs,true);
       list(m.units,2,32,'轮换组需包含 2～32 台设备').forEach(u=>{shape(u,'available out');si(u.available);so(u.out)});
       ok(Number.isInteger(m.duty)&&m.duty>=1&&m.duty<=m.units.length,'运行台数必须在设备数量范围内');break;
     case 'sequence':{
       shape(m,common+'start stop fault done trip steps holdLast timedFromEntry');
       for(const k of ['holdLast','timedFromEntry'])if(k in m)ok(typeof m[k]==='boolean','顺控选项应为布尔值');
       si(m.start);si(m.stop);si(m.fault);so(m.done);so(m.trip);
       const commands=new Set();
       list(m.steps,2,32,'顺控需有 2～32 个步骤').forEach((s,i)=>{
        shape(s,'name outputs advance holdMs timeoutMs jumpIf jumpTo');
        ok(typeof s.name==='string'&&s.name.trim()&&s.name.length<95,'请填写第 '+(i+1)+' 步名称');
        list(s.outputs,0,64,'每一步都要列出完整的动作，空步填 []').forEach(v=>commands.add(v));
        if(s.advance)si(s.advance);
        millis(s.holdMs,true);millis(s.timeoutMs,true);
        if(m.holdLast&&i===m.steps.length-1)ok(!s.advance&&!s.holdMs&&!s.timeoutMs&&!s.jumpIf&&!s.jumpTo,'保持末步不使用跳转或计时');
        else ok(s.advance||s.holdMs>0,'第 '+(i+1)+' 步应有反馈信号或正延时');
        ok(s.timeoutMs===0||s.timeoutMs>s.holdMs,'第 '+(i+1)+' 步超时时间须大于确认延时');
        if(s.jumpIf!=null||s.jumpTo!=null){
         ok(!m.timedFromEntry&&!m.holdLast,'从进入步开始计时或末步保持时不支持跳步');si(s.jumpIf);ok(Number.isInteger(s.jumpTo)&&s.jumpTo>0&&s.jumpTo<=m.steps.length&&s.jumpTo!==i+1,'跳步目标不合法');
        }
       });commands.forEach(so);break
     }
     default:bad('仅支持 sequence、timer、rotation 与 pid，其他控制要单独建模。')
    }
    ok(station.size===1,'不允许跨站直接引用，请先完成站间信号映射。');
    ok(![...read].some(k=>write.has(k)),'不允许同一模块把自己的输出当反馈，需独立输入');
    for(const r of write)ok(!drivers.has(r),'输出 '+r+' 已有其他逻辑写入');
    const job={m,label,station:[...station][0],read,write,index};
    jobs.push(job);for(const r of write)drivers.set(r,job);
   }catch(e){issues.push(label+' · '+e.message)}
 }
 if(issues.length)bad(issues.join('；'));
 const sorted=[],pending=new Set(jobs);
 for(const j of jobs)for(const k of j.read)if(!drivers.has(k)&&['DO','AO'].includes(points.get(k).io))bad('输出信号 '+k+' 缺少驱动，请改用真实反馈信号。');
 while(pending.size){
   const last=pending.size;
   for(const j of pending)if([...j.read].every(r=>!pending.has(drivers.get(r)))){sorted.push(j);pending.delete(j)}
   ok(pending.size<last,'模块之间存在循环依赖，请使用设备反馈，避免互相驱动。');
 }
 return {points,stations:[...stations],jobs:sorted,drivers};
}
function compile(plan,station){
 const layout=prepare(plan);
 const seq=layout.stations.indexOf(station);
 ok(seq>=0&&!/^(待确认|未知|未定|未指定|待定|TBD|unknown|\?+)$/i.test(station),'请确认 PLC 分站后再生成程序。');
 const jobs=layout.jobs.filter(j=>j.station===station);
 ok(jobs.length,'本站尚无可生成的控制逻辑。请补充需求、触发信号和动作，或编辑控制模块。');
 const fb={name:'MA_Station_'+(seq+1),version:'V18',number:800+seq,inputs:{MasterPermit:'Bool',ResetReq:'Bool'},outputs:{LogicReady:'Bool'},statics:{},defaults:{},nets:[]};
 const vars=Object.create(null),used=new Set(),ports=[],blocks=[],timerErrs=[],notes=[];
 const pidCycles=[...new Set(jobs.filter(j=>j.m.kind==='pid').map(j=>j.m.sampleMs))];
 ok(pidCycles.length<=1,'同一站的 PID 需使用同一固定周期，其他周期请单独生成调用块。');
 let counter=0;
 for(const [k,v] of layout.points){
   if(v.station!==station)continue;
   const written=layout.drivers.has(k);
   if(!written&&!jobs.some(j=>j.read.has(k)))continue;
   const tag=(written?'Y_':'X_')+(++counter)+'_'+v.tag.slice(0,33);
   const type=['AI','AO'].includes(v.io)?'Real':'Bool';
   vars[k]=tag;
   (written?fb.outputs:fb.inputs)[tag]=type;
   ports.push({ref:k,tag,name:v.device+' · '+v.name,io:v.io,type,side:written?'输出':'输入',unit:v.unit});
   if(v.io==='M'&&!written)notes.push(k+' 作为外部逻辑输入，需由调用方提供。');
 }
 let prefix='';let title='';
 function variable(id,t='Bool',val){
   fb.statics[id]=t;if(val!==undefined)fb.defaults[id]=String(val);return id
 }
 const temp=(tag,t,val)=>variable(prefix+tag,t,val);
 const sym=s=>(s[0]==='!'?'!':'')+vars[strip(s)];
 const rung=(desc,out,when)=>{
   if(!fb.outputs[out]&&!fb.statics[out])variable(out);
   fb.nets.push({title:(title+desc).slice(0,130),out,when});
   return out;
 };
 const AND=(id,...terms)=>rung(id,prefix+id,[terms]);
 function invoke(name,id,inputs,outputs,desc){
   used.add(name);
   const instance=temp('Inst_'+id,'"'+name+'"');
   fb.nets.push({title:(title+desc).slice(0,130),call:{name,instance,inputs,outputs,types:defs[name]}});
 }
 const run='LogicReady',reset='ResetReq';
 rung('复位确认后使能，失去许可后必须再次复位','MA_Armed',[['MasterPermit',reset],['MasterPermit','MA_Armed']]);
 rung('复位期间禁止运行',run,[['MA_Armed','MasterPermit','!ResetReq']]);
 const hold=(id,test,ms,mode='TON',target='',gate=run)=>{
    const trig=Array.isArray(test)?AND(id+'_IN',...test):test;
    const done=target||temp(id+'_Done');
    const err=temp(id+'_Err');timerErrs.push(err);
    invoke('MA_Timer',id,{Permit:gate,Reset:reset,Signal:trig,Mode:temp(id+'_Mode','Int',['TON','TOF','TP','周期'].indexOf(mode)),Preset:temp(id+'_PT','Time','T#'+ms+'ms')},{Done:done,Elapsed:temp(id+'_ET','Time'),Fault:err},mode+' '+ms+' ms · '+id);
    return done;
 };
 for(const {m,index,label} of jobs){
   prefix='B'+(index+1)+'_';title=m.name+' · ';
   const start=fb.nets.length;
   const id=x=>prefix+x;
   switch(m.kind){
    case 'logic':
      rung('条件输出',vars[m.then],m.when.map(b=>[run,...b.map(sym)]));break;
    case 'timer':
      hold('T1',[sym(m.input)],m.ms,m.mode,vars[m.out]);break;
    case 'pid':{
      const en=AND('Enabled',run,sym(m.enable)),auto=AND('AutoSel',sym(m.auto));
      const r=(key,v)=>typeof v==='string'?sym(v):temp(key,'Real',real(v));
      invoke('MA_PID','PID',{Permit:en,Reset:reset,AutoMode:auto,Invert:temp('Inv','Bool',m.invert?'true':'false'),
       Setpoint:r('SP',m.sp),ProcessValue:sym(m.pv),ManualValue:r('Manual',m.manual),
       Kp:r('Kp',m.kp),Ki:r('Ki',m.ki),Kd:r('Kd',m.kd),SampleMs:temp('Period','DInt',m.sampleMs),OutMin:r('Lo',m.min),OutMax:r('Hi',m.max)},
       {OutputValue:vars[m.out],Fault:vars[m.error]},'离散调节 · 固定周期 '+m.sampleMs+' ms');
      break
    }
    case 'sequence':{
     const steps=m.steps,n=steps.length;
     const active=steps.map((_,i)=>temp('Step'+(i+1)));
     const stop=sym(m.stop),fault=sym(m.fault),st=sym(m.start);
     const trip=vars[m.trip],done=vars[m.done];
     const busy=rung('运行状态快照',id('Busy'),active.map(a=>[a]));
     const go=AND('NewStart',run,st,id('LowSeen'),flip(stop),flip(fault),'!'+busy,'!'+trip);
     rung('启动信号须先释放',id('LowSeen'),[[run,flip(st),flip(stop),flip(fault),'!'+trip]]);
     const incoming=Array.from({length:n+1},()=>[]);incoming[0].push([go]);const alarms=[[trip],[run,fault]];
     const acts=new Map();
     steps.forEach((s,i)=>{
       const key='S'+(i+1),a=active[i];
       const entry=m.timedFromEntry&&!s.advance&&s.holdMs?rung('进入或保持步骤 '+(i+1),id(key+'Active'),[[a],...incoming[i]]):a;
       const conditions=[entry,run,flip(stop)];if(s.advance)conditions.push(sym(s.advance));
       if(m.holdLast&&i===n-1)incoming[i].push([a]);
       else {
       const ready=s.holdMs?hold(key+'Confirm',conditions,s.holdMs):AND(key+'Ready',...conditions);
       if(s.timeoutMs)alarms.push([hold(key+'Guard',[a,run,flip(stop)],s.timeoutMs)]);
       const advance=AND(key+'Move',a,ready);
       incoming[i].push([a,'!'+advance]);
       if(s.jumpIf){incoming[s.jumpTo-1].push([advance,sym(s.jumpIf)]);incoming[i+1].push([advance,flip(sym(s.jumpIf))])}
       else incoming[i+1].push([advance]);
       }
       for(const out of new Set(s.outputs)){
         if(!acts.has(out))acts.set(out,[]);
         acts.get(out).push([a]);
       }
     });
     rung('故障与步超时锁存，复位优先',trip,alarms.map(b=>['!ResetReq',...b]));
     const pass=AND('StepPermit',run,flip(stop),'!'+trip);
     if(m.holdLast)incoming[n].push([id('Next'+n),flip(active[n-1])]);
     const next=incoming.map((branches,i)=>rung(i===n?(m.holdLast?'到达末步脉冲':'完成脉冲'):'下一步 · '+steps[i].name,i===n?done:id('Next'+(i+1)),branches.map(b=>[pass,...b])));
     active.forEach((a,i)=>rung('提交步骤 '+(i+1)+' · '+steps[i].name,a,[[next[i]]]));
     for(const [k,rows] of acts)rung('当前步骤动作 '+k,vars[k],rows.map(b=>[pass,...b]));
     if(m.holdLast)notes.push(m.name+' 进入末步时完成标志亮一拍，末步保持到停止、故障或失去许可。');
     if(m.timedFromEntry)notes.push(m.name+' 无反馈的纯延时步在发出该步请求时开始计时。');
     notes.push(m.name+' 每拍最多转移一步。停机或故障清除步骤，步超时优先于同时到达的反馈。完成信号维持一个扫描周期。');
     break
    }
    case 'rotation':{
      const n=m.units.length, all=m.units.map((_,i)=>i),sig=sym(m.demand);
      const arm=rung('复位后需先无需求',id('Release'),[[run,flip(sig)],[run,id('Release')]]);
      const req=AND('Need',run,sig,arm);
      const was=temp('PrevNeed');
      let tick;
      if(m.switchMs)tick=hold('Period',[req],m.switchMs,'周期');
      const shift=rung('新一轮',id('Change'),[[req,'!'+was],...(tick?[[req,tick]]:[])]);
      const pos=all.map(i=>temp('Pos'+(i+1)));
      const first=AND('First',...pos.map(flip));
      const order=all.map(i=>rung('起始位 '+(i+1),id('Order'+(i+1)),
       [[pos[i],'!'+shift],[pos[(i+n-1)%n],shift],...(i===0?[[first]]:[])]));
      const chosen=[],heads=[];let count=[];
      for(const j of all){
       const av=rung('候选 '+(j+1)+' 可用',id('OK'+j),all.map(i=>[order[i],sym(m.units[(i+j)%n].available)]));
       const pick=AND('Pick'+j,req,av,...(count[m.duty-1]?['!'+count[m.duty-1]]:[]));chosen.push(pick);
       heads.push(AND('Lead'+j,pick,...(count.length?['!'+count[0]]:[])));
       const prev=count;
       count=ordinal(Math.min(j+1,m.duty),k=>rung('已选至少 '+(k+1)+' 台',id('N'+j+'_'+k),[...(prev[k]?[[prev[k]]]:[]),k?[pick,prev[k-1]]:[pick]]));
      }
      const any=count[0];
      all.forEach(i=>{
        rung('设备请求 '+m.units[i].out,vars[m.units[i].out],all.map(j=>[order[(i-j+n)%n],chosen[j]]));
        rung('记忆首台 '+(i+1),pos[i],[[run,'!'+any,pos[i]],...all.map(j=>[order[(i-j+n)%n],heads[j]])]);
      });
      rung('可用数量不足',vars[m.shortage],[[req,'!'+count[m.duty-1]]]);
      rung('上拍需求',was,[[req]]);
      notes.push(m.name+' 按上一次首台的下一台开始选择，跳过不可用设备。可用数量不足时只请求可用设备并告警，需求保持时可自动补位。轮换只输出选择请求，不含实际切换时的阀序或启停间隔。');
      break
    }
   }
   blocks.push({index,label,name:m.name,kind:m.kind,first:start+1,last:fb.nets.length,req:m.req||[]});
 }
 if(timerErrs.length){
   title='';fb.outputs.TimerFault='Bool';
   const levels=[];
   for(let i=0;i<timerErrs.length;i+=24)levels.push(rung('定时状态检查','MA_Check'+i,timerErrs.slice(i,i+24).map(v=>[v])));
   rung('定时器参数报警','TimerFault',levels.map(v=>[v]));
 }
 ok(fb.nets.length<=2000,'单块网络过多，请按工段拆分控制站。');
 return {fb,ports,blocks,station,used:[...used],sampleMs:pidCycles[0]||0,notes};
}
function scan(spec,prev={},signals={},dtMs=spec.sampleMs||100,trace){
 const {fb}=spec;
 const v={};for(const [k,t] of Object.entries({...fb.inputs,...fb.outputs,...fb.statics})){
    if(t[0]==='"')continue;
    const val=fb.defaults[k];
    v[k]=prev.mem?.[k]??(t==='Bool'?val==='true':t==='Time'?Number((val||'T#0ms').slice(2,-2)):Number(val||0));
 }
 for(const key of Object.keys(fb.inputs))v[key]=signals[key]??(fb.inputs[key]==='Bool'?false:0);
 const store={};
 for(const net of fb.nets){
   if(trace)trace.push(net.call?null:net.when.map(row=>row.map(t=>!!v[strip(t)])));
   if(!net.call){v[net.out]=net.when.some(b=>b.every(t=>t.startsWith('!')?!v[t.slice(1)]:!!v[t]));continue}
   const c=net.call,w=Object.fromEntries(Object.entries(c.inputs).map(([k,t])=>[k,v[t]]));
   const step=c.name==='MA_PID'?root.MineHelpers.simulatePID:root.MineHelpers.simulateTimer;
   const out=step(prev.store?.[c.instance]||{},w,dtMs);
   store[c.instance]=out;
   for(const [k,t] of Object.entries(c.outputs))v[t]=out[k];
 }
 return {mem:v,store};
}
function gaps(plan,blocks){
 const results=[];
 for(const r of plan.requirements){
   const linked=blocks.filter(b=>b.req.includes(r.index)||(b.kind==='logic'&&r.refs.includes(b.label.replace('网络 ',''))));
   if(!linked.length){results.push({...r,reason:'本站无关联网络'});continue}
   const has=k=>linked.some(b=>b.kind===k);
   const v=r.original||'', missing=[];
   if(/PID|比例积分/i.test(v)&&!has('pid'))missing.push('PID');
   if(/轮换|轮值|轮流|轮替/.test(v)&&!has('rotation'))missing.push('轮换');
   if(/顺控|顺序控制|跳步|顺序启/.test(v)&&!has('sequence'))missing.push('顺控');
   if(/延时|定时|脉冲|\b(?:TON|TOF|TP)\b/i.test(v)&&!has('timer')&&!linked.some(b=>{
      const m=plan.automation?.[b.index];return b.kind==='sequence'&&m?.steps.some(s=>s.holdMs||s.timeoutMs)||b.kind==='rotation'&&m?.switchMs;
   }))missing.push('定时');
   if(missing.length)results.push({...r,reason:'原文提及'+missing.join('、')+'，本站未找到对应模块，请复核'});
 }
 return results;
}
function files(spec,plan){
 const {fb,station,ports,blocks,sampleMs,notes}=spec;
 const out={...root.MineTool.files('V18')};
 const csv=rows=>root.Pack.csv(rows);
 out['lad/'+fb.name+'.xml']=root.TiaXml.fb(fb);
 const sources=root.MineHelpers.sources();
 for(const name of spec.used){
   const file=name+'.scl';ok(sources[file],'缺少配套源文件 '+file);out['source/'+file]=sources[file];
 }
 out['接口对照.csv']=csv([['功能块形参','方向','类型','原始点位','名称','信号类型','单位'],['MasterPermit','输入','Bool','','总许可'],['ResetReq','输入','Bool','','复位请求'],['LogicReady','输出','Bool','','逻辑使能'],...(fb.outputs.TimerFault?[['TimerFault','输出','Bool','','定时器故障']]:[]),...ports.map(p=>[p.tag,p.side,p.type,p.ref,p.name,p.io,p.unit])]);
 out['网络索引.csv']=csv([['序号','说明','线圈或块实例','布尔式或调用名'],...fb.nets.map((x,i)=>[i+1,x.title,x.out||x.call.instance,x.call?.name||x.when.map(b=>'('+b.join(' AND ')+')').join(' OR ')])]);
 const pending=gaps(plan,blocks);
 out['需复核的映射.csv']=csv([['序号','原文','程序核对提示'],...pending.map(r=>[r.index,r.original,r.reason])]);
 out['需求与网络.csv']=csv([['序号','需求','对应网络','核对说明'],...plan.requirements.map(r=>[r.index,r.original,blocks.filter(b=>b.req.includes(r.index)||b.kind==='logic'&&r.refs.includes('R'+b.label.split('R')[1])).map(b=>b.first+'—'+b.last).join('、')||'未对应本站控制模块',r.detail])]);
 out['参数清单.csv']=csv([['块内参数','类型','初始值'],...Object.entries(fb.defaults).map(([k,v])=>[k,fb.statics[k],v])]);
 out['程序模型.json']=JSON.stringify({station,blocks,fb},null,2);
 out['请先阅读.txt']='\ufeff'+[
 plan.title+' / '+station+' / TIA Portal V18 / '+fb.name+' (FB'+fb.number+')',
 '只供独立空白测试工程。程序未在博途编译，未经过现场验收。不要直接导入生产工程或下载到现场 PLC。此包只导出上面标注的一个站。',
 '先按离线导入说明在副本生成配套 SCL 功能块，再导入 lad 目录的 LAD 功能块。先查看编译报告。手工运行本块需要在测试项目中建立独立实例 DB。',
 sampleMs?'请在 '+sampleMs+' ms 固定周期中断 OB 内每周期无条件调用本 FB 一次。SampleMs 是算法参数，不能设定 OB 周期。':'在离线测试程序循环中，每扫描周期无条件调用一次。',
 '导入与编译不会自动创建调用 OB 或绑定物理点。依据接口对照表连接独立模拟量和开关值。MasterPermit 与 ResetReq 默认为假。仿真初始时先给许可，复位一次后释放，再给启动沿。失去许可需重新复位。总许可不能替代安全回路。',
 '此程序生成的是请求和调节值。复位后保持高电平的独立开关逻辑、定时器或 PID 许可可能重新生效。需自行复核断线、失效状态、停机策略、外部联锁、重启、反馈与单位。未提供这些功能时不应假定它们存在。',
 '各参数在新实例 DB 使用块静态变量初始值，需逐项核实。确认目标 CPU 容量、定时范围、编译诊断、各状态转移与设备响应。',
 'MA_PID 为离散位置式算法，非厂商 PID_Compact。Ki 按秒积分、Kd 按秒微分。若含 PID，先检查采样、量程、方向、上下限和手动输出，禁止直接沿用演示值。',...notes,
 '项目待确认事项',...plan.questions,...pending.map(r=>'第 '+r.index+' 条 · '+r.reason),
 '定时动作只在扫描时更新，实际生效时间有扫描周期误差。除标注从发令开始的纯延时步外，步骤确认和超时从进入步骤后的第一次扫描开始计时。每个周期内最多一次轮换。',
 '未映射需求和其他站的内容见需求与网络.csv。若该行没有网络，不能按已实现处理。'
 ].join('\r\n\r\n');
 return out;
}
root.MinePLC={prepare,compile,scan,files,types,gaps};
})(window);
