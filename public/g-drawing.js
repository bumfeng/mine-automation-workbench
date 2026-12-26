/* Standalone, read-only engineering review drawings. No scripts in exports. */
(function () {
  'use strict';
  const str = v => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
  const arr = a => Array.isArray(a) ? a : [];
  const esc = v => str(v).replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[c]);
  const types = {
    DI:['开关量输入','BOOL'], DO:['开关量输出','BOOL'],
    AI:['模拟量输入','REAL'], AO:['模拟量输出','REAL'], M:['内部位','BOOL']
  };
  const kind = io => Object.hasOwn(types, io) ? types[io] : ['待确认',''];
  const id = (d,pt) => str(d.id)+'_'+str(pt.id);
  const name = ref => str(ref).replace(/^!/, '').replace('.', '_');
  const isNeg = ref => str(ref).startsWith('!');
  const cols = s => Array.from(str(s)).reduce((sum,c)=>sum + (c.charCodeAt(0)>127 ? 2 : 1),0);
  const fit = (s,cap) => {
    if(cols(s)<=cap) return str(s);
    let part='', used=0;
    for(const c of str(s)){ used+=cols(c); if(used>cap-2) break; part+=c; }
    return part+'…';
  };
  const ink='#19394f', mute='#536c7e', teal='#087b70', blue='#2b628f', mid='#637e8f';
  const rect = (x,y,w,h,fill,stroke,r=8) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`;
  const path = (d,color=mid,w=2) =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const dot = (x,y,color=mid,r=3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
  const label = (x,y,s,color=ink,size=13,anchor='middle',bold=500,mono=false,cap=99) =>
    `<text x="${x}" y="${y}" fill="${color}" text-anchor="${anchor}" font-weight="${bold}" font-size="${size}" font-family="${mono?'ui-monospace,Consolas,monospace':'system-ui,Microsoft YaHei,sans-serif'}"><title>${esc(s)}</title>${esc(fit(s,cap))}</text>`;
  function drawing(title,w,h,content){
    return `<div class="od-scroll" tabindex="0" aria-label="${esc(title)}，宽图可左右滑动"><svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(title)}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="width:${w}px;height:auto"><title>${esc(title)}</title>${content}</svg></div>`;
  }
  function card(tag,title,meta,graphic,description){
    return `<div class="od-card"><div class="od-head"><span class="od-tag">${esc(tag)}</span><strong>${esc(title)}</strong><span class="od-meta">${esc(meta)}</span></div>${graphic}<div class="od-caption">${description}</div></div>`;
  }
  const warning = msg => `<div class="od-warn">${esc(msg)}</div>`;
  function index(p){
    const map=new Map();
    for(const d of arr(p.devices)){
      for(const pt of arr(d.points)) map.set(str(d.id)+'.'+str(pt.id),pt);
    }
    return map;
  }
  const condition = r => arr(r.when).map(branch=> '('+arr(branch).map(ref=>
    (isNeg(ref)?'非 ':'')+name(ref)).join(' 且 ')+')').join(' 或 ');
  function check(r,map){
    if(!arr(r.when).length||r.when.some(b=>!arr(b).length)) return '条件未完整填写，暂不绘图。';
    if(!['M','DO'].includes(map.get(r.then)?.io)) return '输出点缺失或类型不符，请确认内部位或开关量输出。';
    for (const branch of r.when) for (const ref of branch){
      if(!['DI','DO','M'].includes(map.get(str(ref).replace(/^!/,''))?.io))
        return '请核对条件 '+str(ref)+'，触点需要开关量。模拟量需先明确比较条件。';
    }
    return '';
  }
  function rung(r,map,title){
    const branches=r.when;
    const spans=[];
    const span=ref=>Math.min(300,Math.max(137,cols(name(ref))*8+28,cols(map.get(str(ref).replace(/^!/,'')).name)*7+30));
    for(const branch of branches) branch.forEach((ref,i)=>spans[i]=Math.max(spans[i]||0,span(ref)));
    const a=49, b=a+spans.reduce((v,w)=>v+w,0), coil=span(r.then);
    const width=b+coil+22, height=branches.length*91+22;
    const y0=57, y1=y0+91*(branches.length-1);
    let g=path(`M21 17V${height-17} M${width-21} 17V${height-17}`,ink,3);
    g+=path(`M21 ${y0}H${a}V${y1} M${b} ${y1}V${y0}`);
    function labels(x,y,key,w,c){
      const pt=map.get(str(key).replace(/^!/,''));
      return label(x,y-21,name(key),c,12,'middle',650,true,Math.floor((w-16)/8))+
        label(x,y+29,pt.name,mute,12,'middle',500,false,Math.floor((w-16)/7));
    }
    branches.forEach((branch,i)=>{
      const y=y0+i*91;
      let start=a;
      branch.forEach((ref,j)=>{
        const x=start+spans[j]/2;
        g+=path(`M${start} ${y}H${x-7} M${x+7} ${y}H${start+spans[j]}`);
        g+=path(`M${x-7} ${y-12}v24 M${x+7} ${y-12}v24`,ink,2.6);
        if(isNeg(ref)) g+=path(`M${x-12} ${y+13}l24 -26`,ink);
        g+=labels(x,y,ref,spans[j],ink);
        start+=spans[j];
      });
      if(start<b) g+=path(`M${start} ${y}H${b}`);
      if(branches.length>1) g+=dot(a,y)+dot(b,y);
    });
    const x=b+coil/2;
    g+=path(`M${b} ${y0}H${x-14} M${x+14} ${y0}H${width-21}`);
    g+=path(`M${x-8} ${y0-13}q-12 13 0 26 M${x+8} ${y0-13}q12 13 0 26`,teal,2.6);
    g+=labels(x,y0,r.then,coil,teal);
    return drawing(title,width,height,g);
  }
  function ladder(p={}){
    const map=index(p), rules=arr(p.rules);
    const intro='横向串联表示“且”，上下并联表示“或”。带斜线的触点表示取反，<b>绿色线圈</b>表示输出。宽图可左右滑动。此图仅供核对逻辑，不能直接下载到控制器。';
    const body=rules.map((r,i)=>{
      const title=r.name||'未命名网络', issue=check(r,map), tag='R'+(i+1);
      const graphic=issue?warning(issue):rung(r,map,tag+' '+title);
      const desc=(issue?'':'<code>'+esc(name(r.then)+' ← '+condition(r))+'</code>')+
        (r.text?'<div class="od-note">'+esc(r.text)+'</div>':'');
      return card(tag,title,issue?'待核对':r.when.length+' 条支路',graphic,desc);
    }).join('');
    return '<div class="od-wrap"><div class="od-intro">'+intro+'</div>'+(body||warning('暂无完整的开关逻辑。请补充触发条件和输出点。'))+'</div>';
  }
  function signals(d){
    const points=arr(d.points);
    if(!points.length) return warning('暂无信号点，请确认设备需要采集或输出的信号。');
    const dw=Math.min(274,Math.max(146,cols(d.id)*9+30,cols(d.name)*8+30));
    const tw=points.reduce((w,pt)=>Math.max(w,Math.min(510,Math.max(cols(id(d,pt))*8,cols(pt.name)*7)+111)),310);
    const sx=dw+115, width=sx+tw+18, height=points.length*66+30;
    const top=(height-80)/2, cy=height/2, hub=dw+48;
    let g=rect(18,top,dw,80,'#eef4f8','#b9cfdb',10);
    g+=label(18+dw/2,cy-6,d.id,blue,14,'middle',700,true,Math.floor((dw-16)/9));
    g+=label(18+dw/2,cy+17,d.name,ink,14,'middle',600,false,Math.floor((dw-16)/8));
    const first=48,last=height-48;
    g+=path(`M${dw+18} ${cy}H${hub} M${hub} ${first}V${last}`,'#8aa4b1',1.6);
    points.forEach((pt,j)=>{
      const y=first+66*j;
      const input=['AI','DI'].includes(pt.io),output=['AO','DO'].includes(pt.io);
      const fg=input?blue:output?teal:mute;
      const bg=input?'#e6f0fb':output?'#dff4ef':'#ebeff3';
      const unit=str(pt.unit), caption=str(pt.name)+(unit?'  ·  '+unit:'');
      g+=path(`M${hub} ${y}H${sx}`,'#8aa4b1',1.6)+dot(hub,y,fg);
      if(input||output){
        const x=input?sx-6:hub+6, delta=input?-7:7;
        g+=path(`M${x+delta} ${y-4}L${x} ${y}l${delta} 4`,fg);
      }
      g+=label(hub+33,y-7,input?'采集':output?'输出':pt.io==='M'?'内部':'核对',fg,11);
      g+=rect(sx,y-27,tw,54,'#fff','#cfdee5');
      g+=rect(sx+12,y-13,40,26,bg,bg,6)+label(sx+32,y+4,pt.io,fg,13,'middle',700,true,4);
      g+=label(sx+65,y-3,id(d,pt),ink,12,'start',650,true,Math.floor((tw-78)/8));
      g+=label(sx+65,y+16,caption,mute,12,'start',500,false,Math.floor((tw-78)/7));
    });
    return drawing(str(d.name)+' 信号示意',width,height,g);
  }
  function diagram(p={}){
    const body=arr(p.devices).map((d,i)=>{
      const pts=arr(d.points);
      const summary=Object.keys(types).map(t=>[t,pts.filter(pt=>pt.io===t).length])
        .filter(([,n])=>n).map(([t,n])=>kind(t)[0]+' '+n).join('　');
      return card('设备 '+String(i+1).padStart(2,'0'),str(d.name)+' · '+str(d.id),
        (d.station||'站点待确认')+' / '+(d.type||'类型待确认')+' / '+pts.length+' 点',
        signals(d),esc(summary||'信号类型待确认'));
    }).join('');
    const intro='箭头表示信号方向。<b>采集</b>从设备送往控制器，<b>输出</b>从控制器送往设备。内部位只在程序中使用。图中不表示管线、接线或设备间的工艺连接。宽图可左右滑动。';
    return '<div class="od-wrap"><div class="od-intro">'+intro+'</div>'+(body||warning('暂无设备，请补充设备及信号点。'))+'</div>';
  }
  // Flatten control characters before quoting so spreadsheet rows stay intact.
  function cell(v){
    let s=str(v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g,' ');
    if(/^[\s\u200b-\u200f\u202a-\u202e\u2060-\u206f]*[=+@\-＝＋＠－]/u.test(s)) s="'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  }
  const csv = (header, rows) => '\ufeff'+[header,...rows].map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
  function documentPage(p,title,body){
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
      '<meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;; base-uri &apos;none&apos;; form-action &apos;none&apos;">'+
      '<title>'+esc(p.title)+' · '+esc(title)+'</title><style>'+
      'body{max-width:1060px;margin:24px auto;padding:0 14px;background:#f4f7f9;color:#19394f;font:14px/1.7 system-ui,sans-serif;overflow-wrap:anywhere}h1{font-size:24px;margin:4px 0 14px}'+
      '.od-card{background:white;border:1px solid #dbe6ea;border-radius:12px;margin:16px 0;break-inside:avoid;overflow:hidden}.od-head,.od-caption,.od-warn{padding:12px 16px}'+
      '.od-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.od-tag{color:#087b70;font-weight:bold}.od-meta{color:#597181}.od-scroll{overflow:auto;background:#f8fbfc}.od-scroll svg{display:block;margin:auto}'+
      '.od-warn{color:#904910;background:#fff6e8}.od-note{white-space:pre-wrap}.od-caption code{font-size:13px}@media print{.od-scroll{overflow:visible}.od-scroll svg{max-width:100%}}'+
      '</style></head><body>'+esc(p.title)+'<h1>'+esc(title)+'</h1>'+body+'</body></html>';
  }
  function files(p={}){
    const map=index(p), devices=arr(p.devices), rules=arr(p.rules);
    const list=devices.flatMap(d=>arr(d.points).map(pt=>[d,pt]));
    const open=arr(p.questions).slice();
    const logic=rules.map((r,i)=>{
      const tag='R'+(i+1), issue=check(r,map);
      if(issue) open.push(tag+' '+issue);
      return [tag+'  '+str(r.name),issue||name(r.then)+' ← '+condition(r),str(r.text)].filter(Boolean).join('\r\n');
    });
    if(!rules.length) logic.push('暂无完整的逻辑网络。');
    const tally=new Map();
    for(const [d,pt] of list){
      const key=id(d,pt).toUpperCase();
      tally.set(key,1+(tally.get(key)||0));
    }
    for(const [key,n] of tally) if(n>1) open.push('变量名 '+key+' 有重复，请在使用前确认设备和点位编号。');
    const vars=list.map(([d,pt])=>[id(d,pt),kind(pt.io)[1],d.station,'',pt.io,pt.unit,d.name,pt.name]);
    const notes=[
      str(p.title)||'工程草案',str(p.process),'逻辑说明',
      '← 左侧是输出，右侧是条件。括号内条件同时成立，同一网络任意一组成立即可。非表示取反。',...logic,
      '表格使用说明',
      'DI、DO 是开关量输入和输出，AI、AO 是模拟量输入和输出，M 是内部位。BOOL 表示开关状态，REAL 表示实数。',
      '变量表按设备编号_点位编号命名。站点只作分组。通信连接、寄存器地址及实际地址均需现场核对。',
      'WinCC 和组态王表是通用字段清单。请按目标版本及驱动模板映射字段和数据类型，确认量程、单位、读写权限与地址。',
      '草图仅供工程核对，未验证控制时序、联锁和安全功能，不能直接用于现场运行。'
    ];
    return {
      '设备表.csv':csv(['设备编号','设备名称','设备类型','站点','点数'],devices.map(d=>[d.id,d.name,d.type,d.station,arr(d.points).length])),
      'IO点表.csv':csv(['站点','设备编号','设备名称','点位编号','变量名','点位名称','信号类型','数据类型','单位','PLC地址'],
        list.map(([d,pt])=>[d.station,d.id,d.name,pt.id,id(d,pt),pt.name,pt.io,kind(pt.io)[1],pt.unit,''])),
      'WinCC通用变量表.csv':csv(['变量名','数据类型','站点','地址','信号类型','工程单位','设备名称','注释'],vars),
      '组态王通用变量表.csv':csv(['变量名','变量类型','站点','寄存器地址','信号类型','工程单位','设备名称','描述'],
        vars.map(([tag,type,station,address,io,...rest])=>[tag,io==='M'?'内存离散':type==='BOOL'?'I/O离散':type==='REAL'?'I/O实数':'待确认',station,address,io,...rest])),
      '需求跟踪.csv':csv(['编号','需求原文','关联设备、点位或网络','处理说明'],
        arr(p.requirements).map((q,i)=>[q.index??i+1,q.original,arr(q.refs).map(s=>str(s).replace('.','_')).join(' / '),q.detail])),
      '待确认.csv':csv(['序号','待确认事项'],open.map((q,i)=>[i+1,q])),
      '逻辑说明.txt':'\ufeff'+notes.filter(Boolean).join('\r\n\r\n'),
      '逻辑网络草图.html':documentPage(p,'逻辑网络草图',ladder(p)),
      '设备信号示意图.html':documentPage(p,'设备信号示意图',diagram(p))
    };
  }
  window.OpenDraw={ladder,diagram,files};
})();
