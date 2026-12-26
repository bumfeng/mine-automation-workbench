'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function rungSvg(u,r,s,mode='live'){
 const active='#008574',inactive='#536779', off='#8da0b2';
 const sizes=r.branches.length,step=123,height=sizes>1?180:104,cy=51,X=640,end=X-18,output=end-66,
  key=t=>t.replace('!',''),color=v=>mode==='plan'?inactive:(v?active:off),short=(v,n)=>v.length>n?v.slice(0,n-1)+'…':v;
 let g='',line=(x,y,x1,y1,hi=false,w=2.1)=>g+='<line x1="'+x+'" y1="'+y+'" x2="'+x1+'" y2="'+y1+'" stroke="'+color(hi)+'" stroke-width="'+w+'"/>',
 dot=(x,y,hi)=>g+='<circle cx="'+x+'" cy="'+y+'" r="3.3" fill="'+color(hi)+'"/>';
 function node(t,x,y,on,coil=false){
  let p=byKey(u,key(t)),c=color(on),neg=t[0]==='!';
  g+='<g data-point="'+p.key+'"><title>'+esc(p.label+' · '+p.name+' · '+p.address)+'</title><text x="'+x+'" y="'+(y-23)+'" font-size="15" font-weight="600" fill="#253c52">'+esc(short(p.name,13))+'</text><text font-size="14" x="'+x+'" y="'+(y+31)+'" fill="#536d86">'+esc(p.address)+'</text>';
  if(!coil){line(x-6,y-12,x-6,y+12,on,2.6);line(x+6,y-12,x+6,y+12,on,2.6);if(neg)line(x+12,y-14,x-12,y+14,on,2.2)}
  else g+='<path stroke="'+c+'" stroke-width="2.6" fill="none" d="M'+(x-6)+' '+(y-13)+' q-16 13 0 26 M'+(x+6)+' '+(y-13)+' q16 13 0 26"/>'+(on&&mode==='live'?'<circle cx="'+x+'" cy="'+y+'" r="6" fill="'+active+'"/>':'');
  g+='</g>';
 }
 const A=18,join=output-66,start=A+16+r.prefix.length*step;
 line(A,7,A,height-7,true,3.5);line(end,7,end,height-7,false,3);
 function chain(terms,a,b,y,hi,spacing){
  let x0=a;
  for(let [i,t] of terms.entries()){
   let x=a+(i+.5)*spacing;
   line(x0,y,x-6,y,hi);hi=hi&&(t.startsWith('!')?!s[key(t)]:!!s[key(t)]);node(t,x,y,hi);x0=x+6;
  }
  line(x0,y,b,y,hi);return hi;
 }
 let v=chain(r.prefix,A,start,cy,true,step),result=false,sp=(join-start)/Math.max(1,...r.branches.map(x=>x.length));
 sp=Math.min(sp,step);
 r.branches.forEach((row,i)=>{
   let y=cy+i*76;
   let out=chain(row,start,join,y,v,sp);
   result=result||out;
   if(i>0){line(start,cy,start,y,v);line(join,cy,join,y,out);dot(start,cy,v);dot(join,cy,result)}
 });
 line(join,cy,output-14,cy,result);node(r.out,output,cy,result,true);line(output+14,cy,end,cy,result);
 return '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+esc(r.title)+'" viewBox="0 0 '+X+' '+height+'" text-anchor="middle" font-family="Consolas,Menlo,monospace">'+g+'</svg>';
}
function drawLadder(u,s,mode){
 return TIA.rungs(u).map((r,i)=>'<section class="rung"><div class="network"><b>NW '+pad(i+1)+'</b><strong>'+esc(r.title)+'</strong><span>'+esc(byKey(u,r.out).label)+'</span></div>'+rungSvg(u,r,s,mode)+'</section>').join('');
}
function ladderSheet(u){
 const nets=TIA.rungs(u);
 let y=98,els='';
 for(let [i,net] of nets.entries()){
  let h=net.branches.length>1?180:104;
  els+='<rect x="24" y="'+y+'" width="640" height="32" rx="4" fill="#edf4f7"/><text x="34" y="'+(y+22)+'" font-size="15" fill="#132e45">NW '+pad(i+1)+'　'+esc(net.title)+'</text>'+rungSvg(u,net,{},'plan').replace('<svg ','<svg x="24" y="'+(y+34)+'" width="640" height="'+h+'" ');
  y+=h+48;
 }
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 688 '+(y+70)+'" width="688" height="'+(y+70)+'" font-family="Microsoft YaHei,PingFang SC,sans-serif"><rect width="100%" height="100%" fill="white"/><text x="24" y="40" font-size="21" font-weight="bold" fill="#112840">'+esc(u.station+'   /   '+u.id+'   '+u.name)+'</text><text x="24" y="72" font-size="14" fill="#5c7183">LAD 草案 · 不可用于现场控制 · 长变量名省略，完整名称请查看点表</text>'+els+'<text x="24" y="'+(y+24)+'" font-size="14" fill="#5c7183">M 位按非保持、初值 0 设计。触点反相为逻辑取反，需另核对现场接线。</text></svg>';
}
function sections(p){
 const pairs=flat(p),devices=[['设备位号','设备名称','机组','PLC站','控制要求','DI','DO','AI','AO','内部变量','三维位置'],...p.units.map(u=>[u.id,u.name,u.line,u.station,u.auto?'按钮或高位启动，低位停止':'按钮启停',...ioCounts([u]).map(a=>a[1]),'泵位 '+u.line])];
 const rows=pairs.map(({u,t})=>[u.id,u.name,u.station,t.key,t.label,t.name,t.address,t.kind,t.type,t.unit,...(t.kind==='AI'?[t.min,t.max,t.rawMin,t.rawMax]:['','','','']),t.note]);
 const first=['设备位号','设备名称','PLC站','信号码','信号','变量名','地址','点类','数据类型','单位','工程下限','工程上限','原始下限','原始上限','说明'];
 const hmi=pairs.filter(({t})=>t.kind!=='M'||t.key==='alarm');
 const wc=[['设备位号','PLC站','信号','WinCC变量名','PLC变量名','地址','数据类型','连接占位','访问','单位','换算说明'],...hmi.map(({u,t})=>[u.id,u.station,t.label,'HMI_'+t.name,t.name,t.address,t.type,'Conn_'+u.station,'只读',t.unit,t.kind==='AI'?t.rawMin+'…'+t.rawMax+' → '+t.min+'…'+t.max:'1 有效'])];
 const king=[['设备位号','PLC站','信号','组态王变量名','PLC变量名','寄存器地址参考','变量类型建议','访问','单位','原始下限','原始上限','工程下限','工程上限'],...hmi.map(({u,t})=>[u.id,u.station,t.label,'KV_'+t.name,t.name,t.address,t.kind==='AI'?'I/O 整数':'I/O 离散','只读',t.unit,t.rawMin,t.rawMax,t.min,t.max])];
 const bind=[['设备位号','泵位','PLC站','三维对象','信号','变量名','地址','单位','接口节点'],...pairs.filter(({t})=>signalName[t.key]).map(({u,t})=>[u.id,u.line,u.station,signalName[t.key],t.label,t.name,t.address,t.unit,'待确认'])];
 const alarms=[['编号','设备位号','PLC站','报警内容','触发变量','地址','触发值','恢复条件','响应说明'],...p.units.map(u=>['A'+pad(u.line),u.id,u.station,u.name+'故障',byKey(u,'alarm').name,byKey(u,'alarm').address,1,'故障清除后自动消失','撤销命令，启动需求须先释放再重新触发'])];
 const review=[['核对项','设计与限制'],['工程',p.title],['生成依据',p.origin==='model'?'结构化方案与本机模板':'本机模板'],['原始要求',p.input],...p.warnings.map(w=>['未覆盖',w]),['适用范围','独立泵仿真草案，未编译，不能用于实际控制'],['信号','输入均按 1 有效，M 位初值 0、非保持。失去许可或故障后需重新触发。'],['模拟量','按每个测点的量程显示，PLC 表只存原始整数，硬件与量程未确认'],['未实现','安全回路、启停超时、失反馈保护、主备轮换、控制权切换、故障锁存和复位'],['现场确认','电气图、I/O 分配、接线极性、通信接口、模块量程、停电恢复及全部联锁'],['工程复核','用目标版本空白工程核对变量、硬件和编译结果，隔离仿真、专项审查和现场验收另行完成。']];
 return {'设备清单':devices,'点位总表':[first,...rows],'I_O点表':[first,...rows.filter(r=>r[7]!=='M')],'DIO点表':[first,...rows.filter(r=>['DI','DO'].includes(r[7]))],'模拟量点表':[first,...rows.filter(r=>r[7]==='AI')],'WinCC通用变量':wc,'组态王通用变量':king,'报警表':alarms,'三维绑定':bind,'画面对象':HMI.mapping(p),'设计复核':review};
}
const asBook=obj=>Pack.xlsx(Object.entries(obj).map(([name,rows])=>({name,rows})));
const manual=`矿山自动化工作台  |  排水泵试用工程
此包是离线设计草案，未对接生产系统，也未在博途、PLCSIM、WinCC 或组态王中完成导入、编译和现场验证。
请先核对《工程点表》中的设计复核页。项目中的地址和量程为示例或用户录入值，不代表现场接线。
 
1. 在工作台“导入”选择工程.json，继续编辑。工作台读取点位总表或 CSV，可按设备位号及信号映射变量名和地址。
2. LAD 文件夹中的 SVG 图可用浏览器查看。PLC 文件夹按站区分。Tags XML 与 PLC 变量表 XLSX 是两种候选变量交换格式。FC 的 LAD XML 和 SCL 是同一逻辑的两种表示，只能择一试验，不能重复导入。同站需核对功能号和变量重名。交换示例按 V18 的约定生成，版本不明时请导出实际目标模板比对。未包含硬件配置、主程序调用、启动初始化或项目归档。只能在隔离副本评审，切勿导入在用工程。已有同名数据可能被覆盖。
3. WinCC 和组态王表是通用映射清单。连接和驱动、数据类型、厂家表头、采集周期等以实际工程为准。画面是 SVG 预览快照，data-tag 与画面对象表记录变量绑定，不是原生工程画面。示例显示工程值，模拟量原码须按实际模块缩放，避免重复换算。
4. 原 PumpStudio 三台 PLC 版可选“打开本地方案”，载入三维泵房.json（超过 3 台时，在三维泵房目录中按组分别打开）。导入前先备份原布局。组内站号映射至 PLC1 至 PLC3，原站号见各站名称及分组对照表。保留三个泵位，未用的泵位不绑定。IP 地址为虚构占位值，接口和节点未指定。仿真状态仅在新工作台里联动。
5. 本试用版采用独立泵、保持型命令、输入 1 有效、M 位初值 0 且非保持。触点取反表示逻辑判断，不能据此确定接线。首次请求先释放再触发。运行状态取独立反馈，故障报警不锁存。没有反馈超时保护、故障复位、冗余、急停或其他安全功能。低位信号指已处于低水位。高位和低位同时有效时禁止运行。
6. 基本复查顺序：启动请求保持时上电不应发命令，释放后重新启动，停止或故障优先，许可丢失后不自行重启，分别核对指令与反馈。还须按现场工艺完善全部逻辑，完成独立审查和分阶段验收。
`;
function projectFiles(p,states){
 const obj=sections(p),files={'使用说明.txt':'\ufeff'+manual,'工程.json':JSON.stringify(p,null,2),'工程点表.xlsx':asBook(obj),...groupFiles(p.units),'组态/泵房画面快照.svg':HMI.svg(p,states)};
 for(let key of ['WinCC通用变量','组态王通用变量','DIO点表','三维绑定','点位总表','报警表'])files['表格/'+key+'.csv']=Pack.csv(obj[key]);
 for(let u of p.units){
  files['LAD/'+u.id+'.svg']=ladderSheet(u);
  for(let [key,file] of Object.entries(TIA.files(u)))files['PLC/'+u.station+'/'+key]=file;
 }
 for(let station of new Set(p.units.map(u=>u.station)))files['PLC/'+station+'/PLC变量表.xlsx']=Pack.xlsx(TIA.plcSheets(p.units.filter(u=>u.station===station)),{tiaVersion:'1.0'});
 return files;
}
