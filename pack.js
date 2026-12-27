/* Local-only point-list export and import. No macros, formula engine or remote resources. */
(function (root) {
  'use strict';
  const MB = 1024 * 1024, limit = 8 * MB;
  const encoder = new TextEncoder();
  const text = v => v == null ? '' : String(v);
  const fail = message => { throw new Error(message); };
  const bad = () => fail('无法读取工作簿。请另存为未加密的 .xlsx 或 CSV 文件。');
  const large = () => fail('点表内容过多。请分成较小的文件再导入。');
  const crcTable = Uint32Array.from({length: 256}, (_, x) => {
    for (let n = 0; n < 8; n++) x = (x >>> 1) ^ ((x & 1) ? 0xedb88320 : 0);
    return x;
  });
  function crc32(data) {
    let c = 0xffffffff;
    for (let i = 0; i < data.length; i++) c = (c >>> 8) ^ crcTable[(c ^ data[i]) & 255];
    return (c ^ 0xffffffff) >>> 0;
  }

  // Store each member without compression so export also works with older file:// browsers.
  function zip(files) {
    const parts = [], directory = [], today = new Date();
    const date = ((Math.max(1980, today.getFullYear()) - 1980) << 9) | ((today.getMonth() + 1) << 5) | today.getDate();
    const time = (today.getHours() << 11) | (today.getMinutes() << 5) | (today.getSeconds() >> 1);
    let offset = 0, size = 0;
    for (const [name, value] of Object.entries(files)) {
      const path = encoder.encode(name);
      const bin = value instanceof Uint8Array ? value : encoder.encode(text(value));
      if (!name || /[:\\\x00-\x1f]/.test(name) || name.split('/').some(p => !p || p === '.' || p === '..') || path.length > 65535) fail('导出文件名无效。');
      if (directory.length >= 65534 || offset + bin.length > 128 * MB) fail('导出包过大，请分批导出。');
      const local = new Uint8Array(30 + path.length), dir = new Uint8Array(46 + path.length);
      const a = new DataView(local.buffer), b = new DataView(dir.buffer);
      a.setUint32(0, 0x04034b50, true);
      a.setUint16(4, 20, true);
      a.setUint16(6, 0x0800, true);
      a.setUint16(10, time, true);
      a.setUint16(12, date, true);
      a.setUint32(14, crc32(bin), true);
      a.setUint32(18, bin.length, true);
      a.setUint32(22, bin.length, true);
      a.setUint16(26, path.length, true);
      local.set(path, 30);
      b.setUint32(0, 0x02014b50, true);
      b.setUint16(4, 20, true);
      dir.set(local.subarray(4, 30), 6);
      b.setUint32(42, offset, true);
      dir.set(path, 46);
      parts.push(local, bin);
      directory.push(dir);
      offset += local.length + bin.length;
      size += dir.length;
    }
    const out = new Uint8Array(offset + size + 22), end = new DataView(out.buffer, offset + size);
    let pos = 0;
    for (const part of parts.concat(directory)) { out.set(part, pos); pos += part.length; }
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, directory.length, true);
    end.setUint16(10, directory.length, true);
    end.setUint32(12, size, true);
    end.setUint32(16, offset, true);
    return out;
  }

  function csv(rows) {
    function field(value) {
      let s = text(value);
      // Prefix potentially active strings. Keep ordinary signed decimal measurements numeric.
      if (/^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/.test(s) && !/^[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return '\uFEFF' + rows.map(r => r.map(field).join(',')).join('\r\n') + '\r\n';
  }

  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const pkg = 'http://schemas.openxmlformats.org/package/2006/';
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const styles = xml + '<styleSheet xmlns="' + ns + '">' +
    '<fonts count="2"><font><sz val="10"/><color rgb="FF152C40"/><name val="Helvetica Neue"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Helvetica Neue"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF155286"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right style="thin"><color rgb="FFFFFFFF"/></right><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="3"><xf xfId="0" numFmtId="0" fontId="0" fillId="0" borderId="0"/>' +
    '<xf xfId="0" numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '<xf xfId="0" numFmtId="0" fontId="0" fillId="0" borderId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  function escape(s) {
    return text(s).replace(/_(?=x[0-9a-f]{4}_)/gi, '_x005F_')
      .replace(/[\x00-\x08\x0b-\x0d\x0e-\x1f\ufffe\uffff]/g, c => '_x' + c.charCodeAt(0).toString(16).padStart(4,'0') + '_')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  const decodeCell = s => s.replace(/_x([0-9a-f]{4})_/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  function letters(n) {
    let s = '';
    for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s;
    return s;
  }
  const lineWidth = s => s.replace(/[^\x00-\xff]/g, 'WW').length;
  function worksheet(rows, register) {
    if (!Array.isArray(rows) || rows.length > 20000) large();
    const count = rows.reduce((w, r) => Math.max(w, r.length), 1);
    if (count > 256) large();
    const widths = Array(count).fill(11), parts = [];
    rows.forEach((row, i) => row.forEach((v,j) => {
      if (text(v).length > 32767) fail('单元格内容超过 Excel 限制，请缩短文字。');
      for (const line of text(v).split(/\r\n?|\n/)) {
        widths[j] = Math.min(64, Math.max(widths[j], Math.ceil(lineWidth(line) * 1.12) + (i ? 3 : 7)));
      }
    }));
    const ref = 'A1:' + letters(count - 1) + Math.max(1, rows.length);
    parts.push(xml, '<worksheet xmlns="', ns, '"><dimension ref="', ref, '"/>',
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>',
      '<sheetFormatPr defaultRowHeight="19"/><cols>');
    widths.forEach((w,i) => parts.push('<col min="', i+1, '" max="', i+1, '" width="', w, '" customWidth="1"/>'));
    parts.push('</cols><sheetData>');
    rows.forEach((row, i) => {
      let lines = 1;
      const cells = row.map((v,j) => {
        const measured = text(v).split(/\r\n?|\n/).reduce((a,s) => a + Math.max(1, Math.ceil(lineWidth(s) * 1.12 / (widths[j] - (i ? 3 : 7)))), 0);
        lines = Math.max(lines, measured);
        const start = '<c r="' + letters(j) + (i+1) + '" s="' + (i ? 2 : 1) + '"';
        if (typeof v === 'number' && Number.isFinite(v)) return start + '><v>' + v + '</v></c>';
        if (typeof v === 'boolean') return start + ' t="b"><v>' + (v ? 1 : 0) + '</v></c>';
        // All engineering identifiers are literal strings. No user input becomes an Excel expression.
        if (register) return start + ' t="s"><v>' + register(text(v)) + '</v></c>';
        return start + ' t="inlineStr"><is><t xml:space="preserve">' + escape(v) + '</t></is></c>';
      });
      parts.push('<row r="', i+1, '" ht="', Math.min(408, (i ? 21 : 28) + (lines-1) * 16), '" customHeight="1">', cells.join(''), '</row>');
    });
    parts.push('</sheetData><autoFilter ref="', ref, '"/></worksheet>');
    return parts.join('');
  }
  function xlsx(sheets, options = {}) {
    if (!Array.isArray(sheets) || !sheets.length || sheets.length > 64) fail('请导出 1 至 64 张工作表。');
    const files = {}, names = new Set();
    const relations = list => xml + '<Relationships xmlns="' + pkg + 'relationships">' + list.map(([type,target], i) =>
      '<Relationship Id="rId' + (i+1) + '" Type="' + rel + '/' + type + '" Target="' + target + '"/>').join('') + '</Relationships>';
    const links = [], tabs = [], types = [], packageLinks = [['officeDocument','xl/workbook.xml']];
    // Use a shared string table in exchange workbooks for readers expecting Excel's native format.
    const dictionary = new Map();
    let stringCount = 0;
    function register(s) {
      stringCount++;
      if (!dictionary.has(s)) dictionary.set(s, dictionary.size);
      return dictionary.get(s);
    }
    const addType = (path, type) => types.push('<Override PartName="/xl/' + path + '" ContentType="' + mime + type + '+xml"/>');
    addType('workbook.xml', 'sheet.main');
    addType('styles.xml', 'styles');
    sheets.forEach((sheet, i) => {
      const original = text(sheet.name).replace(/[\u0000-\u001f\\\/:*?\[\]]/g, ' ').trim().replace(/^'+|'+$/g,'') || '表' + (i+1);
      let name = original.slice(0,31).replace(/['\ud800-\udbff]+$/g,'') || '表' + (i+1);
      for (let n = 2; names.has(name.toLowerCase()); n++) {
        const suffix = '_' + n;
        name = original.slice(0,31 - suffix.length).replace(/[\ud800-\udbff]$/,'') + suffix;
      }
      names.add(name.toLowerCase());
      const path = 'worksheets/sheet' + (i+1) + '.xml';
      links.push(['worksheet', path]);
      tabs.push('<sheet name="' + escape(name) + '" sheetId="' + (i+1) + '" r:id="rId' + (i+1) + '"/>');
      addType(path, 'worksheet');
      files['xl/' + path] = worksheet(sheet.rows, options.tiaVersion ? register : null);
    });
    if (options.tiaVersion) {
      if (!/^\d+\.\d+$/.test(options.tiaVersion)) fail('请检查博途点表的版本号。');
      packageLinks.push(['custom-properties','docProps/custom.xml']);
      types.push('<Override PartName="/docProps/custom.xml" ContentType="application/vnd.openxmlformats-officedocument.custom-properties+xml"/>');
      files['docProps/custom.xml'] = xml + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="2" name="TIA_Version"><vt:lpwstr>' + escape(options.tiaVersion) + '</vt:lpwstr></property></Properties>';
      links.push(['sharedStrings','sharedStrings.xml']);
      addType('sharedStrings.xml','sharedStrings');
      files['xl/sharedStrings.xml'] = xml + '<sst xmlns="' + ns + '" count="' + stringCount + '" uniqueCount="' + dictionary.size + '">' +
        Array.from(dictionary.keys(), s => '<si><t xml:space="preserve">' + escape(s) + '</t></si>').join('') + '</sst>';
    }
    links.push(['styles', 'styles.xml']);
    files['xl/styles.xml'] = styles;
    files['xl/workbook.xml'] = xml + '<workbook xmlns="' + ns + '" xmlns:r="' + rel + '"><bookViews><workbookView activeTab="0"/></bookViews><sheets>' + tabs.join('') + '</sheets></workbook>';
    files['xl/_rels/workbook.xml.rels'] = relations(links);
    files['_rels/.rels'] = relations(packageLinks);
    files['[Content_Types].xml'] = xml + '<Types xmlns="' + pkg + 'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + types.join('') + '</Types>';
    return zip(files);
  }
  function decode(bytes, csvMode) {
    const opts = {fatal:true};
    if (bytes[0] === 255 && bytes[1] === 254) return new TextDecoder('utf-16le',opts).decode(bytes);
    if (bytes[0] === 254 && bytes[1] === 255) return new TextDecoder('utf-16be',opts).decode(bytes);
    try { return new TextDecoder('utf-8',opts).decode(bytes); }
    catch (e) {
      if (csvMode) {
        try { return new TextDecoder('gb18030',opts).decode(bytes); }
        catch (e) { fail('无法识别文件编码，请另存为 UTF-8 CSV。'); }
      }
      bad();
    }
  }
  function parseDelimited(s, tsv) {
    if (s.includes('\0')) fail('无法识别文本。请使用 CSV 或 XLSX 点表。');
    s = s.replace(/^\ufeff/,'');
    const separator = /^sep=([,;\t])\r?\n/i.exec(s);
    if (separator) s = s.slice(separator[0].length);
    const counters = {',':0, '\t':0, ';':0};
    let quote = false;
    for (const c of s) {
      if (c === '"') quote = !quote;
      if (!quote && (c === '\r' || c === '\n')) break;
      if (!quote && (c === ',' || c === '\t' || c === ';')) counters[c]++;
    }
    const sep = separator ? separator[1] : tsv || counters['\t'] ? '\t' : counters[';'] > counters[','] ? ';' : ',';
    const rows = [];
    let row = [], field = '', quoted = false, closed = false, total = 0;
    const push = () => {
      if (row.length >= 256 || ++total > 150000) large();
      row.push(field);
      field = '';
      closed = false;
    };
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (quoted) {
        if (c !== '"') field += c;
        else if (s[i+1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (c === sep) push();
      else if (c === '\r' || c === '\n') {
        push();
        if (rows.length >= 20000) large();
        rows.push(row);
        row = [];
        if (c === '\r' && s[i+1] === '\n') i++;
      } else if (closed) {
        if (!/\s/.test(c)) fail('CSV 引号后的分隔符有误，请检查第 ' + (rows.length+1) + ' 条记录。');
      } else if (c === '"' && !field) quoted = true;
      else field += c;
      if (field.length > 32767) large();
    }
    if (quoted) fail('CSV 中有未闭合的双引号。');
    if (field || row.length || closed) { push(); rows.push(row); }
    return rows;
  }

  // Only read the XML parts needed by the point-list importer. Never follow external links.
  async function inflate(data, expected) {
    let decompressor;
    try { decompressor = new DecompressionStream('deflate-raw'); }
    catch (e) { fail('当前浏览器无法解压此工作簿。请换用新版浏览器，或另存为 CSV 再导入。'); }
    const reader = new Blob([data]).stream().pipeThrough(decompressor).getReader();
    const out = new Uint8Array(expected);
    let pos = 0;
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      if (pos + value.length > expected) { await reader.cancel(); bad(); }
      out.set(value, pos);
      pos += value.length;
    }
    if (pos !== expected) bad();
    return out;
  }
  function archive(bytes) {
    const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    function u16(p) { if (p < 0 || p+2 > d.byteLength) bad(); return d.getUint16(p,true); }
    function u32(p) { if (p < 0 || p+4 > d.byteLength) bad(); return d.getUint32(p,true); }
    let end = bytes.length - 22;
    const floor = Math.max(end - 65535, 0);
    while (end >= floor && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--;
    if (end < floor || u16(end+4) || u16(end+6) || u16(end+8) !== u16(end+10)) bad();
    const count = u16(end+10), files = new Map();
    let p = u32(end+16), expanded = 0;
    const central = p;
    if (count > 2048 || p + u32(end+12) !== end) bad();
    for (let i=0; i<count; i++) {
      if (u32(p) !== 0x02014b50 || (u16(p+8) & 1)) bad();
      const n = u16(p+28), name = decode(bytes.subarray(p+46,p+46+n));
      if (files.has(name) || name.includes('\0')) bad();
      files.set(name,{method:u16(p+10),crc:u32(p+16),packed:u32(p+20),size:u32(p+24),start:u32(p+42)});
      p += 46 + n + u16(p+30) + u16(p+32);
    }
    if (p !== end) bad();
    return {
      has: name => files.has(name),
      async xml(name) {
        const entry = files.get(name);
        if (!entry) bad();
        const {method,crc,packed,size,start} = entry;
        expanded += size;
        if (size > 10 * MB || expanded > 24 * MB) large();
        if (u32(start) !== 0x04034b50 || u16(start+8) !== method || (u16(start+6)&1) || (method !== 0 && method !== 8)) bad();
        const a = start + 30 + u16(start+26) + u16(start+28);
        if (a + packed > central || decode(bytes.subarray(start+30,start+30+u16(start+26))) !== name) bad();
        const raw = bytes.subarray(a, a+packed);
        const bin = method === 8 ? await inflate(raw,size) : raw;
        if (bin.length !== size || crc32(bin) !== crc) bad();
        const source = decode(bin);
        if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(source) || /<\?xml-stylesheet/i.test(source)) bad();
        const doc = new DOMParser().parseFromString(source,'application/xml');
        if (!doc.documentElement || doc.getElementsByTagNameNS('*','parsererror').length || doc.doctype) bad();
        return doc.documentElement;
      }
    };
  }
  const children = (node, key) => node ? Array.from(node.children).filter(e => e.localName === key) : [];
  const first = (node, key) => node && Array.from(node.children).find(e => e.localName === key);
  function rich(node) {
    if (!node) return '';
    const v = Array.from(node.children).map(e => e.localName === 't' ? e.textContent :
      e.localName === 'r' ? children(e,'t').map(t => t.textContent).join('') : '').join('');
    if (v.length > 32767) large();
    return decodeCell(v);
  }
  async function readBook(bytes) {
    const source = archive(bytes), targets = new Map(), sheets = [];
    const book = await source.xml('xl/workbook.xml');
    const rels = await source.xml('xl/_rels/workbook.xml.rels');
    for (const r of children(rels,'Relationship')) {
      if (!/\/worksheet$/.test(r.getAttribute('Type') || '') || r.getAttribute('TargetMode') === 'External') continue;
      let target = r.getAttribute('Target') || '';
      if (target.startsWith('/')) target = target.slice(1);
      else target = 'xl/' + target.replace(/^\.\//,'');
      if (!/^xl\/worksheets\/[^\/\\:]+\.xml$/i.test(target)) bad();
      targets.set(r.getAttribute('Id'),target);
    }
    const strings = source.has('xl/sharedStrings.xml') ?
      children(await source.xml('xl/sharedStrings.xml'),'si').map(rich) : [];
    let total = 0, rowCount = 0, characters = 0;
    for (const tab of children(first(book,'sheets'),'sheet')) {
      const id = tab.getAttribute('r:id') || tab.getAttributeNS(rel,'id') || Array.from(tab.attributes).find(a => a.localName === 'id')?.value;
      const target = targets.get(id);
      if (!target) continue;
      if (sheets.length >= 64) large();
      const name = decodeCell(tab.getAttribute('name') || '工作表'), rows = [];
      const sheet = await source.xml(target);
      for (const r of children(first(sheet,'sheetData'),'row')) {
        const pos = Number(r.getAttribute('r') || rows.length+1);
        if (!Number.isInteger(pos) || pos <= rows.length) bad();
        rowCount += pos - rows.length;
        if (rowCount > 20000) large();
        while (rows.length < pos-1) rows.push([]);
        const row = [];
        for (const c of children(r,'c')) {
          const ref = c.getAttribute('r');
          let col = row.length;
          if (ref) {
            const m = /^([A-Z]{1,3})(\d+)$/i.exec(ref);
            if (!m || Number(m[2]) !== pos) bad();
            col = 0;
            for (const ch of m[1].toUpperCase()) col = col * 26 + ch.charCodeAt(0) - 64;
            col--;
          }
          if (col < row.length) bad();
          if (col >= 256 || (total += col + 1 - row.length) > 150000) large();
          while (row.length < col) row.push('');
          const type = c.getAttribute('t');
          const v = first(c,'v');
          let value = v ? v.textContent : '';
          if (type === 'inlineStr') value = rich(first(c,'is'));
          else if (type === 's' && value !== '') {
            if (!/^\d+$/.test(value) || Number(value) >= strings.length) bad();
            value = strings[Number(value)];
          } else if (type === 'str') value = decodeCell(value);
          else if (type === 'b' && value !== '') value = value === '1' ? 'TRUE' : 'FALSE';
          else if (type === 'e') value = '';
          if (value.length > 32767 || (characters += value.length) > 8 * MB) large();
          row.push(value);
        }
        rows.push(row);
      }
      sheets.push({name, rows});
    }
    if (!sheets.length) bad();
    return sheets;
  }
  async function read(file) {
    if (!file || !file.size) fail('请选择有内容的点表文件。');
    if (file.size > limit) fail('文件超过 8 MB，请将所需点表单独另存后导入。');
    const filename = file.name || '点表';
    if (/\.(xls|xlsm|xlsb|ods)$/i.test(filename)) fail('请将工作簿另存为 .xlsx 或 CSV 后导入。');
    const buffer = file.arrayBuffer ? await file.arrayBuffer() : await new Promise((ok, reject) => {
      const fr = new FileReader();
      fr.onload = () => ok(fr.result);
      fr.onerror = () => reject(fr.error);
      fr.readAsArrayBuffer(file);
    });
    const data = new Uint8Array(buffer);
    if (/\.xlsx$/i.test(filename) || (data[0] === 80 && data[1] === 75 && data[2] === 3 && data[3] === 4)) {
      try { return await readBook(data); }
      catch (e) { if (e && /[\u4e00-\u9fff]/.test(e.message)) throw e; bad(); }
    }
    if (data[0] === 0xd0 && data[1] === 0xcf) bad();
    return [{name:filename.replace(/\.[^.]+$/,''),rows:parseDelimited(decode(data,true),/\.tsv$/i.test(filename))}];
  }
  root.Pack = Object.freeze({zip, xlsx, csv, read});
})(typeof window === 'undefined' ? globalThis : window);
