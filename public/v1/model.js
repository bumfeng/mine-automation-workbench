'use strict';
const examples=[
 '3 台排水泵，各接一台 S7-1200。高液位启泵，低液位停泵，故障停机报警。采集电流、压力、流量和阀门开度。',
 '1 台水泵，手动启停，故障停机报警。启动 I0.0，停止 I0.1，运行反馈 I0.4，启动输出 Q0.0，采集电流和压力。',
 '2 台排水泵，共用一台 PLC，高水位启动，低水位停止，故障停机，采集压力和流量。',
 '1 台排水泵，接 PLC2，按钮启停，故障停泵报警，采集电流、压力、流量。'
];
const dict={
 start:['启动请求','DI',0,'Start','1 表示请求启动，按下后释放'],
 stop:['停止请求','DI',1,'Stop','1 表示请求停止，停机优先'],
 permit:['运行许可','DI',2,'Permit','1 表示外部条件正常，失去许可撤销命令'],
 fault:['故障反馈','DI',3,'Fault','1 表示故障，停机并报警'],
 run:['运行反馈','DI',4,'Run','1 表示已运行，独立于输出'],
 high:['高位开关','DI',5,'High','1 表示到达高位，产生启动需求'],
 low:['低位开关','DI',6,'Low','1 表示到达低位，禁止运行'],
 cmd:['启泵命令','DO',0,'Cmd','保持型命令，1 表示请求设备运行'],
 current:['电机电流','AI',0,'Current','电流采集','A',300],
 pressure:['出口压力','AI',1,'Pressure','压力采集','MPa',1.6],
 flow:['瞬时流量','AI',2,'Flow','流量采集','m³/h',300],
 valve:['阀门开度','AI',3,'Valve','阀位反馈，未包含控制输出','%',100],
 req:['启动需求','M',0,'Req','按钮信号或高位开关'],
 ok:['条件满足','M',1,'OK','许可有效，未停止、无故障，自动方案还需未到低位'],
 hold:['运行保持','M',2,'Hold','出现新的启动需求后自保持，失去条件则清除'],
 alarm:['故障报警','M',3,'Alarm','跟随故障反馈，不锁存'],
 armed:['允许再启','M',4,'Armed','上一周期启动需求为 0'],
 prev:['上次需求','M',5,'Prev','记忆一个扫描周期的需求']
};
const analog=['current','pressure','flow','valve'];
const signalName={run:'水泵 · 运行',fault:'水泵 · 故障',current:'电机 · 电流',flow:'流量计 · 流量',pressure:'压力表 · 压力',valve:'电动阀 · 开度'};
const pad=i=>String(i).padStart(2,'0'), dupe=o=>JSON.parse(JSON.stringify(o)), flat=p=>p.units.flatMap(u=>u.points.map(t=>({u,t}))),byKey=(u,k)=>u.points.find(t=>t.key===k);
const kinds=['DI','DO','AI','AO','M'],explain={DI:'开关量输入',DO:'开关量输出',AI:'模拟量输入',AO:'模拟量输出',M:'内部变量'};
function buildUnit(line,station,auto,ai,id='P'+pad(line)){
 let name=line+' 号排水泵';
 const points=Object.entries(dict).filter(([k,v])=>((k!='high'&&k!='low')||auto)&&(v[1]!='AI'||ai.includes(k))).map(([key,[label,kind,i,suffix,note,unit='',max=1]])=>{
  let address=({DI:'%I'+(line-1)+'.'+i,DO:'%Q'+(line-1)+'.'+i,AI:'%IW'+(64+(line-1)*8+i*2),M:'%M'+(99+line)+'.'+i})[kind];
  return {key,label,kind,name:id+'_'+suffix,address,type:kind==='AI'?'Int':'Bool',unit,note,min:0,max,rawMin:0,rawMax:kind==='AI'?27648:1};
 });
 return {line,station,id,name,auto,points};
}
const aliases={start:'启动请求|启泵请求|启动按钮|起动按钮|启动输入|启动|启动信号|开泵按钮',stop:'停止请求|停止按钮|停机请求|停止输入|停止|停机|停泵按钮',permit:'运行许可|外部许可|允许启动|许可',run:'运行反馈|运行信号|运转反馈|反馈',fault:'故障反馈|故障信号|故障输入|故障',cmd:'启泵命令|启泵输出|启动命令|启动输出|运行命令|运行输出|控制输出|输出',high:'高位开关|高水位|高液位|高位',low:'低位开关|低液位|低水位|低位',current:'电机电流|电流',pressure:'出口压力|压力',flow:'瞬时流量|流量',valve:'阀门开度|阀位|开度'};
function normalizeAddr(x){let s=String(x).trim().toUpperCase().replace(/^%/,'');return s?'%'+s:''}
function parseInstruction(input,title='井下排水泵房'){
 let s=input.normalize('NFKC').replace(/\s+/g,'').replace(/[一二两三四五六七八九十]/g,x=>'011223456789X'['零一壹二两三四五六七八九十'.indexOf(x)]).replace(/X台/g,'10台');
 if(!s.includes('泵'))throw Error('这版支持排水泵。请写明几台泵和控制要求，或选用示例。');
 let qty=s.match(/(\d+)(?:台|套|组|个)(?:井下|矿用|主|卧式|离心|潜水|排水|水|污水|排污|清水|消防|增压|软启|循环|供水|深井)*泵/);
 let named=s.match(/(\d+)号(?:排水|水)?泵/),n=qty?+qty[1]:1;
 if(n<1||n>3||(!qty&&/(\d{2,}|[4-9])台/.test(s)))throw Error('本版沿用原三泵模型，每个工程支持 1 至 3 台泵。');
 let multiple=/(各接|各自|每台泵?1台|分别接|独立PLC|分[开别]控制)/i.test(s);
 let plc=s.match(/(\d+)台(?:西门子)?(?:PLC|S7[-]?1200)/i);
 let count=multiple?n:plc?Number(plc[1]):1;
 if(count<1||count>n||count>3)throw Error('PLC 数量应在 1 与水泵台数之间。请核对分站方式。');
 const which= !multiple&&!plc&&s.match(/(?:接入?|连接到?|使用|绑定|属于|挂在|^)(?:第)?PLC(\d+)/i);
 if(which&&!/^[123]$/.test(which[1]))throw Error('请选择 PLC1、PLC2 或 PLC3。');
 let high=/高[水液]?位|上限|高启/.test(s),low=/低[水液]?位|下限|低停/.test(s);
 let auto=!!(high&&low&&!/高[水液]?位停|低[水液]?位启|高停|低启/.test(s));
 let ai=analog.filter(k=>new RegExp(aliases[k]).test(s)&&!new RegExp('(?:不采集|不要|去掉|取消)(?:'+aliases[k]+')').test(s));
 const warnings=[];
 if(!qty&&named&&[...s.matchAll(/(\d+)号(?:排水|水)?泵/g)].some(t=>t[1]!==named[1]))throw Error('如需多台泵，请写明总台数，再在工程设备中修改位号。');
 if(!qty&&!named)warnings.push('未指定台数，按 1 台泵生成');
 if((high||low||/自动|水位|液位/.test(s))&&!auto)warnings.push('未识别完整的高启低停条件，暂按按钮启停');
 if(/主备|轮[换流]|交替|备用|用\d备|联动|切换|先后|顺序|延[时迟]|秒|分钟|定时|超时|变频|恒压|PID|反转|调速|急停|复位|锁存|低启|高停|高[水液]?位停|低[水液]?位启|禁用|不用|不[要停启]|取消|跳过|不允|不需要|屏蔽|旁路|互锁|手自动|联锁|[常闭断]+触点|常闭|低有效|0有效|通信|通讯|检修|开阀|关阀|启动失败|[<>≥≤]|超过|低于|高于|报警值|[0-9](?:米|mm|cm|m(?!a)|%|MPa|A\b|℃|°C)|量程|阈值|液位计/i.test(s))warnings.push('描述中有超出模板的条件，时序、联控、阈值和特殊接线等均未生成');
 if(/风机|皮带|输送机|提升机|空压机|潜水泵|柱塞泵|消防泵/.test(s))warnings.push('本版仅配置通用排水泵及仪表，其他设备或泵型未建模');
 let units=Array.from({length:n},(_,i)=>buildUnit(i+1,which?'PLC'+which[1]:'PLC'+(i%count+1),auto,ai));
 if(named&&!qty&&Number(named[1])>=1&&Number(named[1])<=99){units[0]=buildUnit(1,units[0].station,auto,ai,'P'+pad(named[1]));units[0].name=Number(named[1])+' 号排水泵'}
 let total=0; const provided=new Set();
 for(let [k,words] of Object.entries(aliases)){
  const matches=[...s.matchAll(new RegExp('(?:'+words+')(?:地址|点位|接|是|为|设为|用|信号|:|=|在)*(%?[IQM]W?\\d+(?:\\.\\d+)?)','ig'))];
  if(matches.length&&n===1&&matches.length===1&&byKey(units[0],k)){
   byKey(units[0],k).address=normalizeAddr(matches[0][1]);provided.add(k);total++;
  }
 }
 if(n===1&&provided.size){
  // Preserve explicitly supplied addresses. Move only conflicting template defaults.
  const u=units[0], subset=u.points.filter(t=>provided.has(t.key));
  const verify=()=>check({units:[{...u,points:subset}]});
  const err=verify();if(err.length)throw Error('指定地址有冲突或格式错误。'+err[0]);
  const moved=[];
  for(const t of u.points.filter(t=>!provided.has(t.key))){
    subset.push(t);
    if(!verify().length)continue;
    for(let i=0;i<160;i++){
     t.address=t.kind==='AI'?'%IW'+(64+i*2):'%'+({DI:'I',DO:'Q',M:'M'})[t.kind]+(Math.floor(i/8)+(t.kind==='M'?100:0))+'.'+(i%8);
     if(!verify().length)break;
    }
    moved.push(t.label+' '+t.address);
  }
  if(moved.length)warnings.push('已保留指定地址，发生冲突的示例点已移至 '+moved.join('、')+'，请复核');
 }
 if((s.match(/%?[IQM]W?\d+(\.\d+)?/ig)||[]).length>total||/DB\d+/i.test(s))warnings.push('部分地址未映射。多泵地址需在点表中分配或导入');
 return {format:'MineAuto/1',title,input,units,warnings};
}
function check(p){
 let errors=[],names=new Map,locations=new Map,ids=new Set;
 for(let u of p.units){
  if(!/^[A-Za-z][A-Za-z0-9_]{0,15}$/.test(u.id)||ids.has(u.id.toUpperCase()))errors.push('位号须以字母开头、长度不超过 16 且唯一');
  ids.add(u.id.toUpperCase());
  for(let t of u.points){
   let h=u.id+' '+t.label,idx=t.name.toUpperCase();
   if(!/^[A-Za-z][A-Za-z0-9_]{0,47}$/.test(t.name))errors.push(h+' · 变量名请用英文字母开头，限字母、数字、下划线，最多 48 位');
   else if(names.has(idx))errors.push(h+' 与 '+names.get(idx)+' 变量名重复');
   names.set(idx,h);
   let m=t.address.match(/^%(I|Q|M)(W)?(0|[1-9]\d{0,4})(?:\.([0-7]))?$/);
   if(!m||m[1]!==({DI:'I',DO:'Q',M:'M',AI:'I'})[t.kind]||(t.kind==='AI'?(m[2]!=='W'||m[4]!==undefined||+m[3]>65534):m[2]||m[4]===undefined||+m[3]>65535)){
    errors.push(h+' · '+(t.address||'空地址')+' 不符合 '+t.kind+' 格式，例 '+({DI:'%I0.0',DO:'%Q0.0',M:'%M100.0',AI:'%IW64'})[t.kind]);continue;
   }
   let base=Number(m[3])*8+Number(m[4]||0);
   for(let i=0;i<(m[2]?16:1);i++){
    let slot=u.station+m[1]+(base+i);
    if(locations.has(slot)){errors.push(h+' 与 '+locations.get(slot)+' 在 '+u.station+' 地址重叠');break}
    locations.set(slot,h)
   }
   if(t.kind==='AI'&&(![t.min,t.max,t.rawMin,t.rawMax].every(Number.isFinite)||Math.max(Math.abs(t.min),Math.abs(t.max))>1e12||t.min>=t.max||(t.key==='valve'&&(t.min!==0||t.max!==100))||!Number.isInteger(t.rawMin)||!Number.isInteger(t.rawMax)||t.rawMin>=t.rawMax||t.rawMin< -32768||t.rawMax>32767))errors.push(h+' · 请检查工程量程和原始整数范围');
  }
 }
 return errors;
}
function restore(o){
 if(!o||o.format!=='MineAuto/1'||!Array.isArray(o.units)||!o.units.length||o.units.length>3)throw Error('请选用本工作台导出的工程 JSON。');
 let str=(v,len)=>{if(typeof v!=='string'||v.length>len||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v))throw Error('工程字段格式异常');return v};
 let units=o.units.map((raw,i)=>{
  if(!/^PLC[123]$/.test(raw.station)||typeof raw.auto!=='boolean'||raw.line!==i+1||!Array.isArray(raw.points)||raw.points.length>20)throw Error('机组编号或站点不正确');
  let u=buildUnit(i+1,raw.station,raw.auto,analog.filter(k=>byKey(raw,k)),str(raw.id,16));
  u.name=str(raw.name,28);
  if(u.points.length!==raw.points.length)throw Error('点表数量异常');
  for(let t of u.points){
   let src=byKey(raw,t.key);
   if(!src||t.type!==src.type||src.kind!==t.kind)throw Error('缺少信号或类型不匹配');
   t.address=str(src.address,18);t.name=str(src.name,48);
   if(t.kind==='AI')for(let k of ['min','max','rawMin','rawMax'])t[k]=src[k];
  }return u;
 });
 let p={format:'MineAuto/1',title:str(o.title,36),input:str(o.input,800),units,warnings:(o.warnings||[]).slice(0,10).map(v=>str(v,150))};
 const errors=check(p);if(errors.length)throw Error(errors[0]);return p;
}
function ioCounts(units){return kinds.map(k=>[k,units.reduce((n,u)=>n+u.points.filter(p=>p.kind===k).length,0)])}
function mapped(sheets,p,selected){
 let copy=dupe(p),found=0,skip=0,seen=new Set,changes=[];
 let clean=h=>String(h||'').replace(/^\uFEFF/,'').toLowerCase().replace(/\s/g,'');
 let sheet=sheets.find(t=>t.name==='点位总表')||sheets.find(t=>t.name==='I_O点表')||sheets.find(t=>t.name==='HMI Tags')||sheets[0];
 if(!sheet||sheet.rows.length<2)throw Error('未找到数据行');
 let heads=sheet.rows[0].map(clean);
 function col(...list){return heads.findIndex(h=>list.map(clean).includes(h))}
 let name=col('PLC变量','PLC变量名','PLC Tag','变量名','Name','TagName','符号名','Tag','变量名称'),addr=col('地址','逻辑地址','PLC地址','Address','Logical Address','点位地址','寄存器地址参考'),key=col('信号码','key','信号','功能','信号名称','信号说明','标签说明','描述','Comment','注释','中文名称'),line=col('设备位号','位号','设备编号','设备ID'),type=col('数据类型','Data Type','类型'),station=col('PLC站','PLC站点','控制器');
 let cols=['工程下限','工程上限','原始下限','原始上限'].map(s=>col(s));
 if(name<0&&addr<0)throw Error('找不到“变量名”或“地址”列，请参考点位总表。');
 for(let row of sheet.rows.slice(1)){
  let get=i=>String(row[i]??'').trim();
  if(!row.some(v=>String(v).trim()))continue;
  let id=get(line).toUpperCase(),symbol=get(name),address=normalizeAddr(get(addr)),what=get(key);
  let pool=copy.units.filter(u=>(!id||u.id.toUpperCase()===id)&&(!get(station)||get(station)===u.station));
  let pairs=flat({units:pool});
  let match=pairs.filter(({t})=>t.key===what||what===t.label||aliases[t.key]&&aliases[t.key].split('|').includes(what));
  if(!match.length&&symbol)match=pairs.filter(({t})=>t.name.toLowerCase()===symbol.toLowerCase());
  if(!match.length&&address)match=pairs.filter(({t})=>t.address===address);
  if(match.length>1&&!id)match=match.filter(({u})=>u.line===selected);
  if(match.length!==1){skip++;continue}
  let {u,t}=match[0],marker=u.id+' · '+t.label;
  if(seen.has(marker))throw Error(marker+' 对应多行，请补充设备位号并去重');
  seen.add(marker);
  let kind=get(type).toLowerCase();if(kind&&![t.type.toLowerCase(),t.kind.toLowerCase(),...(t.type==='Bool'?['bool','boolean','bit','开关量','数字量','离散']:['int16','short','模拟量','整型'])].includes(kind))throw Error(marker+' 的类型应为 '+t.type);
  let desc=t.name+' '+t.address;
  if(symbol)t.name=symbol;if(address)t.address=address;
  let changedScale=false;
  if(t.kind==='AI')cols.forEach((c,i)=>{if(get(c)){let k=['min','max','rawMin','rawMax'][i];if(t[k]!==Number(get(c)))changedScale=true;t[k]=Number(get(c))}});
  if(desc!==t.name+' '+t.address||changedScale)changes.push(marker+'　'+desc+' → '+t.name+' '+t.address+(changedScale?'（量程变更）':''));
  found++;
 }
 if(!found)throw Error('没能匹配已有信号，请使用“设备位号、信号、变量名、地址”表头，信号可填“运行反馈”等。');
 return {copy,found,skip,changes,sheet:sheet.name}
}
