// Independent acceptance checks. Only validated data is sent to the synchronous local scan model.
(function(root) {
  'use strict';
  const own = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);
  const record = v => v !== null && typeof v === 'object' && !Array.isArray(v) &&
    (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
  const numeric = n => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1e15;
  const optional = (o,k,def) => own(o,k) ? o[k] : def;
  function check(ok,msg) {if (!ok) throw Error(msg)}
  function fields(obj,keys,msg) {
    check(record(obj) && Object.keys(obj).every(k=>keys.includes(k)),msg);
  }
  const clean = v => typeof v === 'string' && v.trim().length && v.length <= 80 &&
    !/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(v);
  const point = p => p.name.length > 38 ? p.ref : p.name;
  const scalar = v => typeof v === 'boolean' ? (v ? '开' : '关') : String(v);
  const display = v => record(v) ? (v.min+' 至 '+v.max) : scalar(v);
  const fits = (v,expected) => record(expected) ?
    Number.isFinite(v) && v >= expected.min && v <= expected.max : v === expected;
  const blocked = (name,why) => ({name,description:'需核对预期用例',pass:null,
    expected:'尚未核对',actual:why,steps:[]});

  function decode(step,i,ports) {
    const part='第 '+(i+1)+' 步';
    fields(step,['ticks','inputs','expect'],part+' 只接受 ticks、inputs 和 expect。');
    check(own(step,'ticks') && Number.isSafeInteger(step.ticks) && step.ticks >= 1 && step.ticks <= 600,part+' 需要 1 至 600 拍。');
    check(own(step,'inputs'),part+' 缺少 inputs，无变化时填空对象。');
    const replay={ticks:step.ticks,inputs:{}}, assertions=[];
    function read(group,side) {
      check(record(group) && Object.keys(group).length <= 64,part+' 的'+side+'应为点名和值组成的对象，最多 64 项。');
      for (const [ref,value] of Object.entries(group)) {
        const p=ports.get(ref);
        const shown=/^[a-zA-Z_][a-zA-Z_0-9]*\.[a-zA-Z_][a-zA-Z_0-9]*$/.test(ref)?ref.slice(0,100):'无效点名';
        check(p && p.side===side,part+' 的 '+shown+' 不是本站已绑定的'+side+'。');
        const label=part+' 的 '+shown;
        if(p.type==='Bool') check(typeof value==='boolean',label+' 只能填写 true 或 false。');
        else if(side==='输出' && record(value)) {
          fields(value,['min','max'],label+' 的区间只接受 min 和 max。');
          check(own(value,'min') && own(value,'max') && numeric(value.min) && numeric(value.max) &&
            value.min<=value.max,label+' 的预期区间无效。');
        } else check(numeric(value),label+' 需要有效数值。');
        if(side==='输出') assertions.push({p,value});
        else replay.inputs[p.tag]=value;
      }
    }
    read(step.inputs,'输入');
    read(optional(step,'expect',{}),'输出');
    return {replay,assertions};
  }
  function run(spec,plan) {
    if (!plan || !own(plan,'tests') || plan.tests===undefined) return [];
    if(!Array.isArray(plan.tests) || plan.tests.length>12)
      return [blocked('预期用例','tests 应为数组，最多 12 个用例。本次未执行。')];
    if(!plan.tests.length)return [];
    if(!spec?.fb?.nets || !Array.isArray(spec.ports) || !root.MinePLC?.scan)
      return [blocked('预期用例','程序尚未生成，无法核对输出。')];
    const ports = new Map(spec.ports.map(p=>[p.ref,p]));
    const stations = new Set((plan.devices||[]).map(d=>d.station));
    const dt = spec.sampleMs||100;
    // Bound all work per invocation, including big fan-in networks and large FB memory.
    const terms=spec.fb.nets.reduce((n,net)=>n+(net.call?20:net.when.reduce((x,row)=>x+row.length,0)),0);
    const cost=spec.fb.nets.length + spec.ports.length + Object.keys(spec.fb.statics).length + terms;
    let budget=Math.min(1500,Math.floor(600000/Math.max(1,cost)));
    const results=[];
    for(let j=0;j<plan.tests.length;j++) {
      const t=plan.tests[j];
      let name='预期用例 '+(j+1);
      try {
        fields(t,['name','station','req','steps'],'每个用例只接受 name、station、req 与 steps。');
        check(['name','station','req','steps'].every(k=>own(t,k)),'用例缺少名称、控制站、需求序号或步骤。');
        check(clean(t.name),'请给用例填写 1 至 80 字的简短名称。');
        name=t.name.trim();
        check(clean(t.station) && stations.has(t.station),'找不到用例对应的控制站。');
        if(t.station!==spec.station) continue;
        check(Array.isArray(t.req) && t.req.length>0 && t.req.length<=32 &&
          t.req.every(n=>Number.isSafeInteger(n) && n>0 && n<=plan.requirements.length),
          'req 必须指向原始需求的有效行号。');
        check(Array.isArray(t.steps) && t.steps.length>=1 && t.steps.length<=12,'每个用例需有 1 至 12 个步骤。');
        const parts=Array.from(t.steps,(v,i)=>decode(v,i,ports));
        check(parts.some(v=>v.assertions.length),'请至少给出一个明确的预期输出。');
        const ticks=parts.reduce((n,v)=>n+v.replay.ticks,0);
        check(ticks<=600,'单个用例不能超过 600 拍。请缩短用例。');
        check(ticks+2<=budget,'本次试算超过计算量上限，请拆分测试。');
        budget-=ticks+2;
        const initial=[{ticks:1,inputs:{MasterPermit:true,ResetReq:true}},{ticks:1,inputs:{ResetReq:false}}];
        const steps=[],signals={MasterPermit:true};
        let state={};
        function apply(step) {
          steps.push(step);
          Object.assign(signals,step.inputs);
          for(let i=0;i<step.ticks;i++) state=root.MinePLC.scan(spec,state,signals,dt);
        }
        initial.forEach(apply);
        const summary='需求 '+[...new Set(t.req)].join('、')+' · 每拍 '+dt+' ms';
        let count=0;
        const expected=[],actual=[];
        let failure;
        for(const [i,{replay,assertions}] of parts.entries()) {
          apply(replay);
          for(const {p,value} of assertions) {
            const live=state.mem[p.tag];
            check(p.type==='Bool' ? typeof live==='boolean' : Number.isFinite(live),
              '试算未返回有效的 '+p.ref+'，请检查程序。');
            const label='第 '+(i+1)+' 步 '+point(p);
            count++;
            if(!fits(live,value)){
              failure={description:summary+' · 第 '+(i+1)+' 步不一致',
                expected:label+' = '+display(value),actual:label+' = '+scalar(live)};
              break;
            }
            expected.push(label+' = '+display(value));
            actual.push(label+' = '+scalar(live));
          }
          if(failure)break;
        }
        const compact=items=>items.length<=3 ? items.join('，') : items.slice(-2).join('，')+'（共 '+count+' 项）';
        results.push({name,steps,pass:!failure,...(failure || {
          description:summary+' · '+count+' 项预期一致',expected:compact(expected),actual:compact(actual)
        })});
      } catch(err) {
        results.push(blocked(name,err.message||'预期用例无法执行，请检查点名与步骤。'));
      }
    }
    return results;
  }
  root.PLCExpect=Object.freeze({run});
})(window);
