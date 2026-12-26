/* PumpStudio 3.0 layout, based on the supplied demonstration project.
   Standalone engineering handoff. It never sets a live endpoint or reads a PLC. */
(() => {
  const template = () => ({"version":1,"title":"泵房仿真 · 接口待确认","items":[{"id":"m1","k":"room","p":[0,0,0],"q":[0,0,0,1],"s":[1,1,1],"line":0,"name":"泵房建筑 01","locked":true,"bind":{},"io":{}},{"id":"m2","k":"plc","p":[-6.17,-2.8275,0],"q":[0,0,0,1],"s":[1,1,1],"line":0,"name":"PLC 控制柜 01","locked":false,"bind":{},"io":{}},{"id":"m3","k":"ss","p":[-6.17,-1.6325,0],"q":[0,0,0,1],"s":[1,1,1],"line":1,"name":"软启动柜 01","locked":false,"bind":{"run":"","fault":""},"io":{}},{"id":"m4","k":"base","p":[-2.9,-0.815,0],"q":[0,0,0,1],"s":[1,1,1],"line":1,"name":"泵组底座 01","locked":false,"bind":{},"io":{}},{"id":"m5","k":"pump","p":[-2.9,-0.815,0.367],"q":[0,0,0,1],"s":[1,1,1],"line":1,"name":"卧式离心泵 01","locked":false,"bind":{"run":"","fault":""},"io":{}},{"id":"m6","k":"reducer","p":[-3.68,-0.42,0.91],"q":[0,0,1,0],"s":[0.5,1,1],"line":1,"name":"变径管 01","locked":false,"bind":{},"io":{}},{"id":"m7","k":"elbow","p":[-3.93,-0.42,0.91],"q":[0,-0.7071068,0.7071068,0],"s":[1,1,1],"line":1,"name":"90° 弯头 01","locked":false,"bind":{},"io":{}},{"id":"m8","k":"straight","p":[-4.38,-0.42,0.46],"q":[0,0.7071068,0,0.7071068],"s":[0.46,1,1],"line":1,"name":"直管 01","locked":false,"bind":{},"io":{}},{"id":"m9","k":"riser","p":[-2.9,0.97,1.6],"q":[0.5,-0.5,0.5,0.5],"s":[1,1,1],"line":1,"name":"立管取压节 01","locked":false,"bind":{},"io":{}},{"id":"m10","k":"gauge","p":[-2.9,0.63,1.835],"q":[0,0,0,1],"s":[1,1,1],"line":1,"name":"压力表 01","locked":false,"bind":{"pressure":""},"io":{}},{"id":"m11","k":"check","p":[-2.9,0.97,2.3],"q":[0.7071068,0,0.7071068,0],"s":[1,1,1],"line":1,"name":"止回阀 01","locked":false,"bind":{"valve":""},"io":{}},{"id":"m12","k":"elbow","p":[-2.9,0.97,2.7],"q":[0,-0.7071068,0,0.7071068],"s":[1,1,1],"line":1,"name":"90° 弯头 02","locked":false,"bind":{},"io":{}},{"id":"m13","k":"straight","p":[-2.9,1.42,3.15],"q":[0,0,0.7071068,0.7071068],"s":[0.14,1,1],"line":1,"name":"直管 02","locked":false,"bind":{},"io":{}},{"id":"m14","k":"mov","p":[-2.9,1.96,3.15],"q":[0,0,0.7071068,0.7071068],"s":[1,1,1],"line":1,"name":"电动蝶阀 01","locked":false,"bind":{"valve":""},"io":{}},{"id":"m15","k":"straight","p":[-2.9,2.36,3.15],"q":[0,0,0.7071068,0.7071068],"s":[0.2,1,1],"line":1,"name":"直管 03","locked":false,"bind":{},"io":{}},{"id":"m16","k":"mag","p":[-2.9,2.96,3.15],"q":[0,0,0.7071068,0.7071068],"s":[1,1,1],"line":1,"name":"电磁流量计 01","locked":false,"bind":{"flow":""},"io":{}},{"id":"m17","k":"straight","p":[-2.9,3.36,3.15],"q":[0,0,0.7071068,0.7071068],"s":[0.14,1,1],"line":1,"name":"直管 04","locked":false,"bind":{},"io":{}},{"id":"m18","k":"tee","p":[-2.9,3.95,3.15],"q":[0,0,0,1],"s":[1,1,1],"line":1,"name":"三通 01","locked":false,"bind":{},"io":{}},{"id":"m19","k":"ss","p":[-6.17,-0.4375,0],"q":[0,0,0,1],"s":[1,1,1],"line":2,"name":"软启动柜 02","locked":false,"bind":{"run":"","fault":""},"io":{}},{"id":"m20","k":"base","p":[0.65,-0.815,0],"q":[0,0,0,1],"s":[1,1,1],"line":2,"name":"泵组底座 02","locked":false,"bind":{},"io":{}},{"id":"m21","k":"pump","p":[0.65,-0.815,0.367],"q":[0,0,0,1],"s":[1,1,1],"line":2,"name":"卧式离心泵 02","locked":false,"bind":{"run":"","fault":""},"io":{}},{"id":"m22","k":"reducer","p":[-0.13,-0.42,0.91],"q":[0,0,1,0],"s":[0.5,1,1],"line":2,"name":"变径管 02","locked":false,"bind":{},"io":{}},{"id":"m23","k":"elbow","p":[-0.38,-0.42,0.91],"q":[0,-0.7071068,0.7071068,0],"s":[1,1,1],"line":2,"name":"90° 弯头 03","locked":false,"bind":{},"io":{}},{"id":"m24","k":"straight","p":[-0.83,-0.42,0.46],"q":[0,0.7071068,0,0.7071068],"s":[0.46,1,1],"line":2,"name":"直管 05","locked":false,"bind":{},"io":{}},{"id":"m25","k":"riser","p":[0.65,0.97,1.6],"q":[0.5,-0.5,0.5,0.5],"s":[1,1,1],"line":2,"name":"立管取压节 02","locked":false,"bind":{},"io":{}},{"id":"m26","k":"gauge","p":[0.65,0.63,1.835],"q":[0,0,0,1],"s":[1,1,1],"line":2,"name":"压力表 02","locked":false,"bind":{"pressure":""},"io":{}},{"id":"m27","k":"check","p":[0.65,0.97,2.3],"q":[0.7071068,0,0.7071068,0],"s":[1,1,1],"line":2,"name":"止回阀 02","locked":false,"bind":{"valve":""},"io":{}},{"id":"m28","k":"elbow","p":[0.65,0.97,2.7],"q":[0,-0.7071068,0,0.7071068],"s":[1,1,1],"line":2,"name":"90° 弯头 04","locked":false,"bind":{},"io":{}},{"id":"m29","k":"straight","p":[0.65,1.42,3.15],"q":[0,0,0.7071068,0.7071068],"s":[0.14,1,1],"line":2,"name":"直管 06","locked":false,"bind":{},"io":{}},{"id":"m30","k":"mov","p":[0.65,1.96,3.15],"q":[0,0,0.7071068,0.7071068],"s":[1,1,1],"line":2,"name":"电动蝶阀 02","locked":false,"bind":{"valve":""},"io":{}},{"id":"m31","k":"straight","p":[0.65,2.36,3.15],"q":[0,0,0.7071068,0.7071068],"s":[0.2,1,1],"line":2,"name":"直管 07","locked":false,"bind":{},"io":{}},{"id":"m32","k":"mag","p":[0.65,2.96,3.15],"q":[0,0,0.7071068,0.7071068],"s":[1,1,1],"line":2,"name":"电磁流量计 02","locked":false,"bind":{"flow":""},"io":{}},{"id":"m33","k":"straight","p":[0.65,3.36,3.15],"q":[0,0,0.7071068,0.7071068],"s":[0.14,1,1],"line":2,"name":"直管 08","locked":false,"bind":{},"io":{}},{"id":"m34","k":"tee","p":[0.65,3.95,3.15],"q":[0,0,0,1],"s":[1,1,1],"line":2,"name":"三通 02","locked":false,"bind":{},"io":{}},{"id":"m35","k":"ss","p":[-6.17,0.7575,0],"q":[0,0,0,1],"s":[1,1,1],"line":3,"name":"软启动柜 03","locked":false,"bind":{"run":"","fault":""},"io":{}},{"id":"m36","k":"base","p":[4.2,-0.815,0],"q":[0,0,0,1],"s":[1,1,1],"line":3,"name":"泵组底座 03","locked":false,"bind":{},"io":{}},{"id":"m37","k":"pump","p":[4.2,-0.815,0.367],"q":[0,0,0,1],"s":[1,1,1],"line":3,"name":"卧式离心泵 03","locked":false,"bind":{"run":"","fault":""},"io":{}},{"id":"m38","k":"reducer","p":[3.42,-0.42,0.91],"q":[0,0,1,0],"s":[0.5,1,1],"line":3,"name":"变径管 03","locked":false,"bind":{},"io":{}},{"id":"m39","k":"elbow","p":[3.17,-0.42,0.91],"q":[0,-0.7071068,0.7071068,0],"s":[1,1,1],"line":3,"name":"90° 弯头 05","locked":false,"bind":{},"io":{}},{"id":"m40","k":"straight","p":[2.72,-0.42,0.46],"q":[0,0.7071068,0,0.7071068],"s":[0.46,1,1],"line":3,"name":"直管 09","locked":false,"bind":{},"io":{}},{"id":"m41","k":"riser","p":[4.2,0.97,1.6],"q":[0.5,-0.5,0.5,0.5],"s":[1,1,1],"line":3,"name":"立管取压节 03","locked":false,"bind":{},"io":{}},{"id":"m42","k":"gauge","p":[4.2,0.63,1.835],"q":[0,0,0,1],"s":[1,1,1],"line":3,"name":"压力表 03","locked":false,"bind":{"pressure":""},"io":{}},{"id":"m43","k":"check","p":[4.2,0.97,2.3],"q":[0.7071068,0,0.7071068,0],"s":[1,1,1],"line":3,"name":"止回阀 03","locked":false,"bind":{"valve":""},"io":{}},{"id":"m44","k":"elbow","p":[4.2,0.97,2.7],"q":[0,-0.7071068,0,0.7071068],"s":[1,1,1],"line":3,"name":"90° 弯头 06","locked":false,"bind":{},"io":{}},{"id":"m45","k":"straight","p":[4.2,1.42,3.15],"q":[0,0,0.7071068,0.7071068],"s":[0.14,1,1],"line":3,"name":"直管 10","locked":false,"bind":{},"io":{}},{"id":"m46","k":"mov","p":[4.2,1.96,3.15],"q":[0,0,0.7071068,0.7071068],"s":[1,1,1],"line":3,"name":"电动蝶阀 03","locked":false,"bind":{"valve":""},"io":{}},{"id":"m47","k":"straight","p":[4.2,2.36,3.15],"q":[0,0,0.7071068,0.7071068],"s":[0.2,1,1],"line":3,"name":"直管 11","locked":false,"bind":{},"io":{}},{"id":"m48","k":"mag","p":[4.2,2.96,3.15],"q":[0,0,0.7071068,0.7071068],"s":[1,1,1],"line":3,"name":"电磁流量计 03","locked":false,"bind":{"flow":""},"io":{}},{"id":"m49","k":"straight","p":[4.2,3.36,3.15],"q":[0,0,0.7071068,0.7071068],"s":[0.14,1,1],"line":3,"name":"直管 12","locked":false,"bind":{},"io":{}},{"id":"m50","k":"tee","p":[4.2,3.95,3.15],"q":[0,0,0,1],"s":[1,1,1],"line":3,"name":"三通 03","locked":false,"bind":{},"io":{}},{"id":"m51","k":"stand","p":[-3.98,3.95,0],"q":[0,0,0,1],"s":[1,1,1.1886792452830188],"line":0,"name":"管道支架 01","locked":false,"bind":{},"io":{}},{"id":"m52","k":"straight","p":[-4.25,3.95,3.15],"q":[0,0,0,1],"s":[0.40499999999999997,1,1],"line":0,"name":"直管 13","locked":false,"bind":{},"io":{}},{"id":"m53","k":"flange","p":[-3.8,3.95,3.15],"q":[0,0,0,1],"s":[1,1,1],"line":0,"name":"双法兰 01","locked":false,"bind":{},"io":{}},{"id":"m54","k":"straight","p":[-3.755,3.95,3.15],"q":[0,0,0,1],"s":[0.40499999999999997,1,1],"line":0,"name":"直管 14","locked":false,"bind":{},"io":{}},{"id":"m55","k":"stand","p":[-1.305,3.95,0],"q":[0,0,0,1],"s":[1,1,1.1886792452830188],"line":0,"name":"管道支架 02","locked":false,"bind":{},"io":{}},{"id":"m56","k":"straight","p":[-2.45,3.95,3.15],"q":[0,0,0,1],"s":[1.2800000000000002,1,1],"line":0,"name":"直管 15","locked":false,"bind":{},"io":{}},{"id":"m57","k":"flange","p":[-1.125,3.95,3.15],"q":[0,0,0,1],"s":[1,1,1],"line":0,"name":"双法兰 02","locked":false,"bind":{},"io":{}},{"id":"m58","k":"straight","p":[-1.08,3.95,3.15],"q":[0,0,0,1],"s":[1.2800000000000002,1,1],"line":0,"name":"直管 16","locked":false,"bind":{},"io":{}},{"id":"m59","k":"stand","p":[2.245,3.95,0],"q":[0,0,0,1],"s":[1,1,1.1886792452830188],"line":0,"name":"管道支架 03","locked":false,"bind":{},"io":{}},{"id":"m60","k":"straight","p":[1.1,3.95,3.15],"q":[0,0,0,1],"s":[1.28,1,1],"line":0,"name":"直管 17","locked":false,"bind":{},"io":{}},{"id":"m61","k":"flange","p":[2.425,3.95,3.15],"q":[0,0,0,1],"s":[1,1,1],"line":0,"name":"双法兰 03","locked":false,"bind":{},"io":{}},{"id":"m62","k":"straight","p":[2.47,3.95,3.15],"q":[0,0,0,1],"s":[1.28,1,1],"line":0,"name":"直管 18","locked":false,"bind":{},"io":{}},{"id":"m63","k":"stand","p":[5.545,3.95,0],"q":[0,0,0,1],"s":[1,1,1.1886792452830188],"line":0,"name":"管道支架 04","locked":false,"bind":{},"io":{}},{"id":"m64","k":"straight","p":[4.65,3.95,3.15],"q":[0,0,0,1],"s":[1.0299999999999998,1,1],"line":0,"name":"直管 19","locked":false,"bind":{},"io":{}},{"id":"m65","k":"flange","p":[5.725,3.95,3.15],"q":[0,0,0,1],"s":[1,1,1],"line":0,"name":"双法兰 04","locked":false,"bind":{},"io":{}},{"id":"m66","k":"straight","p":[5.77,3.95,3.15],"q":[0,0,0,1],"s":[1.0299999999999998,1,1],"line":0,"name":"直管 20","locked":false,"bind":{},"io":{}},{"id":"m67","k":"cap","p":[-4.25,3.95,3.15],"q":[0,0,1,0],"s":[1,1,1],"line":0,"name":"盲板 01","locked":false,"bind":{},"io":{}}],"plcs":[]});
  const slots = {
    pump: ['run', 'fault', 'current', 'level', 'frequency', 'temperature', 'speed', 'power', 'remote', 'trip'],
    mov: ['valve'], mag: ['flow'], gauge: ['pressure']
  };
  const limits = {
    current: [0, 300], pressure: [0, 1.6], flow: [0, 300], valve: [0, 100],
    level: [0, 10], frequency: [0, 50], temperature: [-20, 150], speed: [0, 3000], power: [0, 500]
  };
  const clean = (s, max = 120) => String(s ?? '').trim().replace(/[\p{C}\p{Z}]/gu, ' ').slice(0, max);
  function pointLink(station, p, key) {
    const address = clean(p.address) || clean(p.name);
    if (!address) return null;
    const link = {station, node: '', address};
    if (!limits[key]) {
      link.invert = p.invert === true;
    } else {
      const [lo, hi] = limits[key];
      const min = Number(p.min ?? lo), max = Number(p.max ?? hi);
      const rawMin = Number(p.rawMin ?? 0), rawMax = Number(p.rawMax ?? 27648);
      if (![min,max,rawMin,rawMax].every(x => Number.isFinite(x) && Math.abs(x) <= 1e12)
        || min >= max || rawMin >= rawMax || (key === 'valve' && (min !== 0 || max !== 100))) {
        throw new Error('请核对 ' + clean(p.name || key) + ' 的显示范围和原始值范围');
      }
      Object.assign(link, {min,max,rawMin,rawMax});
    }
    return link;
  }
  window.pumpPlan = function pumpPlan(units) {
    const plan = template();
    if (!Array.isArray(units) || !units.length || units.length > 3) throw new Error('三维泵房支持 1 至 3 台泵');
    const byLine = new Map(), stations = new Set();
    for (const u of units) {
      const line = Number(u.line);
      if (![1,2,3].includes(line) || byLine.has(line)) throw new Error('泵位编号应为 1 至 3 且不重复');
      if (!/^PLC(?:[1-9]|[12]\d|3[0-2])$/.test(u.station)) throw new Error('请确认泵对应的 PLC 站号');
      if (!Array.isArray(u.points)) throw new Error('请确认机组点表');
      byLine.set(line, u);
      stations.add(u.station);
    }
    plan.plcs = [...stations].sort().map(id => ({
      id, name: id + ' · 示例 IP 占位，接口待确认', ip: '192.168.90.' + (10+Number(id.slice(3))),
      protocol: 'pending', port: 4840
    }));
    for (const item of plan.items) {
      if (!item.line) continue;
      const u = byLine.get(item.line);
      if (!u) {
        if (item.k === 'pump') item.name += '（预留未绑定）';
        continue;
      }
      if (item.k === 'pump') item.name = clean([u.id,u.name].filter(Boolean).join(' · '), 72) || item.name;
      const points = new Map(u.points.map(p => [p.key, p]));
      for (const k of Object.keys(item.bind)) {
        if (item.k !== 'check') item.bind[k] = clean(points.get(k)?.name);
      }
      for (const k of slots[item.k] || []) {
        const p = points.get(k);
        if (!p) continue;
        const link = pointLink(u.station, p, k);
        if (link) item.io[k] = link;
      }
    }
    return plan;
  };
})();

function pumpGroups(units){
 const arr=[];
 for(let i=0;i<units.length;i+=3){
  const group=units.slice(i,i+3),used=new Set(group.map(u=>u.station));
  // Legacy PumpStudio only accepts station identifiers PLC1, PLC2 and PLC3.
  const mapping=new Map(Array.from(used).filter(id=>/^PLC[1-3]$/.test(id)).map(id=>[id,id]));
  const free=['PLC1','PLC2','PLC3'].filter(id=>!used.has(id));
  for(const station of used)if(!mapping.has(station))mapping.set(station,free.shift());
  const plan=pumpPlan(group.map((u,k)=>({...u,line:k+1,station:mapping.get(u.station)})));
  plan.originalStations=Object.fromEntries([...mapping].map(([src,local])=>[local,src]));
  for(const plc of plan.plcs){
    const real=plan.originalStations[plc.id];
    plc.name='原工程 '+real+'（示例地址，接口待确认）';
    plc.ip='192.168.90.'+(10+Number(real.slice(3)));
  }
  plan.title='仿真泵房 第 '+(i/3+1)+' 组 '+group.map(u=>u.id).join('、');
  arr.push(plan);
 }return arr;
}
function groupFiles(units){
 const groups=pumpGroups(units);
 const result=Object.fromEntries(groups.map((a,i)=>[groups.length===1?'三维泵房.json':'三维泵房/第'+String(i+1).padStart(2,'0')+'组.json',JSON.stringify(a,null,2)]));
 if(groups.length>1)result['三维泵房/组内站号对照.csv']=Pack.csv([['组别','组内泵位','设备位号','三维组内站号','工程原站号'],...units.map((u,k)=>{const g=Math.floor(k/3);return [g+1,k%3+1,u.id,Object.keys(groups[g].originalStations).find(id=>groups[g].originalStations[id]===u.station),u.station]})]);
 return result;
}
