'use strict';
// Add per-pump options without accepting model-supplied addresses, variable names or source code.
function buildAIProject(plan,input,title='井下排水泵房'){
 const has=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
 if(!plan||!has(plan,'units'))return fromPlan(plan,input,title);
 const reject=message=>{throw Error('模型方案未通过核对。'+message)};
 const {units,...base}=plan;
 if(!Array.isArray(units)||!Number.isInteger(base.count)||base.count<1||base.count>32||
    units.length!==base.count)reject('逐泵清单应有 1 至 32 台泵，且与合计台数一致。');
 const text=cleanRequest(input);
 // A list such as “P01 接 PLC1，P02 接 PLC2” is not a single-station instruction.
 const namedStations=new Set(Array.from(text.matchAll(/PLC(\d+)/gi),m=>Number(m[1])));
 if([...namedStations].some(n=>n<1||n>32))reject('原文中的控制器编号超出 PLC1 至 PLC32。');
 // Check overall quantity and explicit station count via the original five-field validator.
 // Front/rear groups are subset descriptions only when an overall total is present.
 let summary=text.replace(/PLC\d+/gi,'指定站');
 const grouped=summary.replace(/(?:前|后|其余|其中|剩下|另外)(\d+)台(?:排水|水)?泵/g,'组内泵');
 if(grouped!==summary&&pumpQuantity(grouped))summary=grouped;
 const p=fromPlan(base,summary,title);
 p.input=input;
 const stations=new Set();
 p.units=Array.from(units,(raw,i)=>{
  const fail=msg=>reject('第 '+(i+1)+' 台泵的'+msg);
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||!has(raw,'name')||!has(raw,'station')||
    Object.keys(raw).some(k=>!['name','station','mode','signals'].includes(k)))fail('字段仅限名称、站号、启停模式和采集信号。');
  if(typeof raw.name!=='string'||raw.name.length>28||!/[\u3400-\u9fff]/.test(raw.name)||
     !/^[\u3400-\u9fffA-Za-z0-9 　（）()#＃号_·.\-、]+$/.test(raw.name))fail('名称需含中文，限 1 至 28 字，不含代码或地址。');
  if(!Number.isInteger(raw.station)||raw.station<1||raw.station>32)fail('站号应为 1 至 32 的整数。');
  const mode=has(raw,'mode')?raw.mode:base.mode;
  const signals=has(raw,'signals')?raw.signals:base.signals;
  if(!['button','level'].includes(mode))fail('启停模式应为按钮启停或高启低停。');
  if(!Array.isArray(signals)||signals.length>analog.length||new Set(signals).size!==signals.length||
     Array.from(signals).some(k=>!analog.includes(k)))fail('采集项限电流、压力、流量和阀门开度，不能重复。');
  const unit=buildUnit(i+1,'PLC'+raw.station,mode==='level',signals);
  unit.name=raw.name.trim();
  stations.add(raw.station);
  return unit;
 });
 if(stations.size!==base.stations)reject('逐泵清单实际使用 '+stations.size+' 台控制器，与申报的 '+base.stations+' 台不一致。');
 if([...namedStations].some(n=>!stations.has(n)))reject('逐泵清单缺少原文提到的控制器，请核对站号。');
 const level=p.units.some(u=>u.auto);
 // Rebuild just the station and level hints. Explicit lists do not use cyclic assignments.
 p.warnings=p.warnings.filter(w=>!w.startsWith('按泵位顺序循环分配给')&&!w.startsWith('模型选择了'));
 if(!level&&/高[水液]?位|低[水液]?位|高启|低停/.test(text))p.warnings.push('所有泵都采用按钮启停，文字中的液位条件未生成');
 if(level&&!(/高[水液]?位|上限|高启/.test(text)&&/低[水液]?位|下限|低停/.test(text)))p.warnings.push('部分或全部泵采用高启低停，请核对各泵的高位和低位条件');
 const errors=check(p);
 if(errors.length)reject(errors[0]);
 return restore(p);
}
