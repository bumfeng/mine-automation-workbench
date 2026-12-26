/* TIA Portal V18 · SimaticML · S7-1200 / S7-1500
   只构建离线 LAD 功能块，调用的 FB 需先存在于目标项目中。
   when 为并联支路的数组，支路内串联，前缀 ! 指常闭。网络按给定顺序执行。 */
(function (host) {
  'use strict';

  const base = 'http://www.siemens.com/automation/Openness/SW/';
  const types = new Map('Bool Byte Word DWord LWord SInt USInt Int UInt DInt UDInt LInt ULInt Real LReal Time LTime'.split(' ').map(t => [t.toLowerCase(), t]));
  const owns = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const escape = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff\ud800-\udfff]/gu, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  function requireThat(ok, msg) {
    if (!ok) throw new Error('LAD XML · ' + msg);
  }
  function identifier(s) {
    requireThat(typeof s === 'string' && /^[A-Za-z_\u3400-\u9fff][\w\u3400-\u9fff]*$/.test(s), '请检查标识符 ' + s);
    return s;
  }
  function typeOf(s) {
    const t = types.get(String(s).toLowerCase());
    requireThat(t, '不支持的数据类型 ' + s);
    return t;
  }
  function startValue(s, type, name) {
    const value = String(s).trim();
    const invalid = '请检查 ' + name + ' 的 ' + type + ' 起始值';
    if (type === 'Bool') {
      requireThat(/^(0|1|true|false)$/i.test(value), invalid);
      return /^(true|1)$/i.test(value) ? 'true' : 'false';
    }
    if (type === 'Time' || type === 'LTime') {
      requireThat(/^(?:L?T(?:IME)?)#-?(?:\d+(?:\.\d+)?(?:ms|us|ns|s|m|h|d)_?)+$/i.test(value), invalid);
    } else if (type === 'Real' || type === 'LReal') {
      requireThat(/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:E[+-]?\d+)?$/i.test(value) && Number.isFinite(Number(value)), invalid);
    } else {
      requireThat(/^[-+]?\d+$/.test(value), invalid);
    }
    return value;
  }
  function buildInterface(spec) {
    const defaults = spec.defaults || {};
    const names = new Set(), symbols = new Map();
    function section(sectionName, members) {
      const lines = Object.entries(members || {}).map(([raw, t]) => {
        const name = identifier(raw);
        requireThat(!names.has(name.toUpperCase()), '重复声明 ' + name);
        names.add(name.toUpperCase());
        const instance = sectionName === 'Static' && /^"[^"]+"$/.test(t);
        const type = instance ? '"' + identifier(t.slice(1, -1)) + '"' : typeOf(t);
        symbols.set(name, {sectionName, type, instance});
        const member = '<Member Name="' + name + '" Datatype="' + escape(type) + '"';
        if (!owns(defaults, name)) return member + ' />';
        requireThat(!instance, '实例不能直接设置起始值 ' + name);
        return member + '><StartValue>' + escape(startValue(defaults[name], type, name)) + '</StartValue></Member>';
      });
      const open = '<Section Name="' + sectionName + '"';
      return lines.length ? open + '>\n            ' + lines.join('\n            ') + '\n          </Section>' : open + ' />';
    }
    const sections = [section('Input', spec.inputs), section('Output', spec.outputs), section('InOut'),
      section('Static', spec.statics), section('Temp'), section('Constant')];
    for (const name of Object.keys(defaults)) requireThat(symbols.has(name), '起始值引用了未声明变量 ' + name);
    return {symbols, sections:sections.join('\n          ')};
  }

  // 每个网络内所有对象共用一个数值编号序列，包括调用实例和导线。
  function network(net, symbols) {
    let next = 21;
    const accesses = [], parts = [], wires = [];
    const pin = (id, name) => '<NameCon UId="' + id + '" Name="' + name + '" />';
    const ident = id => '<IdentCon UId="' + id + '" />';
    const rail = '<Powerrail />';
    function wire(...ends) {
      wires.push('<Wire UId="' + next++ + '">' + ends.join('') + '</Wire>');
    }
    function use(name, write, expected) {
      const sym = symbols.get(name);
      requireThat(sym && !sym.instance, '未声明普通变量 ' + name);
      requireThat(!write || sym.sectionName !== 'Input', '不能写入输入变量 ' + name);
      requireThat(!expected || expected === sym.type, name + ' 应为 ' + expected + '，实际为 ' + sym.type);
      const id = next++;
      accesses.push('<Access Scope="LocalVariable" UId="' + id + '"><Symbol><Component Name="' + name + '" /></Symbol></Access>');
      return {id, type:sym.type};
    }
    if (net.call) {
      requireThat(!net.when && !net.out, '调用网络不可混入触点线圈');
      const call = net.call, block = identifier(call.name), instance = identifier(call.instance);
      const sym = symbols.get(instance);
      requireThat(sym && sym.instance && sym.type === '"' + block + '"', '静态实例 ' + instance + ' 的声明应为 "' + block + '"');
      const seen = new Set(), args = [], declared = call.types || {};
      for (const [section, fields] of [['Input',call.inputs],['Output',call.outputs]]) {
        for (const [formal, local] of Object.entries(fields || {})) {
          const port = identifier(formal), key = port.toUpperCase();
          requireThat(!seen.has(key) && key !== 'EN' && key !== 'ENO', '调用端口重复或占用系统引脚 ' + port);
          seen.add(key);
          const variable = use(local, section === 'Output', owns(declared, port) ? typeOf(declared[port]) : null);
          args.push({port, section, ...variable});
        }
      }
      for (const port of Object.keys(declared)) requireThat(args.some(a => a.port === port), '未连接的调用端口 ' + port);
      const id = next++, instanceId = next++;
      const params = args.map(a => '<Parameter Name="' + a.port + '" Section="' + a.section + '" Type="' + a.type + '" />');
      parts.push(['<Call UId="' + id + '">', '  <CallInfo Name="' + block + '" BlockType="FB">',
        '    <Instance Scope="LocalVariable" UId="' + instanceId + '"><Component Name="' + instance + '" /></Instance>',
        ...params.map(p => '    ' + p), '  </CallInfo>', '</Call>'].join('\n                '));
      // 无条件调用。Permit 等是普通输入，不能替代 en，否则会漏掉停机时的状态更新。
      wire(rail, pin(id, 'en'));
      for (const arg of args) {
        const access = ident(arg.id), port = pin(id, arg.port);
        if (arg.section === 'Input') wire(access, port);
        else wire(port, access);
      }
    } else {
      requireThat(Array.isArray(net.when) && net.when.length > 0, '线圈缺少支路 ' + net.out);
      const rows = net.when.map(row => {
        requireThat(Array.isArray(row) && row.length > 0, '存在空支路 ' + net.out);
        return row.map(term => {
          requireThat(typeof term === 'string', '触点应为局部符号');
          const neg = term.startsWith('!');
          return {neg, access:use(neg ? term.slice(1) : term, false, 'Bool').id};
        });
      });
      const result = use(net.out, true, 'Bool');
      // 先按电源轨引出顺序列出首个触点，再按电流方向列出后续触点、汇合点和线圈。
      for (let column = 0; rows.some(row => column < row.length); ++column) {
        for (const row of rows) {
          const part = row[column];
          if (!part) continue;
          part.id = next++;
          parts.push('<Part Name="Contact" UId="' + part.id + '"' + (part.neg ? '><Negated Name="operand" /></Part>' : ' />'));
        }
      }
      const join = rows.length > 1 ? next++ : null;
      if (join) parts.push('<Part Name="O" UId="' + join + '"><TemplateValue Name="Card" Type="Cardinality">' + rows.length + '</TemplateValue></Part>');
      const coil = next++;
      parts.push('<Part Name="Coil" UId="' + coil + '" />');
      wire(rail, ...rows.map(row => pin(row[0].id, 'in')));
      rows.forEach((row, b) => row.forEach((contact, i) => {
        wire(ident(contact.access), pin(contact.id, 'operand'));
        const sink = row[i + 1] ? pin(row[i + 1].id, 'in') : join ? pin(join, 'in' + (b + 1)) : pin(coil, 'in');
        wire(pin(contact.id, 'out'), sink);
      }));
      if (join) wire(pin(join, 'out'), pin(coil, 'in'));
      wire(ident(result.id), pin(coil, 'operand'));
    }
    return ['<FlgNet xmlns="' + base + 'NetworkSource/FlgNet/v4">', '  <Parts>',
      ...accesses.concat(parts).map(s => '    ' + s), '  </Parts>', '  <Wires>', ...wires.map(s => '    ' + s),
      '  </Wires>', '</FlgNet>'].join('\n            ');
  }

  function fb(spec) {
    requireThat(/^V?18$/i.test(String(spec.version == null ? 'V18' : spec.version).trim()), '仅支持博途 V18 格式');
    const name = identifier(spec.name), number = Number(spec.number);
    requireThat(Number.isInteger(number) && number > 0 && number < 65536, '请检查功能块编号 ' + spec.number);
    requireThat(Array.isArray(spec.nets) && spec.nets.length, name + ' 缺少网络');
    const {symbols, sections} = buildInterface(spec);
    let serial = 1;
    const uid = () => (serial++).toString(16).toUpperCase();
    const text = (kind, s) => '<MultilingualText ID="' + uid() + '" CompositionName="' + kind + '"><ObjectList>' +
      '<MultilingualTextItem ID="' + uid() + '" CompositionName="Items"><AttributeList><Culture>zh-CN</Culture><Text>' +
      escape(s || '') + '</Text></AttributeList></MultilingualTextItem></ObjectList></MultilingualText>';
    const comment = text('Comment', spec.comment || '离线工程草案，须在目标项目核对接口、编译并仿真。');
    const networks = spec.nets.map((net, index) => {
      const id = uid();
      let graph;
      try { graph = network(net, symbols); }
      catch (error) { throw new Error(name + ' 网络 ' + (index + 1) + ' · ' + error.message); }
      return ['<SW.Blocks.CompileUnit ID="' + id + '" CompositionName="CompileUnits">',
        '  <AttributeList>', '    <NetworkSource>', '      ' + graph, '    </NetworkSource>',
        '    <ProgrammingLanguage>LAD</ProgrammingLanguage>', '  </AttributeList>', '  <ObjectList>',
        '    ' + text('Comment', net.comment), '    ' + text('Title', net.title || '网络 ' + (index + 1)),
        '  </ObjectList>', '</SW.Blocks.CompileUnit>'].join('\n      ');
    });
    return ['<?xml version="1.0" encoding="utf-8"?>', '<Document>', '  <Engineering version="V18" />',
      '  <SW.Blocks.FB ID="0">', '    <AttributeList>', '      <AutoNumber>false</AutoNumber>',
      '      <HeaderVersion>0.1</HeaderVersion>', '      <Interface>',
      '        <Sections xmlns="' + base + 'Interface/v5">', '          ' + sections, '        </Sections>',
      '      </Interface>', '      <MemoryLayout>Optimized</MemoryLayout>', '      <Name>' + name + '</Name>',
      '      <Number>' + number + '</Number>', '      <ProgrammingLanguage>LAD</ProgrammingLanguage>',
      '    </AttributeList>', '    <ObjectList>', '      ' + comment, ...networks.map(n => '      ' + n),
      '      ' + text('Title', spec.title || name), '    </ObjectList>', '  </SW.Blocks.FB>', '</Document>', '']
      .join('\n').replace(/\r?\n/g, '\r\n');
  }
  host.TiaXml = Object.freeze({fb});
})(typeof window === 'undefined' ? globalThis : window);
