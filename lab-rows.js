// Read-only views of the same plan used for LAD generation. All strings are plain text.
(function(root) {
'use strict';
const list = value => Array.isArray(value) ? value : [];
const show = value => typeof value === 'number' && Number.isFinite(value) ||
    typeof value === 'string' && value.trim() ? String(value) : '待确认';
const duration = value => {
  if (!Number.isInteger(value) || value < 0) return '待确认';
  if (value > 0 && value % 3600000 === 0) return value / 3600000 + ' 小时';
  if (value > 0 && value % 60000 === 0) return value / 60000 + ' 分钟';
  if (value > 0 && value % 1000 === 0) return value / 1000 + ' 秒';
  return value + ' 毫秒';
};

function io(plan, spec) {
  const pins = new Map(list(spec?.ports).map(p => [p.ref, p.tag]));
  const rows = [];
  for (const d of list(plan?.devices)) {
    if (!d || (spec && d.station !== spec.station)) continue;
    for (const p of list(d.points)) {
      if (!p) continue;
      const ref = d.id + '.' + p.id;
      rows.push({
        station:d.station || '', device:d.name || d.id || '', name:p.name || p.id || '',
        ref, tag:pins.get(ref) || '', io:p.io || '',
        type:['AI','AO'].includes(p.io) ? 'REAL' : ['M','DI','DO'].includes(p.io) ? 'BOOL' : '',
        unit:p.unit || ''
      });
    }
  }
  return rows;
}

function logic(plan, spec) {
  const table = [], names = new Map(io(plan, spec).map(p => [p.ref, p.name]));
  const signal = ref => {
    if (typeof ref !== 'string' || !ref) return show(ref);
    const name = names.get(ref);
    return name ? name + '（' + ref + '）' : ref;
  };
  // Negation is displayed on the raw signal, including inverted stop/permit inputs.
  const on = (ref, truth = true) => {
    if (typeof ref !== 'string' || !ref) return '待确认';
    const neg = ref.startsWith('!');
    return signal(neg ? ref.slice(1) : ref) + (truth !== neg ? ' = 1' : ' = 0');
  };
  const edge = ref => {
    if (typeof ref !== 'string' || !ref) return '待确认';
    return ref.startsWith('!') ? signal(ref.slice(1)) + ' 从 1 变为 0' : signal(ref) + ' 从 0 变为 1';
  };
  const auto = list(plan?.automation);
  const models = auto.concat(list(plan?.rules).map(r => ({...r,kind:'logic'})));
  const blocks = spec ? list(spec.blocks) : models.map((m,index) => ({index}));
  for (const b of blocks) {
    const m = models[b.index] || {};
    const name = show(m.name);
    const refs = b.index < auto.length ? list(m.req) :
      list(plan?.requirements).filter(q => list(q?.refs).includes('R' + (b.index - auto.length + 1))).map(q => q.index);
    const req = [...new Set(refs.filter(v => Number.isInteger(v) && v > 0))].join('、') || '待关联';
    function add(title, condition, action, release, first = b.first, last = b.last) {
      const net = Number.isInteger(first) && first > 0 ? first : 0;
      const network = net ? 'NW ' + net + (last > net ? '–' + last : '') : '待生成';
      table.push({name:title,condition,action,release,network,net,req});
    }
    switch (m.kind) {
      case 'logic': {
        const groups = list(m.when).map(group => list(group).map(x => on(x)).join(' 且 ') || '待确认');
        const condition = groups.length > 1 ? groups.map(v => '（' + v + '）').join(' 或 ') : groups[0] || '待确认';
        add(name, condition, on(m.then), '条件不成立时，输出为 0');
        break;
      }
      case 'timer': {
        const ms = duration(m.ms);
        if (m.mode === 'TON') {
          add(name + ' · TON 接通延时', on(m.input) + ' 持续 ' + ms, on(m.out), '输入条件消失即清零，下次满足时重新计时');
        } else if (m.mode === 'TOF') {
          add(name + ' · TOF 断开延时', on(m.input), on(m.out), '输入条件消失后保持 ' + ms + ' 再清零，期间恢复则取消断开计时');
        } else if (m.mode === 'TP') {
          add(name + ' · TP 脉冲', edge(m.input), on(m.out) + '，维持 ' + ms, '到时清零，脉冲期间不重复触发');
        } else add(name, on(m.input), signal(m.out), '定时模式待确认');
        break;
      }
      case 'sequence': {
        const steps = list(m.steps);
        if (!steps.length) add(name, edge(m.start), '步骤待确认', '待确认');
        for (const [i,step] of steps.entries()) {
          const s = step || {}, j = i + 1;
          const incoming = [];
          if (j === 1) incoming.push('空闲且无故障锁定，' + edge(m.start));
          if (i) {
            const prev = steps[i-1];
            incoming.push('第 ' + i + ' 步完成' + (prev?.jumpIf ? '且 ' + on(prev.jumpIf,false) : ''));
          }
          steps.forEach((q,k) => {
            if (q?.jumpTo === j && q.jumpIf) incoming.push('第 ' + (k+1) + ' 步完成且 ' + on(q.jumpIf));
          });
          const outputs = [...new Set(list(s.outputs))].map(x => on(x));
          const when = s.advance ? on(s.advance) + (s.holdMs === 0 ? '' : ' 持续 ' + duration(s.holdMs)) :
            s.holdMs > 0 ? '等待 ' + duration(s.holdMs) : '转移条件待确认';
          const dest = j < steps.length ? '进入第 ' + (j+1) + ' 步' : '结束，' + signal(m.done) + ' 置 1 一拍';
          const next = s.jumpIf ? '若 ' + on(s.jumpIf) + ' 则跳至第 ' + show(s.jumpTo) + ' 步，否则' + dest : dest;
          const timeout = s.timeoutMs === 0 ? '' : '或本步超时（' + duration(s.timeoutMs) + '）';
          const stop = on(m.stop) + ' 取消顺控。' + on(m.fault) + timeout + ' 时锁定 ' + signal(m.trip) + '，需复位';
          // The feedback timers precede the transition, commit and shared output networks.
          // Link to this step’s actual condition networks without assuming a fixed step length.
          const prefix = 'B' + (b.index + 1) + '_S' + j;
          const nets = spec?.fb?.nets || [];
          const last = nets.findIndex((n,k) => k+1 >= b.first && k+1 <= b.last && n.out === prefix + 'Move') + 1;
          const first = nets.findIndex((n,k) => k+1 >= b.first && k+1 <= last &&
            (n.out === prefix + 'Ready' || n.out === prefix + 'Confirm_IN')) + 1;
          add(name + ' · 第 ' + j + ' 步 ' + show(s.name), incoming.join('，或'),
            outputs.join('、') || '本步不发出动作请求',
            (m.holdLast&&j===steps.length?'进入末步时 '+signal(m.done)+' 亮一拍，保持本步请求至停止或故障。':when + ' 后，' + next + '。') + stop, first || b.first, last || b.last);
        }
        break;
      }
      case 'rotation': {
        const units = list(m.units);
        const cycle = m.switchMs === 0 ? '仅在新需求到达时轮换' : '持续有需求时每 ' + duration(m.switchMs) + ' 轮换一次';
        const conditions = '复位后先无需求，' + edge(m.demand) + ' 时开始轮值。' + cycle;
        const action = '从 ' + units.length + ' 台选 ' + show(m.duty) + ' 台。首次从第 1 台开始，轮换时从上次首台的下一台开始，跳过不可用设备，失效自动补位';
        const exit = '需求撤销时清除请求。可用数量不足时，' + on(m.shortage);
        add(name + ' · 轮换',conditions,action,exit);
        for (const [i,u] of units.entries()) {
          const tag = spec?.ports?.find(p => p.ref === u?.out)?.tag;
          const net = tag ? spec.fb.nets.findIndex(n => n.out === tag) + 1 : 0;
          add(name + ' · 候选 ' + (i+1),on(u?.available) + ' 且有需求并入选',on(u?.out),
            '失去可用条件、未入选或需求撤销时，输出为 0',net || b.first,net || b.last);
        }
        break;
      }
      case 'pid': {
        const sp = signal(m.sp), pv = signal(m.pv);
        const deviation = m.invert === true ? pv + ' 减 ' + sp : m.invert === false ? sp + ' 减 ' + pv : '调节方向待确认';
        const params = 'Kp=' + show(m.kp) + '，Ki=' + show(m.ki) + '，Kd=' + show(m.kd);
        const limits = '输出 ' + signal(m.out) + '，限幅 ' + show(m.min) + ' 至 ' + show(m.max);
        const release = '撤销许可或参数异常时输出清零，异常标志为 ' + signal(m.error);
        add(name + ' · PID 自动',on(m.enable) + ' 且 ' + on(m.auto), '每 ' + duration(m.sampleMs) +
          ' 按 ' + deviation + ' 调节。' + params + '。' + limits, release);
        add(name + ' · PID 手动',on(m.enable) + ' 且 ' + on(m.auto,false),
          '采用手动值 ' + signal(m.manual) + '。' + limits, release);
        break;
      }
      default:
        add(name, '控制类型待确认', '暂未生成动作', '请检查原始需求与模块定义');
    }
  }
  return table;
}
root.PLCRows = {logic,io};
})(window);
