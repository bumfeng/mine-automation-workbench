/* 纯离线模板。网络、扫描、LAD XML 和 SCL 共用同一份串并联逻辑。
   仅为仿真与工程审查草案，无在线接口，无主程序、硬件组态、保护回路或下载功能。 */
(function (host) {
  'use strict';

  // prefix 先串联，branches 内各行并联，每行从左到右串联。! 代表逻辑常闭触点。
  function rungs(unit) {
    const r = (out, title, branches, prefix = []) => ({out, title, prefix, branches});
    return [
      r('req', unit.auto ? '启动按钮或高液位请求' : '启动按钮请求', unit.auto ? [['start'], ['high']] : [['start']]),
      r('ok', unit.auto ? '运行许可与停机条件（含低液位）' : '运行许可与停机条件', [
        unit.auto ? ['permit', '!stop', '!fault', '!low'] : ['permit', '!stop', '!fault']
      ]),
      r('hold', '新请求启动与自保持', [['hold'], ['armed', 'req', '!prev']], ['ok']),
      r('cmd', '启泵命令', [['hold', 'ok']]),
      r('alarm', '故障报警', [['fault']]),
      r('armed', '记录请求已释放', [['!req']]),
      r('prev', '保存本次请求', [['req']])
    ];
  }

  const keyOf = s => s[0] === '!' ? s.slice(1) : s;
  function scan(unit, state) {
    const next = {...state};
    const closed = s => (s[0] === '!' ? !next[s.slice(1)] : !!next[s]);
    for (const net of rungs(unit)) {
      next[net.out] = net.prefix.every(closed) && net.branches.some(branch => branch.every(closed));
    }
    return next;
  }

  const clean = s => String(s == null ? '' : s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g,'');
  const X = s => clean(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  const crlf = s => s.replace(/\r?\n/g, '\r\n');
  const uidFactory = () => {
    let index = 1;
    return () => (index++).toString(16).toUpperCase();
  };
  const multilingual = (uid, kind, value) => `<MultilingualText ID="${uid()}" CompositionName="${kind}">
          <ObjectList>
            <MultilingualTextItem ID="${uid()}" CompositionName="Items">
              <AttributeList><Culture>zh-CN</Culture><Text>${X(value)}</Text></AttributeList>
            </MultilingualTextItem>
          </ObjectList>
        </MultilingualText>`;
  const doc = (profile, body) => crlf(`<?xml version="1.0" encoding="utf-8"?>
<Document>
  <Engineering version="${profile.version}" />
  ${body}
</Document>
`);
  const ns = 'http://www.siemens.com/automation/Openness/SW/';
  const warning = '仅作离线仿真草案。状态位须非保持且上电为零。未含安全回路、启动超时和失反馈保护。';
  const profiles = {V17:4, V18:4, V19:5, V20:5, V21:5};
  function buildProfile(v) {
    const version = String(v || 'V18').trim().toUpperCase().replace(/^(\d+)/, 'V$1');
    if (!Object.prototype.hasOwnProperty.call(profiles, version)) throw Error('暂不支持此博途版本');
    return {version, flg:profiles[version]};
  }

  function symbols(unit) {
    const byKey = Object.create(null);
    const names = new Set();
    const valid = s => typeof s === 'string' && /^[A-Za-z_][A-Za-z_0-9]*$/.test(s);
    if (!valid(unit.id)) throw Error('请检查设备编号');
    for (const p of unit.points) {
      if (!valid(p.name)) throw Error('请检查变量名，可用字母、数字、下划线且不能用数字开头');
      if (byKey[p.key] || names.has(p.name.toUpperCase())) throw Error('请检查重复信号或变量名 ' + p.name);
      byKey[p.key] = p;
      names.add(p.name.toUpperCase());
    }
    function name(s) {
      const key = keyOf(s);
      const point = byKey[key];
      if (!point) throw Error('缺少信号 ' + key);
      if (point.type && String(point.type).toLowerCase() !== 'bool') throw Error(point.name + ' 应为 Bool');
      return point.name;
    }
    return name;
  }

  function sclExpression(r, name) {
    const term = k => (k[0] === '!' ? 'NOT ' : '') + '"' + name(k) + '"';
    const series = row => row.map(term).join(' AND ');
    const fork = r.branches.map(row => row.length > 1 && r.branches.length > 1 ?
      '(' + series(row) + ')' : series(row)).join(' OR ');
    return r.prefix.length ? series(r.prefix) + ' AND (' + fork + ')' : fork;
  }
  function scl(unit, name, nets) {
    const lines = nets.map((r, i) => `    // ${i + 1}  ${r.title}
    "${name(r.out)}" := ${sclExpression(r, name)};`).join('\n\n');
    return crlf(`\uFEFFFUNCTION "FC_${unit.id}" : Void
{ S7_Optimized_Access := 'TRUE' }
VERSION : 0.1
BEGIN
    // ${warning}
    // 运行反馈独立采集。此源文件与对应 LAD 是同一函数的两种表示，二选一。
${lines}
END_FUNCTION
`);
  }

  // 每个网络独立编号，一次变量引用对应一个 Access。显式列出并联汇合点 O。
  function network(r, name, profile) {
    const accesses = [], parts = [], links = [];
    let id = 21;
    function access(term) {
      const a = id++;
      accesses.push(`<Access Scope="GlobalVariable" UId="${a}"><Symbol><Component Name="${X(name(term))}" /></Symbol></Access>`);
      return {a, term};
    }
    const prefix = r.prefix.map(access);
    const branches = r.branches.map(row => row.map(access));
    const coil = access(r.out);
    const pin = (part, key) => `<NameCon UId="${part}" Name="${key}" />`;
    const addPart = (p, type) => {
      p.id = id++;
      const neg = p.term[0] === '!' ? '<Negated Name="operand" />' : '';
      parts.push(neg ? `<Part Name="${type}" UId="${p.id}">${neg}</Part>` : `<Part Name="${type}" UId="${p.id}" />`);
    };
    prefix.forEach(p => addPart(p, 'Contact'));
    branches.forEach(row => row.forEach(p => addPart(p, 'Contact')));
    let join = null;
    if (branches.length > 1) {
      join = id++;
      parts.push(`<Part Name="O" UId="${join}"><TemplateValue Name="Card" Type="Cardinality">${branches.length}</TemplateValue></Part>`);
    }
    addPart(coil, 'Coil');
    function wire(...pins) {
      links.push(`<Wire UId="${id++}">${pins.join('')}</Wire>`);
    }
    const input = p => pin(p.id, 'in');
    const output = p => pin(p.id, 'out');
    const bind = p => wire(`<IdentCon UId="${p.a}" />`, pin(p.id, 'operand'));
    const starts = branches.map(row => input(row[0]));
    wire('<Powerrail />', ...(prefix.length ? [input(prefix[0])] : starts));
    prefix.forEach((p, i) => {
      bind(p);
      wire(output(p), ...(i + 1 < prefix.length ? [input(prefix[i + 1])] : starts));
    });
    branches.forEach((row, n) => {
      row.forEach((p, i) => {
        bind(p);
        const target = i + 1 < row.length ? input(row[i + 1]) : join ? pin(join, 'in' + (n + 1)) : input(coil);
        wire(output(p), target);
      });
    });
    if (join) wire(pin(join, 'out'), input(coil));
    bind(coil);
    const render = rows => rows.join('\n                ');
    return `<FlgNet xmlns="${ns}NetworkSource/FlgNet/v${profile.flg}">
              <Parts>
                ${render(accesses.concat(parts))}
              </Parts>
              <Wires>
                ${render(links)}
              </Wires>
            </FlgNet>`;
  }

  function blockXml(unit, name, nets, profile) {
    const uid = uidFactory();
    const note = multilingual(uid,'Comment', warning);
    const networks = nets.map(r => `<SW.Blocks.CompileUnit ID="${uid()}" CompositionName="CompileUnits">
        <AttributeList>
          <NetworkSource>
            ${network(r, name, profile)}
          </NetworkSource>
          <ProgrammingLanguage>LAD</ProgrammingLanguage>
        </AttributeList>
        <ObjectList>
          ${multilingual(uid, 'Comment', '"' + name(r.out) + '" := ' + sclExpression(r, name))}
          ${multilingual(uid, 'Title', r.title)}
        </ObjectList>
      </SW.Blocks.CompileUnit>`).join('\n      ');
    const number = Number.isInteger(unit.line) && unit.line > 0 && unit.line < 100 ? 100 + unit.line : 101;
    return doc(profile, `<SW.Blocks.FC ID="0">
    <AttributeList>
      <AutoNumber>true</AutoNumber>
      <HeaderVersion>0.1</HeaderVersion>
      <Interface>
        <Sections xmlns="${ns}Interface/v5">
          <Section Name="Input" />
          <Section Name="Output" />
          <Section Name="InOut" />
          <Section Name="Temp" />
          <Section Name="Constant" />
          <Section Name="Return">
            <Member Name="Ret_Val" Datatype="Void" Accessibility="Public" />
          </Section>
        </Sections>
      </Interface>
      <MemoryLayout>Optimized</MemoryLayout>
      <Name>FC_${X(unit.id)}</Name>
      <Number>${number}</Number>
      <ProgrammingLanguage>LAD</ProgrammingLanguage>
    </AttributeList>
    <ObjectList>
      ${note}
      ${networks}
      ${multilingual(uid, 'Title', unit.name + ' · 离线草案')}
    </ObjectList>
  </SW.Blocks.FC>`);
  }

  function tagXml(unit, profile) {
    const uid = uidFactory();
    const tags = unit.points.map(p => {
      const addr = String(p.address || '').trim().toUpperCase().replace(/^%?/, '%');
      if (addr === '%' || !p.type) throw Error('请补齐地址和数据类型 ' + p.name);
      const label = [unit.name, p.label || p.desc || p.comment || p.name, p.unit].filter(Boolean).join(' · ');
      return `<SW.Tags.PlcTag ID="${uid()}" CompositionName="Tags">
        <AttributeList>
          <DataTypeName>${X(p.type)}</DataTypeName>
          <ExternalAccessible>true</ExternalAccessible>
          <ExternalVisible>true</ExternalVisible>
          <ExternalWritable>false</ExternalWritable>
          <LogicalAddress>${X(addr)}</LogicalAddress>
          <Name>${X(p.name)}</Name>
        </AttributeList>
        <ObjectList>
          ${multilingual(uid, 'Comment', label)}
        </ObjectList>
      </SW.Tags.PlcTag>`;
    }).join('\n      ');
    return doc(profile,`<SW.Tags.PlcTagTable ID="0">
    <AttributeList><Name>Tags_${X(unit.id)}</Name></AttributeList>
    <ObjectList>
      ${tags}
    </ObjectList>
  </SW.Tags.PlcTagTable>`);
  }

  function files(unit, version) {
    const profile = buildProfile(version);
    const name = symbols(unit);
    const nets = rungs(unit);
    return {
      ['FC_' + unit.id + '_LAD.xml']: blockXml(unit, name, nets, profile),
      ['FC_' + unit.id + '.scl']: scl(unit, name, nets),
      ['Tags_' + unit.id + '.xml']: tagXml(unit, profile)
    };
  }
  // 每份工作簿对应一台 CPU。保留 STEP 7 表头，不手工填充 Typeobject / Version ID。
  // 用法 Pack.xlsx(TIA.plcSheets(units), {tiaVersion:'1.0'})
  function plcSheets(units) {
    if (!Array.isArray(units) || !units.length || units.some(u => u.station !== units[0].station)) {
      throw Error('请按 PLC 站分别生成变量表');
    }
    const rows = [['Name','Path','Data Type','Logical Address','Comment','Hmi Visible','Hmi Accessible','Hmi Writeable']];
    const properties = [['Path','BelongsToUnit','Accessibility']];
    for (const unit of units) {
      symbols(unit);
      const path = 'Tags_' + unit.id;
      properties.push([path,'','']);
      for (const p of unit.points) {
        const comment = [unit.name, p.label || p.name, p.unit].filter(Boolean).join(' · ');
        rows.push([p.name,path,p.type,p.address,comment,true,true,false]);
      }
    }
    return [{name:'PLCTags',rows}, {name:'TagTableProperties',rows:properties}];
  }
  host.TIA = Object.freeze({files, rungs, scan, plcSheets});
})(window);
