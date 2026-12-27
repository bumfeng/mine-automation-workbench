'use strict';
icons.nextScan='M5 5l10 7L5 19z M19 5v14';
const Studio=(()=>{
 const localKey='mine-auto.open.v3';
 const fmt='MineOpen3', panelNames=['需求核对','设备图','I/O 点表','开关逻辑','文字分析','梯形图','逻辑表','验证结果'], icons=['list','chip','table','ladder','file','ladder','list','check'];
 const samples=window.OpenSamples;
 let doc,previous,selected=0,filter='全部',search='',pump=false,voice;
 const blank=()=>({format:fmt,source:'空白工程',input:'',plan:{title:'新建工程',process:'',devices:[],rules:[],requirements:[],questions:[]}});
 const input=()=>$('gInput').value.trim();
 const secret=s=>/\bsk-[a-zA-Z0-9._-]{14,}/.test(s)||mineModel.containsKey(s);
 const protect=s=>{if(secret(s))throw Error('内容疑似含有密钥，请移除后再操作。')};
 function normalize(raw,text){
   protect(JSON.stringify([raw,text]));
   if(!text||typeof text!=='string'||text.length>12000||!OpenLogic.split(text).length)throw Error('请提供 1 至 12000 字工程需求。');
   const x=OpenLogic.normalize(raw,text);
   const names=new Set();
   for(const d of x.devices)for(const pt of d.points){
     const tag=(d.id+'_'+pt.id).toLowerCase();
     if(names.has(tag))throw Error('有变量名重复，请修改位号。'+tag);
     names.add(tag);
   }
   return x;
 }
 const build=(obj,text,source)=>({format:fmt,source,input:text,plan:normalize(obj,text)});
 const example=i=>build(samples[i].plan,samples[i].input,'本机示例 · '+samples[i].label);
 function setDoc(next,sel=5){
   cancelDraft();
   stopLab();spec=null;if(doc)previous={doc,text:$('gInput').value,selected,voice};
   doc=next;voice=next.voice;selected=sel;filter='全部';search='';
   $('gInput').value=next.input;
   if($('modal').open)closeBox();
   display();
 }
 function back(){
   if(!previous)return;
   cancelDraft();
   ({doc,selected,voice}=previous);$('gInput').value=previous.text;previous=null;display();say('已恢复上一步');
 }
 const clicks=(label,action,i='',cls='small')=>btn('g:'+action,label,i,cls);
 const noData=msg=>'<p class="gEmpty">'+esc(msg)+'</p>';
 function sync(){
   const s=input(),diff=s!==doc.input;
   $('draftReview').hidden=diff||!doc.input||doc.source.startsWith('本机示例');if(diff&&running){stopLab();refresh()}
   $('gSize').textContent=$('gInput').value.length+' / 12000';
   $('gLines').textContent=OpenLogic.split(s).length+' 条需求';
   $('gRecover').hidden=!diff||!doc.input;
   $('gChanged').hidden=!diff||!doc.input||selected===4;
   $('gUndo').disabled=!previous;
   $('gWaitInfo').textContent='自由分析返回文字，生成工程可导出博途 LAD。等待上限 '+mineModel.limit()/60+' 分钟，发送前可调整。';
   [...$('gExamples').children].forEach((el,i)=>el.classList.toggle('chosen',!diff&&doc.source.startsWith('本机示例')&&samples[i].input===s));
 }
 function switchMode(legacy){
   cancelDraft();
   stopLab();pump=legacy;
   document.body.classList.toggle('gOpen',!pump);document.body.classList.remove('bigSim');
   $('gOpen').setAttribute('aria-pressed',String(!pump));$('gPump').setAttribute('aria-pressed',String(pump));
   $('gModeHint').textContent=pump?'独立泵模板与三维仿真':(location.protocol==='file:'?'离线版 V5.1 · 本机仿真':'通用版 V5.1 · 本机仿真');
   $('gFolder').hidden=pump;
   const head=document.querySelector('body>header');
   head.querySelector('button.teal').dataset.a=pump?'export':'g:export';
   head.querySelector('button[data-a="import"],button[data-a="g:import"]').dataset.a=pump?'import':'g:import';
   if(pump){
     if(!$('plant').getAttribute('src'))openView(useLight());
     render();
   }else display();
   window.scrollTo({top:0});
 }
  let focusPin='',station='',spec=null,memState={},tape=[],events=[],ticks=0,cycle=100,signals={},running=0,rate=1,records=[],links={},trace=[],reason='',diagnostics=[],checklist=[],preview=false,viewStart=2,zoom=1,watch=[],hasRun=false,explicit=0;
 const num=v=>typeof v==='boolean'?String(+v):Number.isFinite(v)?String(+v.toFixed(4)):'—';
 const cr=(label,op,icon='',cls='slim',extra='')=>'<button class="'+cls+'" data-lab="'+op+'" '+extra+'>'+(icon?ic(icon):'')+label+'</button>';
 const empty=s=>'<div class="quiet">'+esc(s)+'</div>';
 const timeLabel=()=>((ticks*cycle/1000).toFixed(cycle%100?3:1))+' s';
 const localPort=p=>p.name.split(' · ').pop();
 const showName=tag=>links[tag]?localPort(links[tag]):({MasterPermit:'总许可',LogicReady:'逻辑使能',ResetReq:'复位请求',TimerFault:'定时器异常',MA_Armed:'复位已确认'}[tag]||tag);
 const signame=tag=>links[tag]?.ref||tag;
 const outputs=()=>spec.ports.filter(p=>p.side==='输出');
 const inputs=()=>spec.ports.filter(p=>p.side==='输入');
 const getVal=k=>memState.mem?.[k]??0;
 function updateLab(){
  stopLab();focusPin='';spec=null;reason='';preview=false;tape=[];events=[];ticks=0;signals={};memState={};links={};trace=[];checklist=[];records=[];diagnostics=[];watch=[];explicit=0;
  const x=doc.plan, stations=[...new Set(x.devices.map(d=>d.station))];
  if(!stations.includes(station))station=stations[0]||'';
  try{
   if(doc.input){
    spec=MinePLC.compile(x,station);cycle=spec.sampleMs||100;
    links=Object.fromEntries(spec.ports.map(p=>[p.tag,p]));
    diagnostics=MinePLC.gaps(x,spec.blocks);
    viewStart=Math.min(2,spec.fb.nets.length-1);
    signals={MasterPermit:true};initialize();
    if(doc.source.startsWith('本机示例')&&doc.input===samples[0].input){
     preview=true;
     const tag=ref=>spec.ports.find(p=>p.ref===ref).tag;
     for(let t=0;t<41;t++){
      if(t===5)signals[tag('Belt.Run')]=true;
      if(t===15)signals[tag('Feed.Req')]=true;
      if(t===24)signals[tag('Belt.Drift')]=true;
      if(t===30){signals[tag('Belt.Drift')]=false;signals[tag('Feed.Req')]=false}
      if(t===34)signals[tag('Feed.Req')]=true;
      advance()
     }
    }
    const initial=[...outputs().filter(p=>p.io==='DO'||p.io==='AO'),...outputs().filter(p=>p.io==='M')];
    watch=[...inputs().slice(0,2),...initial.slice(0,2)].map(p=>p.tag);
   }
  }catch(e){reason=e.message;spec=null}
  $('gSummary').innerHTML='<div class="projectLabel">'+ic('chip')+'<h1>'+esc(x.title)+'</h1><span class="origin">'+esc(doc.source.split(' · ')[0])+'</span></div><div class="projectOps"><button class="mobileNav slim" data-lab="quick">打开仿真器</button>'+(stations.length?'<select aria-label="选择 PLC" id="stationSel">'+stations.map(s=>'<option '+(station===s?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select>':'')+
    (spec?'<span class="countNet">'+spec.fb.nets.length+' 个网络</span>':'')+
    (doc.input?clicks('程序参数','params','gear','slim')+clicks('导出博途包','plc','download','ladExport'):'')+'</div>';
  if($('stationSel'))$('stationSel').onchange=e=>{station=e.target.value;display()};
  paintSim();
 }
 function display(){
   updateLab()
   if(spec&&!doc.source.startsWith('本机示例')){try{checklist=checks()}catch{}}
   showPanel(selected);guide()
 }
 function initialize(){
  signals={MasterPermit:true,ResetReq:false};
  memState=MinePLC.scan(spec,{},{...signals,ResetReq:true},cycle);
  ticks=0;tape=[];events=[];preview=false;hasRun=false;trace=[];
  memState=MinePLC.scan(spec,memState,signals,cycle,trace);
  records=Object.keys(spec.fb.outputs).map(k=>[k,getVal(k)]);
  record();
 }
 function record(){
   tape.push({t:ticks,v:Object.fromEntries(spec.ports.map(p=>[p.tag,Number(getVal(p.tag))]))});
   if(tape.length>98)tape.shift();
 }
 function advance(){
  trace=[];const old=memState.mem||{};
  memState=MinePLC.scan(spec,memState,signals,cycle,trace);ticks++;record();
  for(const key of Object.keys(spec.fb.outputs))if(old[key]!==getVal(key)){
   events.unshift({when:timeLabel(),tag:key,val:getVal(key)});if(events.length>80)events.pop()
  }
 }
 function stopLab(){
   if(running)clearInterval(running);running=0;
   if($('toggleRun')){$('toggleRun').innerHTML=ic('play')+'运行';$('toggleRun').classList.remove('paused')}
 }
 function startLab(){
  if(!spec)return;
  if(input()!==doc.input)throw Error('需求已变动。请先重新生成，或还原原文再仿真。');
  if(running){stopLab();refresh();return}
  hasRun=true;preview=false;
  let due=0,prev=performance.now();
  const frame=()=>{
   if(document.hidden||$('modal').open||!spec||pump||input()!==doc.input){stopLab();refresh();return}
   const now=performance.now();due+=Math.min(300,now-prev)*rate;prev=now;
   const n=Math.min(Math.max(1,Math.floor(480/spec.fb.nets.length)),Math.floor(due/cycle));
   if(n>0){due%=cycle;for(let i=0;i<n;i++)advance();refresh()}
  };
  running=setInterval(frame,Math.max(50,Math.min(160,cycle/rate)));
  $('toggleRun').innerHTML='<span aria-hidden="true" class="pauseIcon">Ⅱ</span>暂停';$('toggleRun').classList.add('paused');refresh();
 }
 function paintSim(){
   const host=$('simulator');
   host.innerHTML='<div class="vh"><h2>'+ic('wave')+'仿真器</h2><span id="statusLive"></span><button class="slim mobileNav" data-lab="return">看梯形图</button></div>';
   if(!spec){host.innerHTML+=empty(doc.input?'待上方动作条件确定后，将自动启用模拟开关。':'输入一句话即可开始，例如“三台风机顺序启动”。');return}
   const signal=p=>'<div class="signal"><div><b>'+esc(localPort(p))+'</b><code>'+esc(p.ref)+'</code></div>'+
    (p.side==='输入'?(p.type==='Bool'?'<button data-lab="in:'+p.tag+'" role="switch" aria-label="'+esc(p.name)+'" id="f'+p.tag+'" aria-checked="false"><i></i></button>':'<input id="f'+p.tag+'" aria-label="'+esc(p.name)+'" type="number" data-real="'+p.tag+'" step="any" value="0">'):
    '<button class="lamp" title="查看对应网络" data-lab="inspect:'+p.tag+'" id="f'+p.tag+'" aria-label="查看'+esc(p.name)+'"></button>')+'</div>';
   host.innerHTML+='<div class="panelSpace"><div class="transport">'+cr('运行','run','play','teal','id="toggleRun"')+cr('单步','step','nextScan','normal')+cr('复位','reset','undo','normal')+'</div>'+
   '<div class="stime"><span id="clock"></span><select id="rate" aria-label="仿真速度">'+[0.5,1,2,5,10].map(r=>'<option '+(r===rate?'selected':'')+' value="'+r+'">'+r+'×</option>').join('')+'</select></div></div>'+
   '<div class="ioScroll"><div class="ioCap"><b>模拟输入</b><span>改值即扫描</span></div>'+inputs().map(signal).join('')+
   '<div class="ioCap"><b>实时输出</b><span>点数值看原因</span></div>'+outputs().map(signal).join('')+
   '<div class="ioCap"><b>控制许可</b>'+cr('撤销许可','permit','','slim','id="permitButton"')+'</div><div class="micro" id="permitText"></div></div>'+
   '<div class="verifyBar">'+cr('验证程序','test','check','verify')+cr('运行记录','events','list','normal')+'</div>';
   $('rate').onchange=e=>{rate=Number(e.target.value)};
   for(const el of host.querySelectorAll('[data-real]'))el.onchange=()=>{const v=el.valueAsNumber;if(!Number.isFinite(v)||Math.abs(v)>1e15){say('请输入有效数值。');el.value=signals[el.dataset.real]||0;return}changeValue(el.dataset.real,v)};
   refresh(true);
 }
 function changeValue(k,v){
  if(!spec)return;
  if(input()!==doc.input){say('当前显示上次程序，请先还原需求或重新生成。');refresh(true);return}
  preview=false;hasRun=true;signals[k]=v;advance();refresh()
 }
 function refresh(full=false){
  if(!spec||!$('statusLive')||!$('clock'))return;
  $('clock').textContent=timeLabel()+' · 每拍 '+cycle+' ms';
  $('statusLive').className=running?'on':'';
  $('statusLive').textContent=running?'仿真中':preview?'示例暂停':!getVal('LogicReady')?'未使能':hasRun?'已暂停':'已就绪';
  $('permitButton').textContent=getVal('LogicReady')?'撤销许可':'恢复并复位';
  $('permitText').textContent=getVal('LogicReady')?'总许可有效，复位会清零全部输入。':'输出已撤销，重新复位后方可运行。';
  for(const p of spec.ports){
   const el=$('f'+p.tag);if(!el)continue;
   const val=getVal(p.tag);
   if(p.side==='输入'){
    if(p.type==='Bool')el.setAttribute('aria-checked',String(!!signals[p.tag]));
    else if(full)el.value=signals[p.tag]||0;
   }else{
    el.className='lamp'+(val?(/报警|故障|异常|不足|超时/.test(p.name)?' bad':' lit'):'');
    el.innerHTML='<i></i>'+num(val);
   }
  }
  if($('diagramRows')){drawRows();miniPins()}
  if($('traceLines'))chart();
  if($('liveLog'))logView();
  if($('ioTable'))for(const el of $('ioTable').querySelectorAll('[data-monitor]'))el.textContent=num(getVal(el.dataset.monitor))
 }
 function programTab(){
  const view=$('gView');
  if(!spec){view.innerHTML='<div class="noLogic"><h2>'+ic('list')+' 已整理需求，等待补充条件</h2>'+empty(doc.plan.questions[0]||reason||'可以直接用中文描述希望设备何时动作。')+clicks('修改要求','revise','edit')+clicks('重新分析','make','spark')+'</div>';return}
  const fb=spec.fb;
  const missing=diagnostics.length+doc.plan.questions.length;
  view.innerHTML=(missing?'<details class="notice"><summary>'+missing+' 项需复核，仿真只覆盖已生成的网络</summary>'+diagnostics.map(r=>'<p>'+r.index+' · '+esc(r.original)+'　'+esc(r.reason)+'</p>').join('')+doc.plan.questions.map(q=>'<p>'+esc(q)+'</p>').join('')+'</details>':'')+
   '<div class="ladbar"><select id="netSelect" aria-label="选择网络">'+fb.nets.map((n,i)=>'<option value="'+i+'" '+(i===viewStart?'selected':'')+'>NW '+(i+1)+'　'+esc(n.title)+'</option>').join('')+'</select><span class="linekey">导通</span><div class="spacer"></div>'+cr('−','minus','','z','aria-label="缩小"')+'<span id="zoomText">'+Math.round(zoom*100)+'%</span>'+cr('＋','plus','','z','aria-label="放大"')+'</div>'+
   '<div id="mobPins"></div><div id="breakReason" hidden></div><div id="diagramRows"></div><div class="pager"><span>FB'+fb.number+' · LAD</span>'+cr('上一组','prevGroup','','slim','id="prevGroup"')+'<span id="rangeNet"></span>'+cr('下一组','nextGroup','','slim','id="nextGroup"')+'</div>'+
   '<section class="waves"><div><h3>'+ic('wave')+'信号时序</h3><div class="spacer"></div><span id="periodRead"></span>'+cr('选择信号','watch','gear','slim')+'</div><div id="traceLines"></div></section>';
  $('netSelect').onchange=e=>goNetwork(+e.target.value);drawRows();chart();miniPins();
 }
 function goNetwork(i,tag=""){
  focusPin=tag;
  if(!spec)return;
  viewStart=Math.min(Math.max(i,0),spec.fb.nets.length-1);
  if(selected!==5||!$('diagramRows'))showPanel(5);
  $('netSelect').value=viewStart;drawRows();
  $('diagramRows').scrollLeft=0;
 }
 function miniPins(){
   const root=$('mobPins');if(!root||!spec)return;
   const pins=inputs().filter(p=>p.type==='Bool').slice(0,6);
   root.innerHTML=pins.map(p=>cr(esc(localPort(p))+' '+num(!!signals[p.tag]),'in:'+p.tag,'','miniSwitch'+(signals[p.tag]?' active':''),'aria-pressed="'+!!signals[p.tag]+'"')).join('')+cr('单步','step','nextScan','miniSwitch');
 }
 function drawRows(){
  explainOutput();
  const box=$('diagramRows'),fb=spec.fb;
  if(!box)return;
  const chosen=fb.nets.slice(viewStart,viewStart+4);
  const span=Math.max(1,...chosen.map(n=>n.call?1:Math.max(...n.when.map(row=>row.length))));
  const mobile=box.clientWidth<600;
  const W=Math.max(296,(span+1)*(mobile?54:123)+(mobile?24:64),Math.round(box.clientWidth||700)-2);
  const edge=mobile?12:28,step=(W-edge*2)/(span+1);
  const line=(d,on=false)=>'<path d="'+d+'" fill="none" stroke="'+(on?'#009474':'#8599ab')+'" stroke-width="'+(on?2.7:1.8)+'" vector-effect="non-scaling-stroke"/>';
  const label=(x,y,s,tone,bold)=>'<text text-anchor="middle" x="'+x+'" y="'+y+'" fill="'+tone+'" font-size="'+(bold?(mobile?11.5:14):(mobile?9.8:12.5))+'" font-weight="'+(bold?600:450)+'" '+(bold?'':'font-family="Consolas, monospace"')+'>'+esc(s)+'</text>';
  const names=(x,y,k,on)=>{
    const cn=showName(k),id=signame(k),max=Math.floor((step-6)/(mobile?6:7.5)),short=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s;
    return '<title>'+esc(cn+' · '+id+' · '+k+' = '+num(getVal(k)))+'</title>'+label(x,y-19,short(cn,/[\u4e00-\u9fff]/.test(cn)?Math.floor(step/(mobile?11.5:14)):max),on?'#016753':'#33485c',true)+label(x,y+28,short(cn===id?num(getVal(k)):id,max),'#62798c',false);
  };
  const prior=box.scrollLeft;
  box.innerHTML=chosen.map((n,idx)=>{
    const i=viewStart+idx,alive=n.call?getVal(n.call.inputs.Permit):getVal(n.out);
    let html='<div class="labRung"><div class="netname"><code>NW '+String(i+1).padStart(2,'0')+'</code><b>'+esc(n.title.replace(/^(R\d+ )/,'').replace(' · 条件输出',''))+'</b><span class="'+(alive?'power':'')+'">'+(n.call?alive?'使能':'禁用':alive?'导通':'断开')+'</span></div>';
    if(n.call){
      const c=n.call,pin=(k,t)=>'<p><b>'+esc(k)+'</b><span>'+esc(signame(t))+'</span><em>'+num(getVal(t))+'</em></p>';
      const groups=[c.inputs,c.outputs].map(a=>'<div>'+Object.entries(a).map(([k,t])=>pin(k,t)).join('')+'</div>');
      const extra=c.name==='MA_Timer'?'　'+num(getVal(c.outputs.Elapsed))+' / '+num(getVal(c.inputs.Preset))+' ms':'　输出 '+num(getVal(c.outputs.OutputValue));
      return html+'<div class="fcbox"><strong>'+esc(c.name+extra)+'</strong><small>#'+esc(c.instance)+'</small><div>'+groups.join('')+'</div></div></div>'
    }
    const H=76*n.when.length+6,left=edge,join=left+span*step,out=join+step/2,top=37;
    let g=line('M'+left+' 4V'+(H-5),true)+line('M'+(W-edge)+' 4V'+(H-5),!!alive);
    const reaches=[];
    n.when.forEach((row,j)=>{
      let power=true,x=left;const y=top+76*j;
      row.forEach((token,k)=>{
        const neg=token.startsWith('!'),ref=neg?token.slice(1):token,mid=x+step/2,read=trace[i]?.[j]?.[k]??!!getVal(ref),pass=neg?!read:read;
        g+='<g>'+names(mid,y,ref,power&&pass)+line('M'+x+' '+y+'H'+(mid-7),power)+line('M'+(mid-7)+' '+(y-11)+'v22m14 -22v22'+(neg?'M'+(mid-12)+' '+(y+12)+'l24 -24':''),pass&&power);
        power=power&&pass;
        g+=line('M'+(mid+7)+' '+y+'H'+(x+step),power)+'</g>';x+=step;
      });
      reaches.push(power);if(x+0.1<join)g+=line('M'+x+' '+y+'H'+join,power)
    });
    for(let j=1;j<n.when.length;j++)g+=line('M'+join+' '+(top+76*(j-1))+'v76',reaches.slice(j).some(Boolean));
    if(alive)g+='<rect x="'+(out-17)+'" y="'+(top-14)+'" width="34" height="28" rx="13" fill="#c6f6e5"/>';
    g+='<g>'+names(out,top,n.out,alive)+line('M'+join+' '+top+'H'+(out-13)+' M'+(out-7)+' '+(top-12)+'q-11 12 0 24m14 -24q11 12 0 24 M'+(out+13)+' '+top+'H'+(W-edge),alive)+'</g>';
    return html+'<svg role="img" aria-label="'+esc(n.title)+'" viewBox="0 0 '+W+' '+H+'" width="'+Math.round(W*zoom)+'" height="'+Math.round(H*zoom)+'">'+g+'</svg></div>'
  }).join('');
  if(prior)box.scrollLeft=prior;
  $('prevGroup').disabled=viewStart===0;$('nextGroup').disabled=viewStart+chosen.length>=fb.nets.length;
  $('rangeNet').textContent=(viewStart+1)+'–'+(viewStart+chosen.length)+' / '+fb.nets.length;
  $('zoomText').textContent=Math.round(zoom*100)+'%';
 }
 function chart(){
  const node=$('traceLines');if(!node||!tape.length)return;
  const width=Math.max(170,node.clientWidth-173),inc=width/Math.max(1,tape.length-1);
  $('periodRead').textContent=+(tape[0].t*cycle/1000).toFixed(3)+' – '+timeLabel();
  node.innerHTML=watch.map((k,i)=>{
   const p=links[k],bin=p.type==='Bool',samples=tape.map(r=>r.v[k]),max=bin?1:Math.max(...samples,1),min=bin?0:Math.min(...samples,0);
   const y=v=>Math.round((22-(v-min)/(max-min)*17)*10)/10;
   const d=samples.map((v,j)=>j===0?'M0 '+y(v):bin?'H'+(j*inc).toFixed(2)+'V'+y(v):'L'+(j*inc).toFixed(2)+' '+y(v)).join(' ')+(samples.length===1?'H'+width:'');
   const color=['#5ed7bf','#86bdfa','#d5b4ff','#f1bd6e'][i%4];
   return '<div class="waveRow"><span title="'+esc(p.ref)+'">'+esc(localPort(p))+'</span><svg viewBox="0 0 '+width+' 28" preserveAspectRatio="none"><path d="'+d+' V27H0Z" fill="'+color+'" opacity=".09"/><path d="'+d+'" stroke="'+color+'" stroke-width="1.9" fill="none"/></svg><code style="color:'+color+'">'+num(getVal(k))+'</code></div>'
  }).join('')||'<p>选择需要监视的信号。</p>';
 }
 function chooseWatch(){
  stopLab();refresh();
  modal('监视信号','<div class="optionList"><p>选择最多 8 个点。曲线按各自范围缩放，保留最近 98 拍。</p>'+spec.ports.map(p=>'<label><input type="checkbox" name="traceTag" value="'+p.tag+'" '+(watch.includes(p.tag)?'checked':'')+'>'+esc(p.name)+' <code>'+esc(p.ref)+'</code></label>').join('')+'</div>',()=>{
    const list=Array.from(document.querySelectorAll('[name="traceTag"]:checked'),el=>el.value);
    if(!list.length||list.length>8)throw Error('请选择 1 到 8 个点。');watch=list;closeBox();chart()
  },'显示曲线')
 }
 function logView(){
  $('liveLog').innerHTML=events.length?events.map(ev=>'<div><code>'+ev.when+'</code><b>'+esc(showName(ev.tag))+'</b><strong>'+num(ev.val)+'</strong></div>').join(''):empty('本轮还没有输出变化。')
 }
 function tableLab(io){
  const view=$('gView'),rows=io?PLCRows.io(doc.plan,spec):PLCRows.logic(doc.plan,spec);
  const heads=io?['信号名称','变量名','类别','类型','当前值','功能块引脚']:['动作','触发条件','执行结果','撤销或异常','关联网络'];
  const filters=io?['全部','DI','DO','AI','AO','M']:[];
  view.innerHTML='<div class="listHeader"><b>'+rows.length+' '+(io?'个点位':'项逻辑')+'</b><div class="spacer"></div>'+clicks('修改要求','edit','edit','slim')+clicks('下载 Excel','book','download','slim')+'</div>'+
    (io?'<div class="filters"><input type="search" id="ioSearch" placeholder="搜索设备或信号" aria-label="搜索点位" value="'+esc(search)+'"><select id="ioFilter" aria-label="信号类型">'+filters.map(f=>'<option '+(filter===f?'selected':'')+'>'+f+'</option>').join('')+'</select></div>':'<p class="micro">所有动作受总许可和复位控制。点击网络编号可查看对应梯形图。</p>')+
    '<div class="gridScroll"><table class="labTable"><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody id="ioTable"></tbody></table></div>';
  const fill=()=>{
    const visible=rows.filter(r=>!io||(filter==='全部'||filter===r.io)&&Object.values(r).join(' ').replaceAll('.','_').toLowerCase().includes(search.trim().toLowerCase().replaceAll('.','_')));
    $('ioTable').innerHTML=visible.map(r=>'<tr>'+(io?['<b>'+esc(r.name)+'</b><small>'+esc(r.device)+'</small>','<code>'+esc(r.ref)+'</code>',esc(r.io),esc(r.type+(r.unit?' · '+r.unit:'')),r.tag?'<code data-monitor="'+r.tag+'">'+num(getVal(r.tag))+'</code>':'—',esc(r.tag||'未绑定')]:['<b>'+esc(r.name)+'</b><small>需求 '+esc(r.req)+'</small>',esc(r.condition),esc(r.action),esc(r.release),r.net?cr(esc(r.network),'net:'+(r.net-1),'','tagLink'):esc(r.network)]).map(td=>'<td>'+td+'</td>').join('')+'</tr>').join('')||'<tr><td colspan="'+heads.length+'">没有对应的记录。</td></tr>'
  };
  if(io){$('ioSearch').oninput=e=>{search=e.target.value;fill()};$('ioFilter').onchange=e=>{filter=e.target.value;fill()}}
  fill()
 }
 function explainOutput(){
   const node=$('breakReason');if(!node)return;
   const n=spec?.fb.nets[viewStart];
   if(!n||!focusPin){node.hidden=true;return}
   const v=getVal(focusPin);
   let out=showName(focusPin)+' = '+num(v)+'。';
   if(n.call){
    const {inputs:a,outputs:b,name}=n.call;
    if(getVal(b.Fault))out+='功能块报告故障，请检查参数。';
    else if(!getVal(a.Permit)||getVal(a.Reset))out+='本拍许可未满足或复位有效。';
    else if(name==='MA_Timer')out+='定时输入为 '+num(getVal(a.Signal))+'，已计时 '+num(getVal(b.Elapsed))+' 毫秒，预置 '+num(getVal(a.Preset))+' 毫秒。';
    else out+=getVal(a.AutoMode)?'自动调节，给定 '+num(getVal(a.Setpoint))+'，测量 '+num(getVal(a.ProcessValue))+'。':'手动调节，手动值 '+num(getVal(a.ManualValue))+'。';
   }else{
    const report=n.when.map((row,i)=>{
      const miss=row.filter((s,j)=>trace[viewStart]?.[i]?.[j]===s.startsWith('!'));
      const desc=miss.slice(0,3).map(s=>showName(s.replace(/^!/,''))+'需为 '+(s.startsWith('!')?'0':'1')).join('、');
      return (n.when.length>1?'支路 '+(i+1)+' ':'')+(desc?desc+(miss.length>3?'等':''):'条件已满足')
    });
    out+=v?(report.find(s=>s.endsWith('条件已满足'))||'本拍导通'):report.slice(0,3).join('。')+(report.length>3?'，其余支路见网络':'');
   }
   node.textContent=out;node.hidden=false;
 }
 function checks(){
   if(!spec)return [];
   const a=PLCExpect.run(spec,doc.plan);explicit=a.length;
   return [...a,...PLCChecks.run(spec,doc.plan).cases]
 }
 function verification(){
   const view=$('gView');
   if(!spec){view.innerHTML=empty(reason||'请先生成程序。');return}
   const yes=checklist.filter(t=>t.pass===true).length,no=checklist.filter(t=>t.pass===false).length,unknown=checklist.length-yes-no;
   view.innerHTML='<div class="listHeader"><b>行为验证</b><div class="spacer"></div>'+(doc.plan.tests?.length?cr('管理','manage','list'):'')+cr('添加测试','custom','edit')+cr('运行验证','test','play','teal')+'</div>'+
    '<p class="micro">每项从独立初始状态运行。预期可由你填写或由模型按原文提出，实际值由程序逐拍计算。通过只代表所列条件相符。</p>'+
    (checklist.length?'<div class="verdict"><strong>'+yes+' 项通过</strong><b>'+no+' 项不符</b><span>'+unknown+' 项待核实</span>'+cr('保存报告','report','download')+'</div>':'<p class="micro">运行验证会同时检查需求用例与基础逻辑。测试不会更改右侧的输入状态。</p>')+
    (!explicit&&checklist.length?'<p class="notice">没有本站的独立预期用例。下方仅检查程序基本行为，建议添加自己的测试。</p>':'')+
    checklist.map((t,i)=>(i===0&&explicit?'<h3 class="secTitle">需求用例</h3>':i===explicit?'<h3 class="secTitle">程序自检</h3>':'')+
     '<article class="testCase"><div><span class="'+(t.pass===null?'wait':t.pass?'pass':'mismatch')+'">'+(t.pass===null?'待核实':t.pass?'通过':'不符')+'</span><b>'+esc(t.name)+'</b><div class="spacer"></div>'+(t.steps?.length?cr('查看回放','replay:'+i,'play'):'')+'</div><p>'+esc(t.description)+'</p><div class="vs"><section><small>预期结果</small>'+esc(t.expected)+'</section><section><small>实际结果</small>'+esc(t.actual)+'</section></div>'+
     (t.steps?.length?'<details><summary>查看输入步骤</summary>'+t.steps.map((s,j)=>'<p>'+(j+1)+'　'+esc(Object.entries(s.inputs).map(([k,v])=>showName(k)+' = '+num(v)).join('，')||'保持输入')+' · '+s.ticks+' 拍</p>').join('')+'</details>':'')+'</article>').join('')
 }
 function customTest(){
  stopLab();refresh();
  const op=outputs();
  modal('添加测试','<div class="gModel"><p>从复位后开始，用下方输入执行指定拍数，再核对目标输出。默认带入当前输入。测试将跟随本工程保存。</p><label>测试名称<input id="testName" value="我的测试 '+((doc.plan.tests?.length||0)+1)+'" maxlength="65"></label><label>对应需求<select id="caseReq">'+doc.plan.requirements.map(r=>'<option value="'+r.index+'">'+r.index+' · '+esc(r.original.slice(0,43))+'</option>').join('')+'</select></label>'+
   '<div class="optionList">'+inputs().map(p=>'<label>'+esc(p.name)+'<input data-case="'+p.tag+'" '+(p.type==='Bool'?'type="checkbox" '+(signals[p.tag]?'checked':''):'type="number" step="any" value="'+(signals[p.tag]||0)+'"')+'></label>').join('')+'</div><label>执行拍数 · 每拍 '+cycle+' ms<input type="number" id="caseTime" value="1" min="1" max="600"></label><label>目标输出<select id="caseOut">'+op.map((p,i)=>'<option value="'+i+'">'+esc(p.name+' · '+p.ref)+'</option>').join('')+'</select></label><label>预期值 · 开关量填 1 或 0<input id="caseValue" type="number" step="any" value="1"></label></div>',()=>{
   const pt=op[+$('caseOut').value],v=$('caseValue').valueAsNumber,ticks=$('caseTime').valueAsNumber,name=$('testName').value.trim();
   if(!Number.isFinite(v)||!Number.isInteger(ticks)||ticks<1||ticks>600||!name||pt.type==='Bool'&&v!==0&&v!==1)throw Error('请输入测试名称、1 到 600 的整数拍数和有效的预期值。');
   const patch={};for(const el of $('body').querySelectorAll('[data-case]')){
    const p=links[el.dataset.case],val=p.type==='Bool'?el.checked:el.valueAsNumber;if(p.type!=='Bool'&&!Number.isFinite(val))throw Error('请填写模拟量。');patch[p.ref]=val
   }
   const test={name,req:[+$('caseReq').value],station,steps:[{ticks,inputs:patch,expect:{[pt.ref]:pt.type==='Bool'?!!v:v}}]};
   const next={...doc.plan,tests:[...(doc.plan.tests||[]),test]};
   protect(JSON.stringify(test));
   const check=PLCExpect.run(spec,next);if(check.at(-1)?.pass===null)throw Error(check.at(-1).actual||check.at(-1).description);
   previous={doc,text:$('gInput').value,selected,voice};doc={...doc,plan:next};closeBox();checklist=checks();showPanel(7);
  },'保存并验证')
 }
 function report(list){
  return Pack.csv([['工程','控制站','类型','测试项','说明','预期结果','实际结果','结论','输入和拍数'],...list.map((t,i)=>[doc.plan.title,station,i<explicit?'需求用例':'程序自检',t.name,t.description,t.expected,t.actual,t.pass===null?'待核实':t.pass?'通过':'不符',JSON.stringify(t.steps)])])
 }
 function replay(t){
   stopLab();signals={MasterPermit:true};memState={};ticks=0;events=[];tape=[];preview=false;hasRun=true;
   for(const s of t.steps){Object.assign(signals,s.inputs);for(let i=0;i<s.ticks;i++)advance()}
   const changed=[...new Set(t.steps.flatMap(s=>Object.keys(s.inputs)))].filter(k=>links[k]);
   const targets=outputs().filter(p=>[t.expected,t.actual].join(' ').includes(p.ref)||[t.expected,t.actual].join(' ').includes(localPort(p)));
   watch=[...new Set([...changed.slice(0,4),...(targets.length?targets:outputs()).slice(0,4).map(p=>p.tag)])];
   showPanel(5);refresh(true);$('traceLines').scrollIntoView({block:'center'});
   say(t.name+' · 已逐拍回放，停在最后一拍。可查看时序与运行记录。')
 }
 const logicRows=(x,s)=>[['控制站','动作','触发条件','执行结果','退出或异常条件','网络','原文序号'],...PLCRows.logic(x,s).map(r=>[s?.station||'',r.name,r.condition,r.action,r.release,r.network,r.req])];
 function allLogicRows(x){
  const rows=[logicRows(x,null)[0]];
  for(const st of new Set(x.devices.map(d=>d.station))){
    try{rows.push(...logicRows(x,MinePLC.compile(x,st)).slice(1))}catch{return logicRows(x,null)}
  }
  return rows
 }
 function showPanel(index,scroll=false){
   selected=index;const plan=doc.plan;
   const order=[5,6,2,7,0,1,...(voice?[4]:[])];
   if(index===3)selected=index=5;
   $('gPanels').innerHTML=order.map(i=>clicks(panelNames[i]+(i===0&&plan.questions.length?' '+plan.questions.length:''),'panel:'+i,icons[i],'gTab'+(selected===i?' selected':''))).join('');
   const view=$('gView');view.className=index===5?'drawing':'listView';
   if(index===4){view.innerHTML=voice?'<div class="gTools"><b>'+esc(voice.label)+'</b><div class="spacer"></div>'+clicks('选入工程需求','useText','edit')+clicks('下载文字','text','download')+'</div>'+(voice.input!==input()?'<p class="gAmber">说明已改变，下方回答对应之前的内容。</p>':'')+'<details class="gMinor"><summary>查看对应原文</summary><p>'+esc(voice.input)+'</p></details><div class="gWriting">'+article(voice.body)+'</div>':noData('请先使用自由分析。');}
   else if(!doc.input)view.innerHTML='<div class="noLogic"><h2>'+ic('ladder')+' 从一句话新建 PLC</h2><p>填写设备、动作和判断条件。连接 API 后点“AI 生成程序”，即可查看梯形图、逻辑表、点表与仿真器。</p>'+clicks('使用离线示例','examples','book')+clicks('手工建模','manual','edit')+'</div>';
   else if(index===5)programTab();
   else if(index===0)reviewTab(plan);
   else if(index===1)view.innerHTML='<div class="gTools"><b>按设备梳理信号</b>'+clicks('修改要求','edit','edit')+'</div>'+OpenDraw.diagram(plan);
   else if(index===2||index===6)tableLab(index===2);
   else if(index===7)verification();
   if(scroll){$('gPanels').querySelector('.selected')?.scrollIntoView({block:'nearest',inline:'nearest'});if($('gPanels').getBoundingClientRect().top<60)$('gSummary').scrollIntoView({block:'start'})}
   sync()
 }
 function examplesLab(){
  modal('选择示例工程','<div class="gDescription">示例直接在本机打开，不会调用 API。可用“撤销”恢复上一个工程。</div>'+samples.map((s,i)=>option('g:sample:'+i,esc(s.label),esc(s.plan.title),'ladder')).join(''))
 }
 function howTo(){
  modal('PLC 编程与仿真','<div class="paper"><h3>在电脑上离线使用</h3><p>本机试算和导出不需要联网。先导出“通用工程 · JSON”，在其他电脑或网站用“导入”继续工作。本机工程和 API 设置不会跟随网址同步。大模型分析需要联网并单独配置支持浏览器直连的接口。</p><h3>用一句话生成程序</h3><p>输入“三台风机顺序启动”，停笔后先在本机试算。点击“试跑顺控”看启动时刻，直接改间隔、启动顺序，也可改成上一台运行反馈有效后再启动。5 秒仅用于未指定时间的试算。</p><p>其他工艺可以设置 API 后点击“AI 生成程序”，或者开启“停笔后自动调用 AI”。启用后每次分析最多调用两次，只在本次标签页生效。请先对需求脱敏。直接点击“修改要求”即可用中文修正，附加开关逻辑只在高级编辑中使用。</p><h3>先试一次故障</h3><p>在给矿联锁示例中，打开“皮带跑偏”。给矿机启动应从 1 变成 0，综合报警从 0 变成 1。绿色线段代表这一拍的导通路径，灰色代表断开。点击实时输出旁的数值，可定位网络并查看哪些条件没有满足。输入保持时，清除跑偏会恢复给矿请求。</p><h3>用自己的话生成</h3><p>点“新建 PLC”，输入工艺描述。在“API 设置”里接入已有的对话模型，读取模型后测试并保存。点“AI 生成程序”核对发送内容、接收方和等待时间。先脱敏，密钥只填在专用配置框。请求失败时保留原方案，绝不自动套用示例。</p><p>大模型按原文提出动作、设备、信号、参数和预期结果。网页根据结构化定义生成梯形图。按钮逻辑可用串并联触点，顺控支持反馈、定时和跳步，轮换支持跳过不可用设备。超出支持范围或参数缺失时请查看“需求核对”。可通过“程序参数”修改时间和 PID 参数，或在高级编辑中修改模块。</p><h3>试运行与验证</h3><p>运行连续扫描，暂停后可单步。改动开关和数值会立即多执行一拍，复位会清空输入并重新给总许可。时序横轴是模拟时间，非现场实时测量。只显示参与本站逻辑的输入。验证程序会比较各项预期和计算结果，点“查看回放”会替换当前仿真状态。也可以自己添加测试。测试通过仅代表给定用例相符，请单独复核需求缺失及故障场景。</p><h3>导出与兼容性</h3><p>点“导出博途包”下载当前站的 LAD XML、所需的定时器和 PID 的 SCL 功能块、接口与测试报告。离线导入工具针对 V18 和 S7-1200/1500。调用 OB、实例 DB、信号地址和安全回路须在测试工程中另行设计与核实，未经过博途编译，不可直接下装。<a href="/MineAuto-V18-Demo.zip" download>下载博途综合示例</a></p><p>本机工程仅在当前浏览器保存。导出 JSON 可换设备，分享链接仅分享工作台。排水三维在“排水专用”里打开。</p></div>')
 }
 function labAction(name){
  const [op,k]=name.split(':');
  if(['step','test','custom','manage','remove','replay','permit','run','reset','report'].includes(op)&&input()!==doc.input)throw Error('需求已改动，先重新生成或还原原文。');
  switch(op){
    case 'in':changeValue(k,!signals[k]);break;
    case 'run':startLab();break;
    case 'step':stopLab();hasRun=true;preview=false;advance();refresh();break;
    case 'reset':stopLab();initialize();refresh(true);break;
    case 'permit':stopLab();if(getVal('LogicReady'))changeValue('MasterPermit',false);else{initialize();refresh(true)}break;
    case 'plus':case 'minus':zoom=Math.max(.55,Math.min(1.7,zoom+(op==='plus'?.1:-.1)));drawRows();break;
    case 'prevGroup':goNetwork(Math.max(0,viewStart-4));break;
    case 'nextGroup':goNetwork(viewStart+4);break;
    case 'inspect':{const i=spec.fb.nets.findIndex(n=>n.out===k||n.call&&Object.values(n.call.outputs).includes(k));goNetwork(Math.max(0,i),k);$('gOutput').scrollIntoView({block:'start'});break}
    case 'net':goNetwork(+k);$('gOutput').scrollIntoView({block:'start'});break;
    case 'events':stopLab();refresh();modal('输出变化记录','<p class="micro">最近 80 次变化，按仿真时间倒序排列。</p><div id="liveLog"></div>');logView();break;
    case 'watch':chooseWatch();break;
    case 'test':stopLab();refresh();checklist=checks();showPanel(7);$('gOutput').scrollIntoView({block:'start'});break;
    case 'manage':{
      modal('管理需求用例','<p class="micro">对当前工程副本生效，可撤销上一步。</p><div class="optionList">'+doc.plan.tests.map((c,i)=>'<label>'+esc(c?.name||'未命名测试')+' · '+esc(c?.station||'')+'<div class="spacer"></div>'+cr('移除','remove:'+i)+'</label>').join('')+'</div>');
      break
    }
    case 'remove':{
     const list=doc.plan.tests.slice();list.splice(+k,1);previous={doc,text:$('gInput').value,selected,voice};doc={...doc,plan:{...doc.plan,tests:list}};closeBox();checklist=checks();showPanel(7);break
    }
    case 'custom':customTest();break;
    case 'report':{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([report(checklist)],{type:'text/csv;charset=utf-8'}));a.download='PLC-行为验证.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);break}
    case 'replay':replay(checklist[+k]);break;
    case 'quick':$('simulator').scrollIntoView({block:'start'});break;
    case 'return':showPanel(5);$('gOutput').scrollIntoView({block:'start'});break
  }
 }
 document.addEventListener('click',e=>{const el=e.target.closest('[data-lab]');if(el)try{labAction(el.dataset.lab)}catch(ex){error(ex)}});
 window.addEventListener('resize',()=>{if(spec&&$('diagramRows')){drawRows();chart()}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&running){stopLab();refresh()}});
 function parameters(){
   if(input()!==doc.input)throw Error('已改动需求。请先重新生成工程，或恢复上次需求后再改参数。');
   const modules=doc.plan.automation||[],labels={kp:'比例 Kp',ki:'积分 Ki',kd:'微分 Kd',sampleMs:'周期 ms',min:'输出下限',max:'输出上限',sp:'设定值',manual:'手动值',holdMs:'确认 ms',timeoutMs:'超时 ms',ms:'预置 ms',switchMs:'轮换 ms',duty:'值班台数'};
   const fields=[];
   function numberSet(o,path,keys){
     return '<div class="plcFields">'+keys.map(k=>{
       if(['manual','sp'].includes(k)&&typeof o[k]==='string')return '';
       const id=fields.push({k,path})-1;
       return '<label>'+labels[k]+'<input type="number" step="any" id="plcF'+id+'" value="'+esc(o[k]??'')+'"></label>'
     }).join('')+'</div>';
   }
   const rows=modules.map((m,i)=>{
    if(!m||!Object.hasOwn(MinePLC.types,m.kind))return '';
    const top='<h3>'+(i+1)+'　'+esc(m.name)+'</h3>';
    if(m.kind==='sequence')return top+(Array.isArray(m.steps)?m.steps:[]).map((s,j)=>m.holdLast&&j===m.steps.length-1?'<p>末步保持至停止或故障</p>':s?'<p>'+(j+1)+'　'+esc(s.name)+'</p>'+numberSet(s,[i,'steps',j],['holdMs','timeoutMs']):'').join('');
    return top+numberSet(m,[i],m.kind==='timer'?['ms']:m.kind==='rotation'?['duty','switchMs']:['kp','ki','kd','min','max','sampleMs','sp','manual']);
   }).join('');
   modal('配置程序模块','<div class="plcForm"><p>参数只在当前工程使用。核对毫秒、信号方向和对应的实际工艺。调整后可撤销。</p>'+rows+'<details id="plcMore" '+(!modules.length?'open':'')+'><summary>高级编辑 · 修改信号、步骤和模块</summary><p>使用完整模块数组。修改此处后优先采用下方内容。可在综合示例中查看格式。</p><textarea id="plcJson" spellcheck="false" rows="12" aria-label="模块数组">'+esc(JSON.stringify(modules,null,2))+'</textarea></details></div>',()=>{
      let value;try{value=JSON.parse($('plcJson').value)}catch{throw Error('请检查模块数组的 JSON 格式。')}
      if(!Array.isArray(value))throw Error('请填写模块数组。');
      if($('plcJson').value===JSON.stringify(modules,null,2)){
       fields.forEach(({path,k},i)=>{const field=$('plcF'+i);if(!field.value.trim())throw Error('请填写 '+labels[k]);path.reduce((v,key)=>v[key],value)[k]=field.valueAsNumber});
      }
      const next=build({...doc.plan,automation:value},doc.input,'参数已调整');
      MinePLC.prepare(next.plan);next.voice=voice;setDoc(next,5);
   },'应用并检查');
 }
 function exportPLC(){
   if(!doc.input||input()!==doc.input)throw Error('请先按当前需求生成程序，不能把旧程序作为新指令的结果导出。');
   if(!spec)throw Error(reason||'请先修正程序页中列出的问题。');
   const {fb}=spec;
   const data=MinePLC.files(spec,doc.plan);
   data['工程点表.xlsx']=sheets(doc.plan);
   data['逻辑表.csv']=Pack.csv(logicRows(doc.plan,spec));data['仿真测试报告.csv']=report(checks());
   data['工作台工程.json']=JSON.stringify(packDoc(),null,2);
   const zip=Pack.zip(data);
   const a=document.createElement('a');
   a.download=fb.name+'-V18-LAD.zip';a.href=URL.createObjectURL(new Blob([zip],{type:'application/zip'}));document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
   say('已生成 '+fb.name+' · '+fb.nets.length+' 个网络，待博途编译。');
 }

 function article(raw){
   return String(raw).split('\n').map(s=>{
    const e=esc(s.replace(/^#{1,6} /,'')).replace(/\*\*([^\n*]+?)\*\*/g,'<b>$1</b>');
    return /^#{1,6} /.test(s)?'<h3>'+e+'</h3>':'<div>'+(e||'<br>')+'</div>';
   }).join('');
 }
 function reviewTab(x){
   const issues=x.requirements.filter(r=>!r.refs.length).length;
   $('gView').innerHTML='<div class="gTools"><h2>逐条核对</h2>'+clicks('修改要求','edit','edit')+'</div>'+
    (x.process?'<p class="gDescription">'+esc(x.process)+'</p>':'')+
    '<p class="gCaution">共 '+x.requirements.length+' 条，'+issues+' 条仅有文字或尚未对应。图表关联不代表逻辑已完整实现。</p>'+
    x.requirements.map(q=>{
     const nets=q.refs.filter(v=>/^R\d+$/.test(v)),review=!q.refs.length||/待确认|未画|未实现|部分对应|未绘/.test(q.detail);
     const cls=review?'pending':nets.length?'networked':'listed';
     const extra=(x.automation||[]).map((b,i)=>b&&Array.isArray(b.req)&&b.req.includes(q.index)?(spec?.blocks.find(bl=>bl.index===i)?cr('模块 '+(i+1),'net:'+(spec.blocks.find(bl=>bl.index===i).first-1),'','tagLink'):clicks('模块 '+(i+1),'panel:5','','gRef')):'').join('');
     const refs=extra+q.refs.map(v=>clicks(esc(v),'ref:'+v,'','gRef')).join('');
     return '<div class="gClause"><div class="gIndex">'+String(q.index).padStart(2,'0')+'</div><div><div class="gRequest">'+esc(q.original)+'</div><p>'+esc(q.detail)+'</p>'+(refs?'<div class="gRefs">'+refs+'</div>':'')+'</div><span class="gBadge '+cls+'">'+(review?'待核对':nets.length?'关联网络':'关联点表')+'</span></div>'
    }).join('')+
    '<div id="gQuestions"><h3>'+ic('alert')+'需要确认的条件</h3>'+(x.questions.length?'<ol>'+x.questions.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ol>':'<p>暂无单列问题，仍需逐项复核。</p>')+'</div>';
 }
 function points(x){
   return x.devices.flatMap(d=>d.points.map(pt=>[d,pt,d.id+'_'+pt.id,['AI','AO'].includes(pt.io)?'REAL':'BOOL']));
 }
  let idle,writing=false,autoClient,autoTimer,live=0
 const status=(message,warning=false)=>{
   const host=$('draftProgress');host.hidden=!message
   host.textContent=message;host.classList.toggle('attention',warning)
 }
 function cancelDraft(){
   clearTimeout(idle);clearTimeout(autoTimer);live++
   mineModel.cancelBackground()
   status('')
 }
 function rememberDraft(next,settings){
   if(!settings)return
   next.sequence={mode:settings.mode,gap:settings.gap,order:settings.order}
 }
 function localDraft(text,config={},via='本机试算',reasonText=''){
   protect(text)
   const parsed=MineDraft.make(text,config);if(!parsed)return false
   const next=build(parsed.plan,text,via)
   rememberDraft(next,parsed.settings)
   if(reasonText)next.explain=reasonText
   MinePLC.compile(next.plan,next.plan.devices[0].station)
   const isTyping=document.activeElement===$('gInput'),pos=$('gInput').selectionStart
   const before=$('gInput').value
   setDoc(next,5)
   if(isTyping&&before.trim()===text){$('gInput').value=before;$('gInput').setSelectionRange(pos,pos)}
   return true
 }
 function stageDraft(){
   const text=input(),draft=MineDraft.parse(text)
   if(!text||secret(text)||writing||pump||$('modal').open||document.body.classList.contains('semOn'))return
   if(draft&&text!==doc.input){
     try{localDraft(text)}catch(e){status(e.message,true)}
   }else if(text!==doc.input){
     const parts=OpenLogic.split(text)
     status('已读到 '+parts.length+' 条要求。'+(mineModel.hasModel()?'点“AI 生成程序”分析，或开启停笔自动分析。':'连接 API 后可自动分析这段工艺，不用填写网络表。'))
   }
   if(autoClient&&mineModel.sameClient(autoClient)){
     const token=live
     status('即将根据新要求调用模型。继续输入可取消。')
     autoTimer=setTimeout(async()=>{
       if(live!==token||input()!==text||writing||$('modal').open||document.hidden||pump||document.body.classList.contains('semOn'))return status('')
       const t=Date.now()
       try{
         status('AI 正在分析要求和检查控制逻辑…')
         const v=await mineModel.background(autoClient,text,()=>{if(live===token)status('模型返回的控制逻辑不完整，正在自动补写…')})
         if(live!==token||input()!==text)return
         if($('modal').open||document.hidden||pump||document.body.classList.contains('semOn'))return status('页面已切换，未覆盖当前工程。')
         status('')
         receive(v,text,'open',Math.round((Date.now()-t)/1000),true)
       }catch(e){if(live===token)status('自动分析未完成。'+e.message+' 当前试算和原文已保留。',true)}
     },2400)
   }else if(autoClient){autoClient=null;$('draftAuto').checked=false}
 }
 function inputDraft(){
   cancelDraft();sync()
   if(!input()||writing)return
   if(secret(input())){status('请移除说明中的密钥，当前内容不会发送。',true);return}
   if(input()===doc.input)return
   status('正在识别工艺要求…')
   idle=setTimeout(stageDraft,750)
 }
 function autoSwitch(){
   cancelDraft()
   const check=$('draftAuto')
   if(!check.checked){autoClient=null;return}
   check.checked=false
   const client=mineModel.client()
   if(!client){mineModel.action('apiConfig');return}
   modal('开启停笔自动分析','<div class="aiPanel"><b>'+esc(client.name+' · '+client.model)+'</b><p>本标签页内，停止输入约 3 秒后，自动发送这次填写的要求，必要时带上检查原因补写一次。每次分析最多调用两次，服务商可能计费。请先脱敏。关闭开关、刷新或更换模型后停止自动发送。</p></div>',()=>{
     if(!mineModel.sameClient(client))throw Error('模型设置已更改，请重新确认。')
     closeBox();autoClient=client;check.checked=true
     if(input()&&(input()!==doc.input||doc.sequence))idle=setTimeout(stageDraft,300)
     say('已开启，后续修改要求将自动分析。')
   },'开启自动分析')
 }
 function generate(){
   const text=input()
   cancelDraft()
   if(!text)throw Error('请先写一句工艺要求。')
   protect(text)
   if(MineDraft.parse(text)&&!mineModel.hasModel()){
     if(text!==doc.input||!spec||!doc.sequence)localDraft(text)
     $('draftReview').scrollIntoView({block:'nearest'})
     say('已在本机生成试算草案。可直接修改或试跑，未调用云端。')
     return
   }
   mineModel.start('open').catch(error)
 }
 function editUnderstanding(){
   if(!doc.input)return
   const text=input()||doc.input
   modal('用中文修改要求','<div class="gModel"><p>直接改下方句子，例如“间隔改为 8 秒”或“收到上一台运行反馈后再启动下一台”。</p><textarea id="plainChange" rows="5" maxlength="12000" aria-label="中文工艺要求">'+esc(text)+'</textarea><p>当前工艺理解</p><p>'+esc(doc.plan.process||'请补充你想让设备做的动作。')+'</p></div>',()=>{
     const newText=$('plainChange').value.trim()
     if(!newText)throw Error('请先写一句工艺要求。')
     protect(newText);closeBox();cancelDraft();$('gInput').value=newText;sync()
     if(!localDraft(newText))mineModel.start('open').catch(error)
   },'按修改重新分析')
 }
 function guide(){
   const box=$('draftReview')
   if(!box)return
   box.hidden=!doc.input||doc.source.startsWith('本机示例')
   if(box.hidden){box.innerHTML='';return}
   const x=doc.plan,parsed=doc.sequence&&MineDraft.parse(doc.input),isLocal=!!parsed&&!!spec
   const lead=doc.explain?'<p class="dWarn">'+esc(doc.explain)+'</p>':''
   let controls='',steps=''
   if(isLocal){
     const {mode,gap,order}=doc.sequence
     const feedback=mode==='feedback'
     controls='<div class="dConfig"><label>启动条件<select id="draftHow"><option value="delay" '+(feedback?'':'selected')+'>固定时间间隔</option><option value="feedback" '+(feedback?'selected':'')+'>上一台运行反馈</option></select></label>'+
      '<label id="draftSecs" '+(feedback?'hidden':'')+'>间隔（秒）<input type="number" min="0.1" max="86400" step=".001" id="draftGap" inputmode="decimal" value="'+esc(gap)+'"></label>'+
      '<label class="dOrder">启动顺序<input id="draftOrder" value="'+esc(order.join('、'))+'" maxlength="170"></label>'+clicks('应用修改','applySeq','','small')+'</div>'
     steps='<div id="dChain">'+order.map((n,i)=>'<span><b>'+esc(n+'号'+parsed.type)+'</b><small>'+esc(i===0?'收到启动信号':feedback?'收到 '+order[i-1]+' 号反馈':'第 '+i*Math.ceil(Math.round(gap*1000)/100)/10+' 秒')+'</small></span>').join('')+'</div>'
   }
   const questions=x.questions.slice(isLocal?1:0).map(q=>'<li>'+esc(q)+'</li>').join('')
   const msg=x.process||x.requirements.map(r=>r.detail).join(' ')||'已提取原文，尚需明确执行条件。'
   const badge=spec?spec.fb.nets.length+' 个网络 · '+points(x).length+' 个点位':'还需确认动作条件'
   const testCount=checklist.filter(q=>q.pass===true).length
   box.innerHTML='<div class="dTop"><b>'+ic('spark')+' 我理解的需求</b><span>'+esc(badge)+'</span><div class="spacer"></div>'+clicks('修改要求','revise','edit','slim')+'</div>'+lead+
     '<p>'+esc(msg)+'</p>'+steps+controls+
     (isLocal?'<p class="dWarn">'+esc(x.questions[0])+'</p>':'')+
     (questions?'<details '+(!spec?'open':'')+'><summary>需要核对的条件（'+(x.questions.length-Number(isLocal))+'）</summary><ol>'+questions+'</ol></details>':'')+
     (!spec?'<label class="dExtra">用一句话补充或纠正理解<textarea id="draftMore" rows="2" maxlength="4000" placeholder="例如，收到启动信号后依次启动，间隔 8 秒。"></textarea></label>':'')+
     '<div class="dAct">'+(spec?(isLocal?clicks('试跑顺控','previewSeq','play','teal'):'')+clicks(checklist.length?'查看验证 '+testCount+' / '+checklist.length:'验证程序','draftTest','check','small'):clicks('补充后重新分析','extend','','teal'))+
     clicks('高级编辑','advanced','','slim')+'</div><div id="draftNote" role="status"></div>'
   if(isLocal){
    $('draftHow').onchange=()=>{$('draftSecs').hidden=$('draftHow').value==='feedback';dirty()}
    const dirty=()=>{cancelDraft();$('draftNote').textContent='参数已更改，请点“应用修改”更新程序和验收用例。'}
    $('draftGap').oninput=dirty;$('draftOrder').oninput=dirty
   }
 }
 function applySeq(){
   if(input()!==doc.input)throw Error('上方要求已变化，请先重新分析。')
   const order=$('draftOrder').value.normalize('NFKC').trim().split(/[,，、\s→>/-]+/).map(Number)
   const mode=$('draftHow').value,gap=mode==='feedback'?doc.sequence.gap:$('draftGap').valueAsNumber
   if(doc.sequence&&JSON.stringify([mode,gap,order])===JSON.stringify([doc.sequence.mode,doc.sequence.gap,doc.sequence.order]))return
   localDraft(doc.input,{mode,gap,order},'已修改试算')
   $('draftNote').textContent='已更新程序、点位和验证结果。'
 }
 function previewSeq(){
   applySeq()
   if(!spec)return
   stopLab();initialize()
   const tag=ref=>spec.ports.find(p=>p.ref===ref)?.tag
   const {order,type}=Object.assign({},MineDraft.parse(doc.input),doc.sequence)
   const group=doc.plan.automation[0]
   const start=tag(group.start)
   signals[start]=true;advance();signals[start]=false;hasRun=true
   const state=()=>group.steps.map((s,i)=>getVal(tag(s.outputs[i]))?order[i]:null).filter(n=>n!=null)
   watch=group.steps.slice(0,6).map((s,i)=>tag(s.outputs[i]))
   let report='0 秒 · '+state().join('、')+' 号收到启动请求'
   const feedback=doc.sequence.mode==='feedback'
   for(let i=0;i<group.steps.length-1;i++){
     const s=group.steps[i],count=feedback?5:Math.ceil(s.holdMs/cycle)
     if(ticks+count>700)break
     for(let k=0;k<count;k++){if(feedback&&k===count-1)signals[tag(s.advance)]=true;advance()}
     report+='\n'+Number(((ticks-1)*cycle/1000).toFixed(3))+' 秒 · '+state().join('、')+' 号收到启动请求'
   }
   const n=state().length
   if(n!==order.length)report+='\n本次仅预览前 700 拍以内的动作，可继续运行。'
   if(feedback)report+='\n试跑时每 0.5 秒模拟一次运行反馈，手动仿真可自行控制。'
   showPanel(5);refresh(true)
   $('draftNote').textContent='逐拍试跑 · '+n+' / '+order.length+' 台'+type+'已发令\n'+report
   $('draftNote').scrollIntoView({block:'nearest'})
 }
 function extend(){
   const more=$('draftMore').value.trim()
   if(!more)return editUnderstanding()
   const text=input()+'\n'+more
   if(text.length>12000)throw Error('文字超过 12000 字，请分成不同工段。')
   protect(text);$('gInput').value=text;sync()
   if(!localDraft(text))generate()
 }

 function receive(value,text,kind,t,auto=false){
   if(kind==='open'){
     const issue=MineDraft.assess(value,text)
     if(issue&&MineDraft.parse(text)){
       localDraft(text,{},'本机补全','模型没有给出可执行的完整顺序，已按原文生成本机试算。')
       return
     }
     if(issue&&typeof value?.unstructured==='string'){
       protect(value.unstructured)
       const fallback=blank()
       fallback.input=text;fallback.source='待核对';fallback.plan.title='工艺理解'
       fallback.plan.process=value.unstructured.slice(0,600)
       fallback.plan.questions=['模型未返回可执行的控制条件。请核对以下文字，直接用中文修改要求。']
       fallback.plan.requirements=OpenLogic.split(text).map((original,i)=>({index:i+1,original,detail:'已提取原文，动作待确认。',refs:[]}))
       fallback.voice={input:text,body:value.unstructured,label:'模型分析原文'}
       setDoc(fallback,0);return
     }
   }
   const time=' · '+t+' 秒';
   if(kind==='advice'||typeof value.unstructured==='string'){
     const body=kind==='advice'?value.advice:value.unstructured;
     if(typeof body!=='string'||!body.trim())throw Error('模型没有返回文字。');
     protect(body);
     previous={doc,text:$('gInput').value,selected,voice};

     voice={input:text,body,label:(kind==='advice'?'自由分析':'返回格式不符，仅保留原文，未生成图表')+time};
     closeBox();showPanel(4,true);return;
   }
   const {_revisionError,...clean}=value
   const next=build(clean,text,'AI 草案'+time);
   const issue=MineDraft.assess(clean,text)
   const short=MineDraft.parse(text)
   if(!issue&&short&&next.plan.automation?.length===1&&next.plan.rules.length===0){
     const m=next.plan.automation[0],refs=new Map(points(next.plan).map(([d,p])=>[d.id+'.'+p.id,p.io]))
     const valid=[m.start,m.stop,m.fault,...m.steps.slice(0,-1).map(s=>s.advance).filter(Boolean)].every(k=>refs.get(k)==='DI')&&
       m.steps.every((s,i)=>s.outputs.length===i+1&&s.outputs.every((v,j)=>refs.get(v)==='DO'&&v===m.steps[j].outputs[j])&&!s.timeoutMs)
     if(valid){
       rememberDraft(next,MineDraft.make(text).settings)
       next.plan.questions.unshift('请核对模型采用的试算条件。修改启动参数后会按界面顺序重新生成本机试算点表。')
     }
   }
   if(issue)next.explain=(_revisionError||'自动检查提示')+' '+issue
   else if(!next.plan.questions.length&&!next.plan.rules.length&&!next.plan.automation?.length)next.plan.questions.push('还需要明确设备动作的触发条件。')

   if(voice?.input===text||voice&&text.startsWith(voice.input+'\n'))next.voice=voice;
   setDoc(next,5)
   if(!spec)showPanel(0)
   if(!auto)$('draftReview').scrollIntoView({block:'nearest'})

 }
 function manual(edit){
   const text=edit?doc.input:input();
   if(!text||!OpenLogic.split(text).length)throw Error('请先写一条工程需求。');
   protect(text);
   const x=edit?doc.plan:blank().plan;
   const join=rows=>rows.map(row=>row.join(' | ')).join('\n');
   const nl=(id,title,val,tip,n)=>'<label class="gLab">'+title+'<textarea rows="'+n+'" spellcheck="false" id="'+id+'" maxlength="350000" placeholder="'+esc(tip)+'">'+esc(val)+'</textarea></label>';
   const show=v=>String(v||'').replace(/[|\n\r]/g,' ');
   const dev=x.devices.map(d=>[d.id,d.name,d.type,d.station].map(show));
   const pts=points(x).map(([d,p])=>[d.id+'.'+p.id,p.name,p.io,p.unit].map(show));
   const rs=x.rules.map(r=>[r.name,r.when.map(b=>b.join(' & ')).join(' / '),r.then,r.text].map(show));
   const lines=OpenLogic.split(text);
   const hints=lines.map((s,i)=>'<div><b>'+(i+1)+'　'+esc(s)+'</b><input id="gLinks'+i+'" placeholder="关联编号，用逗号分隔" aria-label="需求'+(i+1)+'关联编号" value="'+esc(x.requirements[i]?.refs.join(', ')||'')+'"><textarea id="gDetail'+i+'" aria-label="需求'+(i+1)+'说明" rows="2" placeholder="设计说明或待确认原因">'+esc(x.requirements[i]?.detail||'')+'</textarea></div>').join('');
   modal(edit?'编辑通用方案':'手工建模','<div class="gModel"><p>这是高级编辑。顺控已由程序模块生成，不必再填网络。下方示例仅判断运行状态。每行一项，字段用竖线 | 分开。编号用英文字母、数字和下划线，首位不用数字。'+(edit&&input()!==doc.input?'当前编辑原方案，会恢复其原文。':'')+'</p>'+
    field('gTitle','工程名称',edit?x.title:'',90)+nl('gProcess','工艺说明',x.process,'说明工艺和设备关系',2)+
    nl('gDevs','设备编号 | 名称 | 类型 | 控制站',join(dev),'F1 | 主扇 | 风机 | PLC1',3)+
    nl('gPts','设备.点位 | 信号名称 | DI、DO、AI、AO 或 M | 单位（选填）',join(pts),'F1.Run | 运行 | DI\nF1.Fault | 故障 | DI\nF1.Normal | 运行正常 | M',5)+
    nl('gRules','附加开关逻辑（可留空） · 网络名称 | 条件 | 输出点 | 说明',join(rs),'运行正常 | F1.Run & !F1.Fault | F1.Normal | 运行且无故障',3)+
    '<p>&amp; 表示同时成立，/ 表示任选一组，! 表示取反。先按 / 分组，再在组内按 &amp; 连接。只支持同站开关量，输出限 DO 或 M。</p>'+
    '<details><summary>逐条关联原文与图纸</summary><p>例如 F1，F1.Run，R1。R1 表示第一条网络。调整顺序时需同步更新引用。</p>'+hints+'</details>'+
    nl('gIssues','需确认事项，每行一条',x.questions.join('\n'),'例如，现场信号来源需要确认',3)+'</div>',()=>{
    const rows=(id,n)=>MineManual.rows($(id).value,n,({gDevs:'device',gPts:'port',gRules:'rule'})[id]);
    const devices=rows('gDevs',4).map(([id,name,type,station])=>({id,name,type,station,points:[]}));
    const pointRows=rows('gPts',3);
    pointRows.forEach(([ref,name,io,unit=''])=>{
      const a=ref.split('.'),d=devices.find(d=>d.id===a[0]);
      if(!d||a.length!==2)throw Error('点位应写作已列出的设备编号.点名，请检查 '+ref);
      d.points.push({id:a[1],name,io:io.toUpperCase(),unit});
    });
    const rules=rows('gRules',4).map(([name,cond,then,text])=>({name,when:cond.split('/').map(a=>a.split('&').map(s=>s.trim())),then,text}));
    const {added}=MineManual.resolve(devices,rules);
    const requirements=lines.map((l,i)=>({index:i+1,refs:$('gLinks'+i).value.split(/[\s,，、]+/).filter(Boolean),detail:$('gDetail'+i).value.trim()}));
    const raw={tests:edit?doc.plan.tests||[]:[],automation:edit?doc.plan.automation||[]:[],title:$('gTitle').value.trim(),process:$('gProcess').value.trim(),devices,rules,requirements,questions:$('gIssues').value.split('\n').map(s=>s.trim()).filter(Boolean)};
    if(added.length)raw.questions.unshift('已补充仿真点，请核对：'+added.join('、'))
    if(!raw.title)throw Error('请先填写工程名称。');
    const next=build(raw,text,'手工方案');
    if(next.plan.devices.length<devices.length||next.plan.rules.length<rules.length||points(next.plan).length<pointRows.length)throw Error(next.plan.questions.filter(q=>!raw.questions.includes(q)).join(' ')||'存在无效设备、点位或网络，请复核。');
    if(voice?.input===text||voice&&text.startsWith(voice.input+'\n'))next.voice=voice;
    if(added.length)next.explain='已补充 '+added.join('、')+'。只用于离线试算。'
    setDoc(next);
    if(added.length)say('已为示例补充 '+added.length+' 个仿真点。')
   },'校验并更新');
 }
 function useText(){
   if(!voice)return;
   const current=input()||voice.input;
   modal('选入工程需求','<div class="gModel"><p>原需求保留在上方。请删去未经确认的假设、参数和多余段落，再把选中的分析补到需求末尾。这一步不会联网。</p><details class="gMinor"><summary>查看原需求</summary><p>'+esc(current)+'</p></details><textarea id="gChosen" aria-label="要补充的内容" rows="11">'+esc(voice.body)+'</textarea></div>',()=>{
    const chosen=$('gChosen').value.trim();
    if(!chosen)throw Error('请保留需要补充的内容。');
    const next=current+'\n'+chosen;
    if(next.length>12000)throw Error('合计超过 12000 字，请删减补充内容。');
    protect(next);previous={doc,text:$('gInput').value,selected,voice};
    $('gInput').value=next;closeBox();sync();$('gInput').focus();say('已补充到需求，可继续分析或生成工程');
   },'补到需求末尾');
 }
 function packDoc(){
   const obj={...doc,draft:$('gInput').value,voice};protect(JSON.stringify(obj));return obj;
 }
 function restored(obj,src){
   if(!obj||obj.format!==fmt||typeof obj.input!=='string')throw Error('请选择通用工程 JSON，排水泵旧工程请切换排水专用后导入。');
   protect(JSON.stringify(obj));
   const next=obj.input?build(obj.plan,obj.input,src):blank();
   if(obj.sequence&&obj.input&&MineDraft.parse(obj.input)){
     try{const local=MineDraft.make(obj.input,obj.sequence);if(JSON.stringify(local.plan.automation)===JSON.stringify(next.plan.automation)&&JSON.stringify(local.plan.devices)===JSON.stringify(next.plan.devices))rememberDraft(next,local.settings)}catch{}
   }
   if(obj.voice&&typeof obj.voice.body==='string'&&typeof obj.voice.input==='string')next.voice={input:obj.voice.input,body:obj.voice.body,label:'随工程保存的文字分析'};
   setDoc(next,next.voice&&!next.input?4:5);
   if(typeof obj.draft==='string'&&obj.draft.length<=12000)$('gInput').value=obj.draft;sync();
 }
 function stored(){const v=JSON.parse(localStorage.getItem(localKey)||'[]');if(!Array.isArray(v))throw Error('本机工程记录格式有误。');return v}
 function save(){
   const current=packDoc();
   modal('保存到本机','<p class="gDescription">保存一份独立副本，包含当前草稿、原方案与文字分析。仅存于本浏览器，不含 API 配置。换设备请导出 JSON。</p><div class="form">'+field('gName','副本名称',doc.input?doc.plan.title:'新工程',95,'span')+'</div>',()=>{
    const name=$('gName').value.trim();if(!name)throw Error('请输入副本名称');protect(name);
    const list=stored();list.unshift({name,at:new Date().toLocaleString('zh-CN',{hour12:false}),value:current,id:Date.now()});
    try{localStorage.setItem(localKey,JSON.stringify(list))}catch{throw Error('本机存储空间不足或已禁用。请导出 JSON。')}
    closeBox();say('已保存副本，可从“本机工程”调出');
   },'保存副本')
 }
 function projects(){
   const list=stored();
   modal('本机工程','<p class="gDescription">通用工程按副本保存，排水专用工程独立保留。清除浏览器数据前请导出备份。</p>'+list.map((q,i)=>'<div class="gSaved">'+option('g:load:'+q.id,esc(q.name),esc(q.at),'folder')+clicks('移除','del:'+q.id,'','plain small')+'</div>').join('')+(!list.length?noData('还没有副本。在工程需求区点“保存工程”。'):'')+clicks('导入 JSON','import','upload'))
 }
 function paste(){
   const s=input();if(!s)throw Error('先输入对应的工程需求，再粘贴模型方案。');
   modal('导入通用方案','<p class="gDescription">导入与原文对应的设计 JSON，也可展开说明复制给自己的模型。</p><details class="gMinor"><summary>通用工程格式与当前原文</summary><p>'+esc(OpenLogic.system+'\n'+OpenLogic.split(s).map((v,i)=>(i+1)+'. '+v).join('\n'))+'</p></details><textarea class="gPaste" aria-label="粘贴方案" rows="9" maxlength="350000" id="gJson" placeholder="粘贴模型返回的 JSON"></textarea>',()=>{
     let obj;try{obj=JSON.parse($('gJson').value.trim().replace(/^\x60{3}(?:json)?/i,'').replace(/\x60{3}$/,''))}catch{throw Error('请检查 JSON 格式。')}
     setDoc(build(obj,s,'导入方案'))
   },'校验并导入');
 }
 function sheets(x){
   const list=points(x),rows=(names,arr)=>[names.split(' '),...arr];
   const tags=list.map(([d,pt,n,t])=>[n,t,d.station,'',pt.io,pt.unit,d.name,pt.name]);
   return Pack.xlsx([
     {name:'逻辑表',rows:allLogicRows(x)},
     {name:'控制模块',rows:rows('序号 类型 名称 对应需求 控制定义',(x.automation||[]).map((m,i)=>[i+1,m?.kind||'',m?.name||'',(m?.req||[]).toString(),JSON.stringify(m)]))},
     {name:'需求核对',rows:rows('序号 需求原文 关联项 说明',x.requirements.map(q=>[q.index,q.original,q.refs.join('、'),q.detail]))},
     {name:'设备清单',rows:rows('设备编号 名称 类型 站点 信号数',x.devices.map(d=>[d.id,d.name,d.type,d.station,d.points.length]))},
     {name:'IO点表',rows:rows('站点 设备 点位 信号 类型 变量名 数据类型 单位 地址',list.map(([d,p,n,t])=>[d.station,d.name,p.id,p.name,p.io,n,t,p.unit,'']))},
     {name:'WinCC通用变量',rows:rows('变量名 数据类型 站点 地址 信号类型 工程单位 设备名称 注释',tags)},
     {name:'组态王通用变量',rows:rows('变量名 变量类型 站点 寄存器地址 信号类型 工程单位 设备名称 描述',tags.map(([n,t,s,a,i,...tail])=>[n,i==='M'?'内存离散':t==='BOOL'?'I/O离散':'I/O实数',s,a,i,...tail]))},
     {name:'网络说明',rows:rows('网络 名称 条件组 输出 说明',x.rules.map((r,i)=>['R'+(i+1),r.name,r.when.map(b=>b.join(' & ')).join(' / '),r.then,r.text]))},
     {name:'待确认',rows:rows('序号 事项',x.questions.map((q,i)=>[i+1,q]))}
   ])
 }
 function exporting(){
  const note=doc.input!==input()?'当前输入已修改，图纸和点表仍对应上次方案。JSON 同时保留草稿。':'';
  modal('导出通用工程','<p class="gCaution">'+esc(note)+'仅供离线设计复核。地址栏留空，变量表需要按现场版本转换。</p>'+
  (doc.input?option('g:program','博途 LAD 程序包 · V18','选择控制站并导出梯形图 XML、配套源和离线导入工具','ladder')+option('g:zip','设计资料 · ZIP','设备图、梯形图、Excel、CSV、文字说明和可再导入的工程','folder')+option('g:book','点表与需求核对 · Excel','含 WinCC、组态王通用变量和网络说明','table'):'')+
   option('g:json','通用工程 · JSON','保留输入和分析，可重新导入本网页，不含密钥','file')+(voice?option('g:text','文字分析 · TXT','含对应的需求原文','list'):''))
 }
 function pull(kind){
   const title=doc.plan.title.replace(/[\\/:*?"<>|]/g,'_').slice(0,60);
   const note=voice?'\ufeff原始需求\n\n'+voice.input+'\n\n'+voice.label+'\n\n'+voice.body:'';
   const json=JSON.stringify(packDoc(),null,2);
   let data,ext;
   if((kind==='book'||kind==='zip')&&input()!==doc.input)throw Error('需求已修改，请先生成工程或还原原文。');
   if(kind==='book'){data=sheets(doc.plan);ext='.xlsx'}
   else if(kind==='json'){data=json;ext='.json'}
   else if(kind==='text'){data=note;ext='-分析.txt'}
   else {data=Pack.zip({...OpenDraw.files(doc.plan),'控制逻辑表.csv':Pack.csv(allLogicRows(doc.plan)),'通用工程.json':json,'工程点表.xlsx':sheets(doc.plan),...(note?{'文字分析.txt':note}:{})});ext='.zip'}
   const a=document.createElement('a');
   const mime={'.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','.json':'application/json','.zip':'application/zip','-分析.txt':'text/plain;charset=utf-8'};
   a.download=title+ext;a.href=URL.createObjectURL(new Blob([data],{type:mime[ext]}));document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
   if($('modal').open)$('err').textContent='已生成 '+a.download;
 }
 function act(k,a){
  switch(k){
   case 'open':switchMode(false);break;
   case 'pump':switchMode(true);break;
   case 'examples':examplesLab();break;
   case 'help':pump?help():howTo();break;
   case 'projects':projects();break;
   case 'save':save();break;
   case 'load':restored(stored().find(q=>q.id===+a).value,'本机副本');break;
   case 'del':modal('移除本机副本','<p>仅移除此副本，当前打开的内容不变。移除后无法恢复。</p>',()=>{localStorage.setItem(localKey,JSON.stringify(stored().filter(q=>q.id!==+a)));projects()},'确认移除');break;
   case 'manual':manual(false);break;
   case 'useText':useText();break;
   case 'edit':editUnderstanding();break;
   case 'advanced':cancelDraft();manual(true);break;
   case 'applySeq':applySeq();break;
   case 'previewSeq':previewSeq();break;
   case 'revise':cancelDraft();editUnderstanding();break;
   case 'extend':extend();break;
   case 'draftTest':if(input()!==doc.input)throw Error('原文有改动，请先重新分析。');if(doc.sequence)applySeq();checklist=checks();showPanel(7,true);break;
   case 'blank':setDoc(blank());$('gInput').focus();break;
   case 'sample':setDoc(example(+a),5);window.scrollTo(0,0);break;
   case 'plc':exportPLC();break;
   case 'program':if($('modal').open)closeBox();showPanel(5,true);break;
   case 'params':if(doc.sequence){$('draftReview').scrollIntoView({block:'center'});$('draftHow')?.focus()}else parameters();break;
   case 'restore':cancelDraft();$('gInput').value=doc.input;sync();break;
   case 'undo':back();break;
   case 'advice':mineModel.start('advice').catch(error);break;
   case 'make':generate();break;
   case 'panel':showPanel(+a,true);break;
   case 'questions':showPanel(0);$('gQuestions')?.scrollIntoView({block:'center'});break;
   case 'ref':if(/^R\d+$/.test(a)){const b=spec?.blocks.find(b=>b.kind==='logic'&&b.label==='网络 '+a);if(b)goNetwork(b.first-1);else showPanel(5)}else if(a.includes('.')){filter='全部';search=a.replace('.','_');showPanel(2,true)}else{showPanel(1,true);const d=doc.plan.devices.findIndex(d=>d.id===a);$('gView').querySelectorAll('.od-card')[d]?.scrollIntoView({block:'center'})}break;
   case 'export':exporting();break;
   case 'zip':case 'json':case 'book':case 'text':pull(k);break;
   case 'import':modal('导入通用工程',option('g:file','打开工程 JSON','载入本工作台导出的通用方案与需求','upload')+option('g:paste','粘贴模型返回的方案','按当前输入逐条核对','list')+'<p class="gDescription">旧工程请先切到“排水专用”，再点导入。</p>');break;
   case 'file':$('gFile').click();break;
   case 'paste':paste();break;
  }
 }
 $('gFile').onchange=async e=>{
  const f=e.target.files?.[0];e.target.value='';if(!f)return;
  try{
   if(f.size>5*1024*1024)throw Error('文件超过 5 MB，请拆分工程。');
   const raw=JSON.parse(await f.text());restored(raw,'导入工程');
  }catch(e){error(e instanceof SyntaxError?Error('文件不是有效 JSON。'):e)}
 };


 $('draftAuto').onchange=autoSwitch
 $('gInput').oncompositionstart=()=>{writing=true;cancelDraft()}
 $('gInput').oncompositionend=()=>{writing=false;inputDraft()}
 $('gInput').oninput=inputDraft
 $('gInput').addEventListener('blur',()=>{if(!writing&&MineDraft.parse(input())&&input()!==doc.input&&!$('modal').open){clearTimeout(idle);idle=setTimeout(stageDraft,170)}})
 window.addEventListener('pagehide',()=>{cancelDraft();autoClient=null;$('draftAuto').checked=false})
 $('modal').addEventListener('close',()=>{if(!mineModel.sameClient(autoClient)){$('draftAuto').checked=false;autoClient=null}})

 $('gInput').onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter')act('make')};
 $('modal').addEventListener('close',()=>{if(doc)sync()});
 const useDemo=new URLSearchParams(location.search).get('program')==='1';
 if(!useDemo&&new URLSearchParams(location.search).get('trial')!=='feed')localDraft('三台风机顺序启动')
 else setDoc(example(useDemo?samples.length-1:0),5);
 switchMode(new URLSearchParams(location.search).get('mode')==='pump');mineModel.refresh();
 return {act,receive};
})();
