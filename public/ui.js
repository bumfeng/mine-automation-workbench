'use strict';
const field=(id,title,v,max=48,wide='',type='text')=>'<label class="'+wide+'">'+title+'<input id="'+id+'" type="'+type+'" value="'+esc(v)+'" maxlength="'+max+'" autocomplete="off"></label>';
function editPoint(line,k){
 let nx=dupe(p),u=nx.units[line-1],t=byKey(u,k);
 modal(u.id+' · '+t.label,'<p class="hint">'+u.station+'　'+t.kind+' / '+t.type+'　'+esc(t.note)+'</p><div class="form">'+
  field('symbol','PLC 变量名',t.name,48,'span')+field('addr','地址',t.address,18,'span')+
  (t.kind==='AI'?['min','max','rawMin','rawMax'].map((a,i)=>field(a,['工程下限 · '+t.unit,'工程上限 · '+t.unit,'原始下限','原始上限'][i],t[a],18,'','number')).join(''):'')+'</div><p class="hint">修改会同步到程序草案、组态表和三维绑定。只检查地址格式与项目内冲突。</p>',()=>{
  t.name=$('symbol').value.trim();t.address=normalizeAddr($('addr').value);
  if(t.kind==='AI')for(let a of ['min','max','rawMin','rawMax']){if($(a).value==='')throw Error('量程不能为空');t[a]=Number($(a).value)}
  let y=document.querySelector('.tableWrap')?.scrollTop||0,ladY=$('lad')?.scrollTop||0;
  let prev=[scope,tableFilter,q];
  setProject(nx,false);[scope,tableFilter,q]=prev;
  if(tab===1){pointsPage();document.querySelector('.tableWrap').scrollTop=y}
  if(tab===0)$('lad').scrollTop=ladY;
  redrawSim();say('已更新 '+t.name)
 },'保存并同步');
}
function settings(){
 modal('工程与设备设置','<div class="form">'+field('title','工程名称',p.title,36,'span')+
 p.units.map((u,i)=>'<h3 class="span">泵位 '+u.line+' · '+(u.auto?'高启低停 + 按钮':'按钮启停')+'</h3>'+field('nm'+i,'设备名称',u.name,28,'span')+field('id'+i,'位号',u.id,16)+'<label>所属控制器<select id="plc'+i+'">'+opts(Array.from({length:32},(_,i)=>'PLC'+(i+1)),u.station)+'</select></label>').join('')+'</div><p class="hint">位号变更将同步替换变量名中原有的位号前缀。修改台数、控制类型或仪表时，请重新输入指令生成。</p>',()=>{
  const nx=dupe(p);nx.title=$('title').value.trim();if(!nx.title)throw Error('请填写工程名');
  nx.units.forEach((u,i)=>{let old=u.id;u.name=$('nm'+i).value.trim();u.id=$('id'+i).value.trim();u.station=$('plc'+i).value;
   if(!u.name)throw Error('设备名称不能为空');
   for(let t of u.points)if(t.name.startsWith(old+'_'))t.name=u.id+t.name.slice(old.length)
  });setProject(nx,false);say('设备信息已同步')
 },'保存设置')
}
function generate(nx){
 if(!nx)nx=parseInstruction($('prompt').value.trim(),p.title);
 let errs=check(nx);
 if(errs.length)throw Error(errs[0]);
 let card=nx.units.map(u=>'<div class="checkRow"><div><strong>'+esc(u.id)+'　'+esc(u.name)+'</strong><span>'+esc(u.station)+'　'+u.points.length+' 点</span></div><p>'+(u.auto?'高启低停 + 按钮':'按钮启停')+'　采集'+(u.points.filter(t=>t.kind==='AI').map(t=>esc(t.label)).join('、')||'项为空')+'</p></div>').join('');
 modal('核对生成内容','<p class="summaryText"><b>'+(nx.origin==='model'?'AI 结构化方案':'本机规则')+'</b>　'+nx.units.length+' 台泵　'+new Set(nx.units.map(u=>u.station)).size+' 台 PLC　'+flat(nx).length+' 点</p><div class="checkList">'+card+'</div>'+'<p class="fileNote">各泵独立运行。停止、故障或许可消失时撤销命令。启动请求须先释放再触发。运行反馈仅显示，不参与超时判断。</p>'+
 (nx.warnings.length?'<div class="warning">'+nx.warnings.map(esc).join('<br>')+'</div>':'')+
 '<p class="hint">仅生成以上规则，未识别的内容不会进入程序。应用后按模板重建当前点位和地址，可撤销一步。</p>'+btn('download:json','先备份当前工程','download','small'),()=>{
  setProject(nx);say('已生成 '+nx.units.length*7+' 个梯形图网络和 '+flat(nx).length+' 个点位')
 },nx.warnings.length?'仅生成所列规则':'生成并查看')
}
function importDialog(){
 modal('导入工程或点表',option('file','选择本地文件','工程 JSON 或 Excel、CSV、TSV 点表，最大 8 MB','upload')+option('paste','粘贴变量表','直接粘贴从 Excel 复制的表头和数据行，也可输入逗号分隔的内容','list')+option('download:sample','下载当前点位模板','可在 Excel 里替换变量名、地址和量程后导入','table')+'<div class="paper"><h3>识别规则</h3><p class="hint">优先读取“点位总表”。建议使用设备位号、信号、变量名、地址四列。信号可写“运行反馈”“故障反馈”“电机电流”等。也能按已有变量名或地址匹配。</p><p class="hint">未标设备位号且有多个匹配时，按当前选中的 '+esc(current().id)+' 处理。导入前会显示变更。只读取已有信号，公式仅读取保存结果。旧版 XLS 请另存为 XLSX。</p></div>');
}
$('importfile').onchange=async e=>{
 let f=e.target.files[0];e.target.value='';if(!f)return;
 loadTable(f);
};
async function loadTable(f){
 try{
  if(f.size>8*1024**2)throw Error('文件请控制在 8 MB 以内。');
  if(/\.json$/i.test(f.name)){
   let nx=restore(JSON.parse((await f.text()).replace(/^\uFEFF/,'')));
   modal('载入已有工程','<p>'+esc(nx.title)+' · '+nx.units.length+' 台泵 · '+flat(nx).length+' 点</p><p class="hint">当前工程会被替换，可撤销一步。</p>',()=>{setProject(nx);say('已打开工程')},'打开工程');return
  }
  let res=mapped(await Pack.read(f),p,sel),err=check(res.copy);
  let list='<p>'+esc(res.sheet)+' · 匹配 '+res.found+' 行，跳过 '+res.skip+' 行，共 '+res.changes.length+' 处变更。</p><div class="notes">'+res.changes.map(esc).join('<br>')+'</div>';
  if(err.length)modal('请先解决冲突',list+'<div class="warning">'+err.slice(0,6).map(esc).join('<br>')+'</div>');
  else if(!res.changes.length)modal('无需更改',list);
  else modal('核对点表变更',list+'<p class="hint">只应用列出的变更，其他点位均保留。模拟信号将复位。</p>',()=>{setProject(res.copy);say('已应用 '+res.changes.length+' 处变更')},'应用变更');
 }catch(e){error(e)}
};
function exDialog(){
 modal('导出工程',($('prompt').value.trim()!==p.input?'<p class="warning">当前指令有更改，导出的是上一次生成的内容。</p>':'')+
 option('download:all','完整工程草案 · ZIP','梯形图、博途 XML / SCL、Excel、组态和三维方案','folder')+
 option('download:book','工程点表 · Excel','设备、点位、DIO、模拟量、WinCC、组态王、报警、绑定和复核','table')+
 option('download:json','可编辑工程 · JSON','重新导入本工作台，继续编辑','file')+
 option('download:plan',p.units.length>3?'PumpStudio 分组三维方案 · ZIP':'PumpStudio 三维方案 · JSON','每三台一份 JSON。组内站号限 PLC1 至 PLC3，原站号见站名。IP 为示例','cube')+
 option('download:lad','当前设备梯形图 · SVG',esc(current().id)+' 的 7 个网络，可在浏览器中打开','ladder')+
 option('download:hmi','当前组态画面 · SVG','保留当前仿真状态和设备变量标记','hmi')+
 '<p class="hint">导出文件含点位信息，请妥善保管。博途交换草案按 V18 格式示例生成，未经厂商软件导入或编译。请勿在正式工程中试导。</p>')
}
function download(kind){
 let errs=check(p);if(errs.length)throw Error(errs[0]);
 let title=p.title.replace(/[\\/:*?"<>|]/g,'_'),name,bytes,mime='application/octet-stream';
 if(kind==='all'){bytes=Pack.zip(projectFiles(p,states));name=title+'-工程草案.zip';mime='application/zip'}
 if(kind==='book'||kind==='sample'){let obj=sections(p);bytes=asBook(kind==='book'?obj:{'点位总表':obj['点位总表']});name=title+(kind==='book'?'-工程点表':'-点位模板')+'.xlsx';mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}
 if(kind==='plan'&&p.units.length>3){bytes=Pack.zip(groupFiles(p.units));name=title+'-分组三维方案.zip';mime='application/zip'}
 else if(kind==='json'||kind==='plan'){bytes=JSON.stringify(kind==='json'?p:pumpGroups(p.units)[0],null,2);name=title+(kind==='json'?'-工作台工程':'-三维泵房')+'.json';mime='application/json'}
 if(kind==='lad'||kind==='hmi'){name=title+(kind==='lad'?'-'+current().id+'-梯形图':'-组态画面')+'.svg';bytes=kind==='lad'?ladderSheet(current()):HMI.svg(p,states);mime='image/svg+xml'}
 if(kind==='csv'){let key=['WinCC通用变量','组态王通用变量','画面对象'][viewIndex];name=key+'.csv';bytes=Pack.csv(sections(p)[key]);mime='text/csv;charset=utf-8'}
 if(!bytes)throw Error('未生成文件');
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type:mime}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 if($('modal').open)$('err').innerHTML='<span style="color:var(--teal)">已生成 '+esc(name)+'</span>';else say('已生成 '+name);
}
function help(){
 modal('排水专用说明','<div class="paper">'+(location.protocol==='https:'?'<a href="/manual.pdf" rel="noopener" target="_blank">查看 10 页图文说明书（PDF）</a>':'')+'<h3>从一句话开始</h3><p>选一个示例，修改台数、分站、启停方式和仪表，点“生成工程”。本机用固定规则识别 1 至 32 台独立排水泵，支持按钮启停和高启低停。先看生成摘要，逐项核对。</p><h3>AI 解析</h3><p>点“API 设置”，选择服务商并核对地址。填写密钥后点“读取模型”，选择对话模型并测试。也能手填准确的模型 ID。可加密保存在本机。点“AI 解析”后核对发送内容和接收方。模型逐泵整理需求，模板生成梯形图和程序草案。生成前先备份，未列出的规则不会生效。用 AI 做过逐泵配置后，再点“生成工程”将按本机统一模板重建，请优先修改已有工程。</p><h3>做一次仿真</h3><p>在梯形图页选择泵。先点模拟停止，取消高液位后再点模拟启动。模拟故障会撤销命令。清故障后需新的启动请求。取消“模拟反馈跟随命令”，可单独测试有命令、无反馈。</p><h3>换成自己的变量</h3><p>点图里的触点、线圈或点表编辑。也可导入点表批量替换。AI 方案允许各台泵使用不同启停方式和采集项，M 位表示程序内部记忆。一个网络就是梯形图中的一段逻辑。SCL 是同一段控制逻辑的文字写法。</p><h3>打开三维方案</h3><p>下载三维方案，在原 PumpStudio 三台 PLC 版的方案菜单打开。超过三台先解压，再按每组三台分别打开 JSON。三维站号按组映射为 PLC1 至 PLC3，原站号见站名和组内站号对照表。只传递布局、信号和地址，不传输实时值。图形加速不可用时显示二维示意。</p><h3>工程边界</h3><p>所有模拟值均为示例。各输入用 1 表示有效，M 位应为非保持且初值为 0。无超时、急停、安全回路、故障锁存、主备轮换或现场控制。通用变量表和 SVG 预览不含 WinCC、组态王原生工程。编译、硬件组态、联锁与验收需另行核对。</p><h3>分享与保存</h3>点“分享”可复制公开网址或保存二维码。标准版显示三维模型，轻量版先显示二维。两个入口都只分享网页。<p>当前工程保存在本浏览器。换设备或清理数据前请先导出工程 JSON。请用脱敏样例试用，真实点表应在获准的内网本机处理。</p>'+(location.protocol==='https:'?'<p><a href="/v1/index.html" target="_blank" rel="noopener">打开 1.0 三泵版</a></p>':'')+'</div>')
}
function action(name){
 let [k,x,y]=name.split(':');
 switch(k){
 case 'g':Studio.act(x,y);break;
 case 'retryAI':mineModel.start(x).catch(error);break;
 case 'apiConfig':case 'swapYlai':case 'checkLine':case 'getModels':case 'apiTest':case 'runTest':case 'apiClear':case 'apiLock':mineModel.action(k);break;
 case 'model':mineModel.start().catch(error);break;
 case 'pastePlan':pastePlan();break;
 case 'share':showLink($('toggle3d').textContent.includes('三维'));break;
 case 'linkView':showLink(+x);break;
 case 'copyLink':copyDesk();break;
 case 'sendLink':shareDesk();break;
 case 'saveCode':saveDeskCode();break;
 case 'pick':pick(+x);break;
 case 'tab':tab=+x;viewIndex=0;render();$('tabs').children[tab].scrollIntoView({block:'nearest',inline:'nearest'});break;
 case 'undo':if(backup){let nx=backup;setProject(nx);backup=null;tree();say('已撤销上一次工程更改')}break;
 case 'sim':simulate(x);break;
 case 'resetSim':resetSim();redrawSim();say('所有泵的仿真状态已复位');break;
 case 'dimension':openView($('toggle3d').textContent.includes('二维'));break;
 case 'fit':$('plant').contentWindow.postMessage({kind:'pump-fit'},'*');break;
 case 'large':document.body.classList.toggle('bigSim');break;
 case 'settings':settings();break;
 case 'help':help();break;
 case 'examples':modal('选择指令示例',examples.map((s,i)=>option('example:'+i,['三泵分站 · 高启低停','单泵手动 · 指定地址','双泵共站 · 液位控制','单泵指定 PLC','五泵共站 · 高启低停','八泵分站 · 高启低停'][i],s,'terminal')).join('')+'<p class="hint">示例只会填入指令框，点“生成工程”后再核对。</p>');break;
 case 'example':$('prompt').value=examples[x];closeBox();review();$('prompt').focus();break;
 case 'generate':generate();break;
 case 'point':editPoint(+x,y);break;
 case 'close':closeBox();break;
 case 'confirm':confirmAction?.();break;
 case 'import':importDialog();break;
 case 'paste':{
  const u=current(),a=byKey(u,'run'),b=byKey(u,'fault');
  const sample=['设备位号,信号,变量名,地址',u.id+',运行反馈,'+a.name+','+a.address,u.id+',故障反馈,'+b.name+','+b.address].join('\n');
  modal('粘贴变量表','<p class="hint">复制时请带表头。下方已填入当前泵的两个信号，可以直接修改，或整段替换。变量名请用英文字母、数字和下划线。</p><textarea id="pasteData" aria-label="变量内容" maxlength="100000" rows="7" style="width:100%;padding:10px;line-height:1.7;border:1px solid #cbd8e0;border-radius:8px">'+esc(sample)+'</textarea>',()=>{
   const s=$('pasteData').value.trim().replace(/，/g,',');
   loadTable(new File([s],'粘贴点表.csv',{type:'text/csv'}));
  },'匹配变量');break}
 case 'file':$('importfile').click();break;
 case 'export':exDialog();break;
 case 'switch':viewIndex=+x;(tab===2?devicesPage:tagsPage)();break;
 case 'download':download(x);break;
 case 'scl':{let u=current();modal('SCL 逻辑草案 · '+u.id,'<p class="hint">与梯形图使用同一逻辑。两种表示只选一种做离线验证。</p><pre>'+esc(TIA.files(u)['FC_'+u.id+'.scl'])+'</pre>');break}
 }
}
document.addEventListener('click',e=>{
 let b=e.target.closest('[data-a]'),t=e.target.closest('[data-point]');
 try{if(b)action(b.dataset.a);else if(t)editPoint(sel,t.dataset.point)}catch(e){error(e)}
});
document.addEventListener('change',e=>{if(e.target.dataset.sim)simulate(e.target.dataset.sim,e.target.checked)});
$('prompt').oninput=review;
$('prompt').onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){try{generate()}catch(e){error(e)}}};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('modal').open)document.body.classList.remove('bigSim')});
try{let raw=localStorage.getItem(storageKey)||localStorage.getItem('mine-auto.share.v1');if(raw){p=restore(JSON.parse(raw));initial=false}}catch{say('浏览器缓存不可用，已显示本机示例。')}
if(!p)p=parseInstruction(examples[0]);
$('prompt').value=p.input;resetSim(initial);render();
function openView(flatMode){$('plant').src=flatMode?'viewer/light.html#flat':'viewer/index.html'}
