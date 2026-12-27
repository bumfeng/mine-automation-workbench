'use strict';
const $=q=>document.getElementById(q),icons={
 spark:'M10 4Q10 12 2 12Q10 12 10 20Q10 12 18 12Q10 12 10 4Z M18 2v6M15 5h6M19 16v6M16 19h6',
 folder:'M3 6v13a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V8H11L9 5H4a1 1 0 0 0-1 1Z',
 edit:'m4 16 12-12q2-2 4 0t0 4L8 20l-5 1z M14 6l4 4',shield:'M12 2 4 5v7q0 6 8 10 8-4 8-10V5ZM8.5 12l2.5 2.5 5-5',
 download:'M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5',upload:'M12 15V3m-5 5 5-5 5 5M3 15v5h18v-5',
 gear:'M3 6h6m4 0h8M3 12h12m4 0h2M3 18h2m4 0h12M9 4h4v4H9zM15 10h4v4h-4zM5 16h4v4H5z',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9q0-3 3-3t3 3q0 2-2 3-1 .5-1 2m0 3v.2',
 terminal:'M4 3h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM6 8l4 4-4 4m7 0h5',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 magic:'M9.5 3.5Q9 12 2 13q7 1 7.5 8 1-7 8-8-7-1-8-9.5ZM18 2v6m-3-3h6m-2 12v4m-2-2h4',
 cube:'m12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5',
 fit:'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 expand:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
 play:'M6 4l13 8-13 8Z',stop:'M5 5h14v14H5z',
 alert:'M10 5Q12 1 14 5l8 14q1 2-2 2H4q-3 0-2-2ZM12 9v5m0 3v.2',undo:'m8 4-6 6 6 6M2 10h13q6 0 6 6v3',
 chip:'M5 5h14v14H5ZM9 9h6v6H9ZM9 2v3m6-3v3m4 4h3m-3 6h3M9 19v3m6-3v3M2 9h3m-3 6h3',
 ladder:'M3 3v18M21 3v18M3 7h6m6 0h6M3 17h7m4 0h7M9 4v6m6-6v6m-5 4v6m4-6v6',
 table:'M3 4h18v16H3zM3 10h18M3 15h18M9 10v10M15 10v10',
 hmi:'M3 4h18v13H3ZM8 21h8m-4-4v4M6 11h3l2-4 3 7 2-4h2',
 list:'M3 4h18v16H3zM7 8h.2M7 12h.2M7 16h.2M11 8h6m-6 4h6m-6 4h6',
 tag:'M3 3h9l10 10-9 9L3 12ZM8 8h.01',x:'m6 6 12 12M6 18 18 6',
 check:'m4 12 5 5L20 6',file:'M5 2h9l5 5v15H5zM14 2v6h5M9 13h6m-6 4h6',
 link:'M10 14a5 5 0 0 1 0-7l3-3a5 5 0 1 1 7 7l-2 2M14 10a5 5 0 0 1 0 7l-3 3a5 5 0 1 1-7-7l2-2',
 wave:'M2 12h5l3-8 4 16 3-8h5'};
const ic=k=>'<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
document.querySelectorAll('i[data-i]').forEach(e=>e.outerHTML=ic(e.dataset.i));
const btn=(a,name,i='',cls='',extra='')=>'<button data-a="'+a+'" class="'+cls+'" '+extra+'>'+(i?ic(i):'')+name+'</button>';
const option=(a,label,hint,i)=>btn(a,'<div>'+label+'<small>'+hint+'</small></div>',i,'option');
const tabs=[['ladder','梯形图'],['table','I/O 点表'],['list','设备清单'],['tag','组态变量'],['hmi','画面预览']];
const storageKey='mine-auto.share.v2';
let p,sel=1,tab=0,states=[],backup=null,confirmAction,tableFilter='全部',scope='全部',q='',viewIndex=0,toastTimer,initial=true;
const current=()=>p.units[sel-1],st=()=>states[sel-1];
function say(s){clearTimeout(toastTimer);$('toast').textContent=s;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,4100)}
function modal(title,html,action,ok='确认'){
 confirmAction=action;$('mt').textContent=title;$('body').innerHTML=html+'<div class="err" id="err" role="alert"></div>'+(action?'<div class="footBtn">'+btn('close','取消')+btn('confirm',ok,'','teal')+'</div>':'');if(!$('modal').open)$('modal').showModal();$('modal').scrollTop=0;
}
const closeBox=()=>{confirmAction=null;$('modal').close()};
const error=e=>{let msg=e.message||String(e);if($('modal').open){$('err').textContent=msg;$('err').scrollIntoView({block:'nearest'})}else say(msg)};
function save(){try{localStorage.setItem(storageKey,JSON.stringify(p))}catch{say('浏览器未保存本次更改，请导出工程 JSON。')}}
function setProject(next,reset=true){
 const oldPrompt=$('prompt').value;let err=check(next);if(err.length)throw Error(err.slice(0,3).join('。'));
 pumpGroups(next.units);
 backup=dupe(p);p=next;sel=Math.min(sel,p.units.length);scope='全部';tableFilter='全部';q='';save();
 if(reset){sel=1;resetSim();tab=0}
 $('prompt').value=reset?p.input:oldPrompt;if(!reset)states=states.map((s,i)=>calc(p.units[i],s));closeBox();render();
}
function calc(u,s){
 s=TIA.scan(u,s);
 if(s.follow)s.run=s.cmd;
 for(let k of analog){
  const t=byKey(u,k);s[k]=!t?0:!s.run?Math.max(t.min,Math.min(0,t.max)):t.min+(t.max-t.min)*({current:.235,flow:.57,valve:.91,pressure:.46}[k]+.015*((u.line-1)%3+1));
 }
 return s;
}
function resetSim(demo=false){
 states=p.units.map(u=>{
  let s=calc(u,{permit:true,fault:false,start:false,stop:false,run:false,high:false,low:false,follow:true});
  if(demo&&u.line===1){
   if(u.auto)s.high=true;else s.start=true;
   s=calc(u,s);s.start=false;s=calc(u,s);
  }
  return s;
 })
}
function status(s){
 return s.fault?['alarm','故障']:s.run&&s.cmd?['running','运行中']:s.run?['waiting','停令后有反馈']:s.cmd?['waiting','未见反馈']:['idle','已停机'];
}
const lamp=s=>'<span class="state '+status(s)[0]+'"><i class="dot"></i>'+status(s)[1]+'</span>';
const stations=()=>[...new Set(p.units.map(u=>u.station))].sort((a,b)=>+a.slice(3)- +b.slice(3));
function tree(){
 $('project').textContent=p.title;
 $('tree').innerHTML=stations().map(id=>'<div class="plc">'+ic('chip')+'<b>'+id+'</b><small>S7-1200</small></div>'+p.units.filter(u=>u.station===id).map(u=>{
  let s=states[u.line-1];return btn('pick:'+u.line,'<img src="pump.png" alt=""><div class="truncate"><strong>'+esc(u.name)+'</strong><small>'+esc(u.id)+' · '+status(s)[1]+'</small></div><i class="dot"></i>','','machine '+status(s)[0]+(sel===u.line?' active':''))
 }).join('')).join('');
 $('choose').innerHTML=p.units.map(u=>btn('pick:'+u.line,'<i class="dot '+status(states[u.line-1])[0]+'"></i>'+esc(u.id),'',u.line===sel?'active':'')).join('')+'<div class="spacer"></div>'+btn('settings','工程','gear','plain small');
 if(p.units.length>4)$('choose').innerHTML='<select id="selectPump" aria-label="选择设备">'+p.units.map(u=>'<option value="'+u.line+'" '+(u.line===sel?'selected':'')+'>'+esc(u.id)+'　'+esc(u.name)+'　'+status(states[u.line-1])[1]+'</option>').join('')+'</select><div class="spacer"></div>'+btn('settings','工程','gear','plain small');
 if($('selectPump'))$('selectPump').onchange=e=>pick(+e.target.value);
 let cc=ioCounts(p.units);
 $('summary').innerHTML='<div class="bar"><h3>点位统计</h3><div class="spacer"></div><small>'+flat(p).length+' 点</small></div>'+cc.map(([k,n])=>'<div class="count"><span class="mono '+k+'">'+k+'</span>'+explain[k]+'<div class="spacer"></div><b>'+n+'</b></div>').join('');
 $('tokens').innerHTML='<span>'+ic('chip')+stations().length+' 台 PLC</span><span>'+ic('cube')+p.units.length+' 台泵</span><span>'+ic('wave')+cc.slice(0,4).reduce((n,v)=>n+v[1],0)+' 个 I/O 点</span><span>'+ic('ladder')+p.units.length*7+' 个网络</span>';
 $('undo').hidden=!backup;review();
}
function review(){
 let msg=p.warnings.join('。');if(p.origin==='model')msg='已按结构化方案生成，地址按模板分配。'+msg;
 if($('prompt').value.trim()!==p.input)msg='指令已修改，下面仍显示上一次生成的工程。';
 $('review').hidden=!msg;$('review').textContent=msg;
}
function sendView(){
 $('plant').contentWindow?.postMessage({kind:'pump-state',selected:sel,units:p.units.map((u,i)=>({...states[i],id:u.id,line:u.line,name:u.name,pressure:byKey(u,'pressure')?states[i].pressure:null,lo:byKey(u,'pressure')?.min,hi:byKey(u,'pressure')?.max,flow:byKey(u,'flow')?states[i].flow:null,valve:byKey(u,'valve')?states[i].valve:null}))},location.protocol==='file:'?'*':location.origin)
}
function pick(i){
 if(!p.units[i-1])return;sel=+i;render();
 const chip=$('choose').querySelector('.active');if(chip)$('choose').scrollLeft=chip.offsetLeft-55;
 if(tab===4){const w=$('diagram'),svg=w.querySelector('svg');w.scrollTop=svg.clientWidth/1040*(sel-1)*193}
}
window.addEventListener('message',e=>{
 if(e.source!==$('plant').contentWindow||!e.data||location.protocol!=='file:'&&e.origin!==location.origin)return;
 if(e.data.kind==='pump-ready'){$('toggle3d').textContent=e.data.mode==='2d'?'切换三维':'切换二维';$('viewname').textContent=e.data.mode==='2d'?'泵房仿真 · 二维模式':'三维泵房';sendView()}
 if(e.data.kind==='pump-select'&&Number.isInteger(e.data.line)&&!!p.units[e.data.line-1])pick(e.data.line)
});
const switcher=(k,name,s)=>'<label class="switch"><input type="checkbox" data-sim="'+k+'" '+(s[k]?'checked':'')+'>'+name+'</label>';
function controls(){
 const offset=Math.floor((sel-1)/3)*3,grouping=$('grouping');
 grouping.hidden=p.units.length<=3;
 grouping.innerHTML=grouping.hidden?'':'<span>泵组</span><select id="pumpGroup" aria-label="切换泵组">'+Array.from({length:Math.ceil(p.units.length/3)},(_,idx)=>'<option value="'+(idx*3+1)+'" '+(offset===idx*3?'selected':'')+'>第 '+(idx+1)+' 组</option>').join('')+'</select>'+p.units.slice(offset,offset+3).map(unit=>btn('pick:'+unit.line,esc(unit.id),'','small '+(unit.line===sel?'active':''))).join('');
 if(!grouping.hidden)$('pumpGroup').onchange=e=>pick(Number(e.target.value));
 let u=current(),s=st();
 let analogVals=u.points.filter(t=>t.kind==='AI').map(t=>'<div><small>'+t.label+'</small><span><b>'+s[t.key].toFixed(t.key==='pressure'?2:t.key==='valve'?0:1)+'</b> <em>'+t.unit+'</em></span></div>').join('');
 $('controls').innerHTML='<div class="bar"><h2>'+esc(u.id+' · '+u.name)+'</h2><div class="spacer"></div>'+lamp(s)+'</div>'+
  (analogVals?'<div class="meter">'+analogVals+'</div>':'')+simButtons(s)+
  '<div class="simStrip"><span>命令 <b>'+Number(s.cmd)+'</b></span><span>运行反馈 <b>'+Number(s.run)+'</b></span><span>报警 <b>'+Number(s.alarm)+'</b></span></div>'+
  '<div class="simDetails">'+switcher('permit','运行许可',s)+(u.auto?switcher('high','高液位',s)+switcher('low','低液位',s):'')+switcher('follow','模拟反馈跟随命令',s)+(!s.follow?switcher('run','运行反馈',s):'')+'</div>'+
  (s.fault||!s.permit||s.low||(!s.cmd&&s.req)?'<p class="fileNote">'+(s.fault?'故障中，已撤销命令。':!s.permit?'运行许可未满足。':s.low?'低位有效，禁止启泵。':'请求仍有效，请先取消高液位，再重新触发。')+'</p>':'')+
  '<div class="bar"><small>信号均为模拟值</small><div class="spacer"></div>'+btn('resetSim','复位仿真','undo','plain small')+'</div>';
}
function simButtons(s){return '<div class="simBtns">'+btn('sim:start','模拟启动','play','go')+btn('sim:stop','模拟停止','stop')+btn('sim:fault',s.fault?'清除故障':'模拟故障','alert','danger'+(s.fault?' on':''))+'</div>'}
function simulate(key,value){
 let s=st(),u=current();
 if(key==='fault')s.fault=!s.fault;
 else if(key==='start'||key==='stop')s[key]=true;
 else s[key]=!!value;
 s=calc(u,s);
 if(key==='start'||key==='stop'){s[key]=false;s=calc(u,s)}
 states[sel-1]=s;
 if(key==='start'&&!s.cmd)say(s.fault?'故障未清除':!s.permit?'缺少运行许可':s.low?'低位开关有效':'请先释放启动需求再重新触发');
 redrawSim()
}
function redrawSim(){
 tree();controls();sendView();
 if(tab===0)$('lad').innerHTML=drawLadder(current(),st(),'live');
 if(tab===4){let x=$('diagram').scrollLeft,y=$('diagram').scrollTop;screenPage();$('diagram').scrollLeft=x;$('diagram').scrollTop=y}
}
function render(){
 tree();controls();
 $('tabs').innerHTML=tabs.map(([i,t],n)=>btn('tab:'+n,t,i,n===tab?'active':'')).join('');
 $('desk').className=tab===0?'':'full';$('sim').hidden=tab!==0;
 [ladderPage,pointsPage,devicesPage,tagsPage,screenPage][tab]();sendView();
}
const panel=(s,b='')=>'<div class="panelTitle"><h2>'+s+'</h2><div class="spacer"></div>'+b+'</div>';
function ladderPage(){
 let u=current();
 $('page').innerHTML=panel(esc(u.id)+' <span style="font-weight:400;color:#698095">/</span> 控制逻辑 <span class="badge">LAD</span>',btn('scl','查看 SCL','','plain small')+btn('download:lad',ic('download'),'','plain','aria-label="下载梯形图" title="下载梯形图"'))+
 '<div class="scroll ladder" id="lad">'+drawLadder(u,st(),'live')+'</div><div class="legend"><span><span class="mono">—</span> 导通</span><span>斜线为逻辑取反</span><span>点触点可改变量</span></div>';
}
function toTable(rows){return '<div class="scroll tableWrap"><table><thead><tr>'+rows[0].map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(1).map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
const opts=(list,v)=>list.map(x=>'<option '+(v===x?'selected':'')+' value="'+esc(x)+'">'+esc(x)+'</option>').join('');
function pointsPage(){
 $('page').innerHTML=panel('I/O 点位与内部变量',btn('import','导入点表','upload','plain small')+btn('download:book','Excel','download','plain small'))+
 '<div class="tools"><select id="scope" aria-label="选择泵">'+opts(['全部',...p.units.map(u=>u.id)],scope)+'</select><select id="kind" aria-label="点位类型">'+opts(['全部',...kinds],tableFilter)+'</select><input id="find" type="search" placeholder="查信号、变量、地址" value="'+esc(q)+'"><span class="spacer"></span><span class="hint" id="matched"></span></div><div id="matches"></div><p class="hint pad">DI、DO 表示开关量输入、输出，AI、AO 表示模拟量输入、输出。M 为内部变量，不占用现场端子。地址与量程需按图纸复核。</p>';
 $('scope').onchange=e=>{scope=e.target.value;showPoints()};$('kind').onchange=e=>{tableFilter=e.target.value;showPoints()};$('find').oninput=e=>{q=e.target.value;showPoints()};showPoints();
}
function showPoints(){
 let rows=flat(p).filter(({u,t})=>(scope==='全部'||u.id===scope)&&(tableFilter==='全部'||t.kind===tableFilter)&&[u.name,u.id,u.station,t.label,t.address,t.name].join(' ').toLowerCase().includes(q.trim().toLowerCase()));
 $('matched').textContent='共 '+rows.length+' 点';
 $('matches').innerHTML='<div class="scroll tableWrap"><table><thead><tr>'+['','信号','位号','PLC 站','点类','PLC 变量名','地址','类型','量程','说明'].map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(({u,t})=>'<tr><td>'+btn('point:'+u.line+':'+t.key,'编辑','','plain small')+'</td><td>'+t.label+'</td><td>'+esc(u.id)+'</td><td>'+u.station+'</td><td><span class="kind '+t.kind+'">'+t.kind+'</span></td><td class="mono">'+esc(t.name)+'</td><td class="mono">'+esc(t.address)+'</td><td>'+t.type+'</td><td>'+(t.kind==='AI'?t.min+'–'+t.max+' '+t.unit:'0 / 1')+'</td><td>'+t.note+'</td></tr>').join('')+'</tbody></table></div>'+(!rows.length?'<p class="pad hint">当前筛选条件下没有点位。</p>':'');
}
function devicesPage(){
 let names=['设备清单','三维绑定','报警表'];
 $('page').innerHTML=panel('设备清单',btn('settings','设备设置','gear','plain small')+btn('download:plan','三维方案','download','plain small'))+'<div class="tools"><div class="tabs2">'+names.map((n,i)=>btn('switch:'+i,n,'','small '+(i===viewIndex?'active':''))).join('')+'</div></div>'+toTable(sections(p)[names[viewIndex]])+'<div class="pad hint">下载三维方案后可在原 PumpStudio 三台 PLC 版导入。导出的 IP 仅作占位，接口待确认，未配置真实采集节点。</div>';
}
function tagsPage(){
 let names=['WinCC通用变量','组态王通用变量','画面对象'];
 $('page').innerHTML=panel('组态变量',btn('download:csv','当前 CSV','download','plain small'))+'<div class="tools"><div class="tabs2">'+['WinCC','组态王','画面对象'].map((n,i)=>btn('switch:'+i,n,'','small '+(i===viewIndex?'active':''))).join('')+'</div></div>'+toTable(sections(p)[names[viewIndex]])+'<p class="hint pad">通用映射表按 PLC 变量生成。实际导入前，需用目标软件导出的样表核对连接名称、驱动、地址格式、数据类型和采集周期。</p>';
}
function screenPage(){
 $('page').innerHTML=panel('泵房组态预览',btn('download:hmi','画面快照','download','plain small'))+'<div class="hmiWrap scroll" id="diagram">'+HMI.svg(p,states)+'</div><div class="pad"><div class="unitrow">'+p.units.map(u=>btn('pick:'+u.line,esc(u.id+' · '+u.name),'','small '+(sel===u.line?'active':''))).join('')+'</div><div style="max-width:445px">'+simButtons(st())+'</div><p class="hint">按运行反馈显示状态。可在梯形图页改变液位、许可和反馈。画面仅作仿真，变量绑定见组态变量页。</p></div>';
}
