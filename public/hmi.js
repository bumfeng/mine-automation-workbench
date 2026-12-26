/* 排水泵组态底图与同源对象表。SVG 内无脚本、无外部素材，data-tag 表示建议绑定的 PLC 符号。 */
(function(host) {
  'use strict';
  const x = s => String(s == null ? '' : s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g,'')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  const short = (s,n) => {
    const chars=Array.from(String(s||'').replace(/\s+/g,' ').trim());
    return chars.length>n ? chars.slice(0,n-1).join('')+'…' : chars.join('');
  };
  const keys = ['run','fault','cmd','permit','alarm','current','pressure','valve','flow'];
  const roles = {
    run:['泵体与反馈灯','1 运行，0 停机。按独立反馈显示'],
    fault:['泵体着色','1 红色，优先于运行反馈。故障时仍保留反馈灯状态'],
    cmd:['命令指示灯','1 命令已发，0 命令撤销'],
    permit:['许可指示灯','1 许可正常，0 未许可'],
    alarm:['报警指示灯','1 报警，0 正常'],
    current:['电流数显','显示电机电流'],
    pressure:['压力表与数显','指针按工程量程显示'],
    valve:['蝶阀与数显','阀板按反馈开度示意，未含阀门控制'],
    flow:['流量计与数显','显示瞬时流量']
  };
  const id = (u,k) => 'HM_'+u.id+'_'+k;
  const channel = (u,k) => u.points.find(t=>t.key===k);
  function mapping(p) {
    const rows=[['设备位号','设备名称','PLC站','画面对象 ID','画面对象','信号','PLC变量','地址','数据类型','单位','读写','显示规则','原始下限','原始上限','工程下限','工程上限']];
    for(const u of p.units) for(const k of keys) {
      const t=channel(u,k);
      if(!t) continue;
      const analog=t.kind==='AI';
      rows.push([u.id,u.name,u.station,id(u,k),roles[k][0],t.label,t.name,t.address,t.type,t.unit||'','只读',roles[k][1]+(analog?'，原始值按量程线性换算一次':''),
        ...(analog?[t.rawMin,t.rawMax,t.min,t.max]:['','','',''])]);
    }
    return rows;
  }
  const c={ink:'#e8f3ff',muted:'#9db6cd',faint:'#7694ae',accent:'#66cbfa',green:'#40e1b8',red:'#ff777e',idle:'#afc5d9',amber:'#ffc16a'};
  const text=(a,b,s,size=15,color=c.ink,weight=500,anchor='start')=>
    `<text x="${a}" y="${b}" font-size="${size}" fill="${color}" font-weight="${weight}" text-anchor="${anchor}">${x(s)}</text>`;
  const line=(x1,y1,x2,y2,color,width=1,more='')=>`<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${color}" stroke-width="${width}" ${more}/>`;
  const circle=(a,b,r,f,stroke='none',width=1)=>`<circle cx="${a}" cy="${b}" r="${r}" fill="${f}" stroke="${stroke}" stroke-width="${width}"/>`;
  const rect=(a,b,w,h,r,f,stroke='none',width=1)=>`<rect x="${a}" y="${b}" width="${w}" height="${h}" rx="${r}" fill="${f}" stroke="${stroke}" stroke-width="${width}"/>`;
  const group=(a,b,body)=>`<g transform="translate(${a},${b})">${body}</g>`;
  const repeated=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  const url=k=>'url(#maHmi_'+k+')';
  const gradient=(k,colors,horizontal=false)=>`<linearGradient id="maHmi_${k}" x1="0%" y1="0%" x2="${horizontal?'100%':'0%'}" y2="${horizontal?'0%':'100%'}">${colors.map((color,i)=>`<stop offset="${i/(colors.length-1)*100}%" stop-color="${color}"/>`).join('')}</linearGradient>`;
  const defs=`<defs>
    ${gradient('bg',['#0b1d31','#071523'])}
    ${gradient('row',['#122b43','#0e2339','#10263c'])}
    ${gradient('pipe',['#334d66','#82a0b6','#aec2d1','#62829d','#253f5a','#46617c'])}
    ${gradient('riser',['#354f65','#91a9bb','#b4cbd9','#5c7d98','#29425c','#425c76'],true)}
    ${gradient('trim',['#3b5570','#e1f2ff','#9ab4c8','#48677f','#233e58','#7495ae'])}
    ${gradient('rim',['#345571','#d6eafa','#63829e','#2b4762','#90adbf'],true)}
    ${gradient('steel',['#538bc5','#8cc8fc','#3b81c0','#20558f','#163862','#2e649c'])}
    ${gradient('screen',['#081a2b','#102d44'])}
  </defs>`;
  function data(u,k,body,more='') {
    const t=channel(u,k);
    if(!t) return '';
    return `<g id="${x(id(u,k))}" data-tag="${x(t.name)}" data-station="${x(u.station)}" data-address="${x(t.address)}" data-signal="${k}" data-access="read" ${more}><title>${x(u.name)} · ${x(t.label)} · ${x(t.name)} · ${x(t.address)}</title>${body}</g>`;
  }
  function flange(a) {
    return group(a,0,rect(-8,-13,6,26,1.2,url('trim'),'#203950')+rect(2,-13,6,26,1.2,url('trim'),'#203950')+
      rect(-2,-11,4,22,0,'#243d54')+line(-10,-10,10,-10,'#98aebd',1.5)+line(-10,10,10,10,'#748ca4',1.5));
  }
  function pump(color,lit) {
    const blades=repeated(6,i=>`<path transform="rotate(${60*i})" d="M0 -3 C-3 -9 -1 -15 5 -20 C3 -11 6 -9 7 -5 L4 0 Z" fill="${color}" opacity="${lit?1:0.74}"/>`);
    const bolts=repeated(8,i=>`<g transform="rotate(${45*i+22.5})">${circle(0,29.4,1.6,'#10263b','#afc2d1',0.8)}</g>`);
    return rect(-66,34,138,7,1.8,'#253d55','#57728b')+rect(-58,29,113,5,1.2,url('trim'))+
      '<path d="M-48 30 L-34 6 H34 L48 30 Z" fill="#315a85" stroke="#5a8db6"/>'+
      rect(-98,-11,165,22,3,url('steel'),'#42668a')+
      rect(-82,-16,11,32,2,url('trim'),'#243e55')+rect(60,-16,11,32,2,url('trim'),'#243e55')+
      rect(-27,-21,76,42,8,url('steel'),'#315c84')+repeated(6,i=>rect(31,-15+i*5.8,21,2.4,1.1,'#7ab1df','#30679b',0.8))+
      rect(27,-27,17,9,2,url('rim'),'#547999')+
      circle(0,0,36,'#092139','#456581',2)+circle(0,0,33,url('steel'),'#7198bb',1.2)+bolts+
      circle(0,0,25.3,'#102b43',color,2.6)+circle(0,0,21,'#0b2236','#315169')+blades+
      circle(0,0,6,url('trim'),'#16334a',1.8)+circle(0,0,2.5,'#305170')+flange(-91)+flange(78);
  }
  function gauge(value,t) {
    const frac=Number.isFinite(value)&&t.max>t.min ? Math.max(0,Math.min(1,(value-t.min)/(t.max-t.min))) : null;
    return rect(-3,-14,6,14,1,url('rim'))+rect(-7,-3,14,5,1,url('trim'))+
      group(0,-17,circle(0,0,22,url('trim'),'#2a4a67',2)+circle(0,0,18,'#d6e2ea','#21405c',1.2)+
        repeated(11,i=>`<g transform="rotate(${-124+i*24.8})">${line(0,-15,0,-(i%5?12:10),i>8?'#ce4949':'#42647d',i%5?1.1:1.9)}</g>`)+
        (frac===null?'':`<path transform="rotate(${-124+248*frac})" d="M-1.9 4 L0 -13 L1.9 4 Z" fill="#c4273e"/>`)+circle(0,0,2.9,'#1a3b56')+
        text(0,11,'P',9,'#45637b',700,'middle'));
  }
  function valve(value) {
    const f=Number.isFinite(value)?Math.max(0,Math.min(1,value/100)):null;
    return flange(-30)+flange(30)+rect(-4,-22,8,22,1,url('rim'))+
      rect(-18,-35,36,14,3,url('steel'),'#83b7e8')+rect(-12,-39,24,4,1,url('trim'))+
      rect(-12,-31,10,5,1,f===null?c.idle:f>0?c.green:'#17334e')+
      '<path d="M-20 -13 L20 13 V-13 L-20 13 Z" fill="url(#maHmi_trim)" stroke="#afc9dc" stroke-width="1.3"/>'+
      circle(0,0,14.5,'#10273d','#a5c1d6',1.5)+
      (f===null?'':`<g transform="rotate(${-90*f})">${rect(-2.4,-11,4.8,22,2,'#81ceef')}</g>`)+circle(0,0,3.3,'#e3f1f9');
  }
  function flowMeter() {
    return flange(-32)+flange(32)+rect(-24,-12,48,24,4,url('steel'),'#618db6')+
      rect(-5,-22,10,11,2,url('rim'))+rect(-20,-40,40,21,3,url('trim'),'#acc6d7')+
      rect(-16,-37,32,14,1.4,'#072034')+text(0,-26,'FT',11,'#71d8fc',700,'middle')+
      '<path d="M-11 -1 H5 V-5 L13 0 L5 5 V1 H-11 Z" fill="#c2e4fa"/>';
  }
  function cell(u,s,k,a,label,on,off,lit,dim=c.idle) {
    const known=s[k]===true||s[k]===false||s[k]===0||s[k]===1;
    const color=!known?c.faint:s[k]?lit:dim;
    return data(u,k,group(a,28,circle(0,-5,4.1,color)+text(12,0,label,14,c.muted)+text(48,0,known?(s[k]?on:off):'—',15,color,650)));
  }
  function analog(u,s,k,a,label,graphic) {
    const t=channel(u,k);
    if(!t) return '';
    const v=s[k];
    const digits=k==='pressure'?2:k==='valve'?0:1;
    const known=Number.isFinite(v);
    const num=known?(Math.abs(v)>9999?v.toExponential(1):v.toFixed(digits)):'—';
    const unit=short(t.unit,5);
    const out=known&&(v<t.min||v>t.max);
    const body=`<text x="${a}" y="76" text-anchor="middle" font-size="15" font-weight="500" fill="${c.muted}">${label}<tspan dx="9" font-size="21" font-weight="700" fill="${out?c.amber:c.ink}">${x(num)}</tspan><tspan dx="6" font-size="14" fill="${c.muted}">${x(unit)}</tspan></text>`+
      (graphic?group(a,130,graphic(v,t)):'');
    return data(u,k,body,`data-unit="${x(t.unit)}" data-raw-min="${x(t.rawMin)}" data-raw-max="${x(t.rawMax)}" data-min="${x(t.min)}" data-max="${x(t.max)}"`);
  }

  function row(u,s,pos) {
    const color=s.fault?c.red:s.run?c.green:c.idle;
    const label=short(u.name,11);
    const code=short(u.id,16);
    const body=rect(62,0,916,181,9,url('row'),'#29465f')+
      rect(62,14,3,18,1,color)+
      `<text x="84" y="30" font-size="16" fill="${c.accent}" font-weight="700"${code.length>8?' textLength="118" lengthAdjust="spacingAndGlyphs"':''}>${x(code)}</text>`+
      text(218,30,label,17,c.ink,650)+
      text(424,29,short(u.station,6),14,c.muted,600)+
      cell(u,s,'permit',514,'许可','正常','禁止',c.green,c.amber)+
      cell(u,s,'cmd',628,'命令','已发','撤销',c.accent)+
      cell(u,s,'run',742,'反馈','运行','停机',c.green)+
      cell(u,s,'alarm',856,'报警','故障','正常',c.red)+
      line(82,45,958,45,'#2b465b')+
      rect(36,122,968,16,1,url('pipe'),'#112e46')+
      repeated(3,i=>`<path transform="translate(${[107,361,935][i]} 130)" d="M-5 -4 L0 0 L-5 4 M2 -4 L7 0 L2 4" fill="none" stroke="#213e56" stroke-width="2.2"/>`)+
      data(u,'fault',group(229,130,pump(color,!!s.run)))+
      analog(u,s,'current',229,'电流')+
      analog(u,s,'pressure',456,'压力',gauge)+
      analog(u,s,'valve',653,'开度',valve)+
      analog(u,s,'flow',847,'流量',flowMeter);
    return `<g transform="translate(0,${pos})" data-unit-id="${x(u.id)}"><title>${x(u.name)} · ${x(u.id)} · ${x(u.station)}</title>${body}</g>`;
  }

  function svg(p,states=[]) {
    const u=p.units;
    const h=96+u.length*193+39;
    const running=u.filter(a=>states[a.line-1]&&states[a.line-1].run).length;
    const alarms=u.filter(a=>states[a.line-1]&&states[a.line-1].alarm).length;
    const active=c.green;
    const header=rect(0,0,1040,h,0,url('bg'))+rect(0,0,1040,60,0,'#102841')+line(0,60,1040,60,'#27445b')+
      '<path d="M22 31 H30 L35 21 L42 40 L47 29 H56" fill="none" stroke="#68c8fc" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'+
      text(68,38,short(p.title,20),21,c.ink,700)+
      circle(594,30,5,active)+text(608,36,'运行',15,c.muted)+text(650,37,running+' / '+u.length,19,c.ink,650)+
      circle(756,30,5,alarms?c.red:c.idle)+text(770,36,'报警',15,c.muted)+text(812,37,alarms,19,alarms?c.red:c.ink,650)+
      rect(897,15,119,30,5,'#153e5b','#286687')+text(956,36,'只读仿真',15,'#92ddff',650,'middle')+
      text(22,84,'吸水总管',14,c.muted)+text(1018,84,'排水总管',14,c.muted,500,'end');
    const pipeLen=141+193*(u.length-1);
    const manifold=[36,1004].map(a=>rect(a-10,99,20,pipeLen,2,url('riser'),'#172f45')+
      rect(a-15,95,30,7,1.5,url('trim'))+rect(a-15,99+pipeLen-3,30,7,1.5,url('trim'))+
      repeated(u.length,i=>rect(a-13,209+i*193,26,4,0.6,url('trim'))+rect(a-13,236+i*193,26,4,0.6,url('trim')))).join('');
    const footer=text(62,h-18,'工艺示意',14,c.faint,600)+
      text(154,h-18,'泵体按运行反馈着色，故障优先。仪表显示工程值。',14,c.muted)+
      text(978,h-18,'仿真数据  /  无现场控制',14,c.muted,500,'end');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1040" height="${h}" viewBox="0 0 1040 ${h}" role="img" aria-label="${x(p.title)} 排水泵组态只读仿真" style="display:block;width:100%;height:auto;font-family:'Microsoft YaHei','PingFang SC','Noto Sans CJK SC',sans-serif;font-variant-numeric:tabular-nums">
      <title>${x(p.title)} · 排水泵组态只读仿真</title>
      <desc>管线表示并联工艺示意。泵体按独立运行反馈着色，故障红色优先，不连接现场设备。</desc>
      ${defs}${header}${u.map((a,i)=>row(a,states[a.line-1]||{},96+i*193)).join('')}${manifold}${footer}
    </svg>`;
  }
  host.HMI=Object.freeze({svg,mapping});
})(window);
