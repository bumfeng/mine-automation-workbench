/* Mobile-friendly import of the editable engineering tables. No physical addresses. */
(function (root) {
  'use strict'
  const fields = {
    device: ['设备表', '设备编号', '名称', '类型', '控制站'],
    port: ['点位表', '设备.点位', '信号名称', '点位类型', '单位'],
    rule: ['网络表', '网络名称', '条件', '输出点', '说明'],
    req: ['需求表', '序号', '引用', '说明', '备注']
  }
  const id = /^[a-z_][a-z0-9_]*$/i
  const valid = s => id.test(s) && s !== 'prototype' && !Object.prototype.hasOwnProperty.call(Object.prototype, s)
  const point = s => s.split('.').length === 2 && s.split('.').every(valid)
  const demo = '运行正常 | F1.Run & !F1.Fault | F1.Normal | 运行且无故障'
  const normalizeCode = s => s.replace(/[！-～]/g, a => String.fromCharCode(a.charCodeAt(0) - 65248))
    .replace(/\s+/g, ' ').replace(/ ?[.。｡﹒] ?/g, '.').replace(/[。.;；，,]+$/, '').trim()
  const error = (label,message) => { throw new Error(label+'，'+message+'。') }
  function condition(exp, target, label) {
    exp = normalizeCode(exp).replace(/&&/g,'&').replace(/\s*!\s*/g,'!').replace(/∧/g,'&').replace(/∨/g,'/')
    const parts = exp.split(/[&/]/)
    const owners = new Set([target.split('.')[0]])
    for (const item of parts) {
      const ref = item.trim().replace(/^!/,'')
      if (point(ref)) owners.add(ref.split('.')[0])
    }
    return exp.split('/').map(group=>group.split('&').map(token=>{
      token=token.trim()
      const neg=token.startsWith('!'), raw=neg?token.slice(1):token
      if (!raw) error(label,'条件有空项，请检查 &、/ 或 ! 后的点位')
      if (point(raw)) return token
      if (!valid(raw)) error(label,'条件“'+token+'”无法识别，请写设备编号.点名，如 F1.Run & !F1.Fault')
      if (owners.size !== 1) error(label,'条件涉及多台设备，请为“'+raw+'”写明设备编号，如 F1.'+raw)
      return (neg?'!':'')+target.split('.')[0]+'.'+raw
    }).join(' & ')).join(' / ')
  }
  const clean = s => s.trim().replace(/^\x60([^\x60]+)\x60$/, '$1').trim()
  const pipes = /[|｜丨│∣￨︱︲ǀ❘┃︳¦]/g
  function splitCells(line,kind,n,label) {
    const pipe = line.includes('|')
    const sep = pipe ? /\|/ : line.includes('\t') ? /\t/ : /[,，;；]/
    let cols = line.split(sep).map(clean)
    // Ignore table borders, not missing data in the middle of the row.
    if (cols[0]==='') cols.shift()
    if (cols.length>n && cols[cols.length-1]==='') cols.pop()
    // Repeated separators between populated cells from mobile or Markdown input.
    // Only accept these if the full format is unambiguous.
    if (cols.length>4 && (cols.filter(Boolean).length===4 || (kind==='port'&&cols.filter(Boolean).length===3))) cols=cols.filter(Boolean)
    if (cols.length>4 && kind==='rule' && !pipe && !line.includes('\t') && point(normalizeCode(cols[2]))) {
      // A comma in the description is part of the description.
      cols=[...cols.slice(0,3),cols.slice(3).join('，')]
    }
    if (cols.length>4) error(label,'识别到 '+cols.length+' 列，最多 4 列。请检查多余的分隔符'+(kind==='rule'?'，条件中“或者”请用 /':''))
    return cols
  }
  function rows(value,n,kind) {
    if (!Object.hasOwn(fields,kind) || !Number.isInteger(n) || n<1 || n>4) throw Error('表格类型或列数不正确。')
    const out=[], structure=fields[kind], keys=new Map()
    const lines=String(value??'').replace(/[\u200b\u2060\ufeff]/g,'').replace(pipes,'|')
      .split(/\r\n?|\n|\u2028|\u2029/)
    for(let i=0;i<lines.length;i++) {
      const lineNo=i+1, label=structure[0]+'第 '+lineNo+' 行'
      let line=lines[i].trim()
      if (!line||line.includes('---')&&/^[| :\-\t]+$/.test(line)) continue
      // Hard breaks within a logical condition, just before a separator, or after one.
      while(i+1<lines.length && i<lineNo+12) {
        const b=lines[i+1].trim()
        if (!b) break
        const before=(line.match(/\|/g)||[]).length-(line.startsWith('|')?1:0)
        const after=(b.match(/\|/g)||[]).length
        const continued = (kind==='rule' && before>0 && before<3 && (/[!！&＆/／.．]$/.test(line)||/^[&＆/／]/.test(b))) ||
          (before<n-1&&(b.startsWith('|')||line.endsWith('|')||after>0&&after<n-1))
        if (!continued || after >= n-1 + Number(b.startsWith('|'))) break
        line+=b
        i++
      }
      const cols=splitCells(line,kind,n,label)
      if (cols[0]===structure[1] && cols[1]===structure[2] && cols[2]===structure[3]) continue
      if (cols.length===1) error(label,'只识别到 1 列，请用 | 分隔'+(kind==='rule'?'，例如 '+demo:'，顺序为 '+structure.slice(1,n+1).join(' | ')))
      for(let j=0;j<n;j++) if(!cols[j] && !(kind==='rule'&&j===3))
        error(label,'缺少第 '+(j+1)+' 列“'+structure[j+1]+'”，请核对分隔符和该列内容')
      if (kind==='rule') {
        cols[2]=normalizeCode(cols[2])
        // Mobile paste can omit the separator before a Chinese description.
        if(!cols[3]){
          const joined=cols[2].match(/^([A-Za-z_]\w*\.[A-Za-z_]\w*)\s*([\u4e00-\u9fff][\u4e00-\u9fff，、。； ]+)$/)
          if(joined && point(joined[1])){cols[2]=joined[1];cols[3]=joined[2]}
        }
        if (!point(cols[2])) error(label,'输出点“'+cols[2]+'”请写完整的设备编号.点名，如 F1.Normal')
        cols[1]=condition(cols[1],cols[2],label)
        if (!cols[3]) cols[3]=cols[0]+'，条件为 '+cols[1]+'，输出 '+cols[2]
      }
      if (kind==='device'||kind==='port') {
        cols[0]=normalizeCode(cols[0])
        if(kind==='device'&&(!valid(cols[0])||/^r\d+$/i.test(cols[0]))) error(label,'设备编号无效，请用英文字母或下划线开头，避开 R 加数字的规则编号')
        if(kind==='port') {
          if(!point(cols[0])) error(label,'点位“'+cols[0]+'”须含设备编号和点名，如 F1.Run')
          cols[2]=normalizeCode(cols[2]).toUpperCase()
          if(!['DI','DO','AI','AO','M'].includes(cols[2])) error(label,'“'+cols[2]+'”不是点位类型，可用 DI、DO、AI、AO 或 M')
        }
      }
      if(kind!=='req') {
        const key=cols[kind==='rule'?2:0].toLowerCase()
        if(keys.has(key))error(label,(kind==='rule'?'输出点':'编号')+'与第 '+keys.get(key)+' 行重复，请合并或改名')
        keys.set(key,lineNo)
      }
      out.push(cols)
    }
    return out
  }
  function resolve(devices,rules) {
    const byId=new Map(), refs=new Map(), proposed=[], added=[], outputs=new Set(rules.map(r=>r.then))
    for(const d of devices) {
      if(byId.has(d.id.toLowerCase()))throw Error('设备编号重复，请核对 '+d.id+'。')
      byId.set(d.id.toLowerCase(),d)
      for(const p of d.points) {
        const key=(d.id+'.'+p.id).toLowerCase()
        if(refs.has(key))throw Error('点位重复，请核对 '+d.id+'.'+p.id+'。')
        refs.set(key,p)
      }
    }
    function get(ref,output,label) {
      if(!point(ref)) error(label,'“'+ref+'”须写成设备编号.点名')
      const [name,key]=ref.split('.'), dev=byId.get(name.toLowerCase())
      if(!dev) error(label,'设备表中找不到 '+name+'，请核对 '+ref+' 的设备编号')
      if(dev.id!==name) error(label,'设备大小写不一致，请使用 '+dev.id+'.'+key)
      let pin=refs.get(ref.toLowerCase())
      if(pin && pin.id!==key) error(label,'点名大小写不一致，请使用 '+name+'.'+pin.id)
      if(!pin) {
        const isDI=!output&&['Run','Fault'].includes(key)
        const isM=key==='Normal'&&outputs.has(ref)
        if(!isDI&&!isM) error(label, (output?'输出点 ':'条件点 ')+ref+' 未在点位表定义，请先核对编号或添加'+(output?' DO 或 M 点':'该信号'))
        const name=key==='Run'?'模拟运行反馈':key==='Fault'?'模拟故障反馈':'内部运行正常'
        pin={id:key,name,io:isDI?'DI':'M',unit:''}
        refs.set(ref.toLowerCase(),pin)
        proposed.push([dev,pin])
        added.push(ref+'（'+name+'，'+pin.io+'）')
      }
      if(output&&!['DO','M'].includes(pin.io)) error(label,ref+' 是 '+pin.io+'，不能作为输出，请指定已定义的 DO 或 M 点')
      if(!output&&!['DI','DO','M'].includes(pin.io)) error(label,ref+' 是数值信号，不能直接用于开关条件')
      return dev
    }
    rules.forEach((r,i)=>{
      const label='网络表第 '+(i+1)+' 条“'+r.name+'”'
      const target=get(r.then,true,label)
      for(const branch of r.when)for(const term of branch) {
        const ref=term.replace(/^!/,'')
        const source=get(ref,false,label)
        if(source.station!==target.station)error(label,ref+' 和 '+r.then+' 的控制站不同，请核对站点')
      }
    })
    // No changes to the caller's arrays on failure.
    for(const [dev,pin] of proposed) dev.points.push(pin)
    return {added}
  }
  root.MineManual=Object.freeze({rows,resolve})
})(typeof window==='undefined'?globalThis:window)
