/* Local, opt-in profile. No network, automatic writes, or stored passphrases. */
(function (w) {
  'use strict';
  const slot = 'MineAuto.modelProfile.v1';
  const noStore = '当前浏览器不允许本地存储，请改用仅本次使用。';
  const noCrypto = '本机加密不可用，请用新版浏览器在 HTTPS 或本机地址打开，也可以仅本次使用。';
  const damaged = '加密配置格式有误或已损坏。原记录仍保留，请重新填写配置后再保存。';
  const changed = '本机配置已变更，请重新操作。';
  const fields = ['url', 'model', 'apiKey', 'route'];
  let revision = 0;

  function read() {
    try { return w.localStorage.getItem(slot); }
    catch (_) { throw new Error(noStore); }
  }
  function has() {
    try { return read() !== null; } catch (_) { return false; }
  }
  function available() {
    try {
      read();
      return !!(w.crypto && w.crypto.subtle && w.crypto.getRandomValues &&
        typeof TextEncoder === 'function' && typeof TextDecoder === 'function' &&
        typeof w.btoa === 'function' && typeof w.atob === 'function');
    } catch (_) { return false; }
  }
  function clear() {
    try {
      w.localStorage.removeItem(slot);
      revision++;
    } catch (_) { throw new Error('浏览器未能删除本机配置，请检查存储权限。'); }
  }
  function prepare(password) {
    const original = read();
    if (!available()) throw new Error(noCrypto);
    if (typeof password !== 'string' || Array.from(password).length < 8 || !password.trim())
      throw new Error('请输入至少 8 个字符的本机解锁密码。');
    const snapshot = revision;
    return function () {
      if (revision !== snapshot || read() !== original) throw new Error(changed);
    };
  }
  function profile(config) {
    if (!config || Array.isArray(config) || fields.some(k => typeof config[k] !== 'string' ||
      config[k].length > 8192 || (k !== 'route' && !config[k].trim()))) return null;
    return {url: config.url, model: config.model, apiKey: config.apiKey, route: config.route};
  }
  function encode(bytes) {
    let raw = '';
    for (let i = 0; i < bytes.length; i += 4096) raw += String.fromCharCode(...bytes.subarray(i, i+4096));
    return w.btoa(raw);
  }
  function decode(value) {
    if (typeof value !== 'string' || !value.length || value.length > 300000) throw new Error(damaged);
    return Uint8Array.from(w.atob(value), c => c.charCodeAt(0));
  }
  async function derive(password, salt, use) {
    const subtle = w.crypto.subtle;
    const pass = new TextEncoder().encode(password);
    try {
      const material = await subtle.importKey('raw', pass, 'PBKDF2', false, ['deriveKey']);
      return await subtle.deriveKey({name:'PBKDF2', hash:'SHA-256', iterations:600000, salt},
        material, {name:'AES-GCM', length:256}, false, [use]);
    } finally { pass.fill(0); }
  }
  const params = iv => ({name:'AES-GCM', iv, additionalData:new TextEncoder().encode(slot), tagLength:128});
  async function save(config, password) {
    const commit = prepare(password), obj = profile(config);
    if (!obj) throw new Error('请先检查接口地址、模型名、密钥和请求方式。');
    let record;
    try {
      const salt = w.crypto.getRandomValues(new Uint8Array(16));
      const iv = w.crypto.getRandomValues(new Uint8Array(12));
      const key = await derive(password, salt, 'encrypt');
      const data = new TextEncoder().encode(JSON.stringify(obj));
      try {
        const sealed = await w.crypto.subtle.encrypt(params(iv), key, data);
        record = JSON.stringify({v:1,salt:encode(salt),iv:encode(iv),data:encode(new Uint8Array(sealed))});
      } finally { data.fill(0); }
    } catch (_) { throw new Error('本机加密失败，未写入新配置。请检查浏览器是否支持 Web Crypto。'); }
    commit();
    // One atomic storage operation; never delete the previous record before saving.
    try { w.localStorage.setItem(slot, record); revision++; }
    catch (_) { throw new Error('保存失败，原配置未更改。请检查浏览器存储权限和剩余空间。'); }
    return true;
  }
  async function unlock(password) {
    const fresh = prepare(password), raw = read();
    if (raw === null) throw new Error('此浏览器没有保存过模型配置。');
    let salt,iv,data;
    try {
      if (raw.length > 301000) throw new Error(damaged);
      const record = JSON.parse(raw);
      if (!record || record.v !== 1) throw new Error(damaged);
      salt = decode(record.salt); iv = decode(record.iv); data = decode(record.data);
      if (salt.length !== 16 || iv.length !== 12 || data.length <= 16) throw new Error(damaged);
    } catch (_) { throw new Error(damaged); }
    let cleartext;
    try {
      const key = await derive(password, salt, 'decrypt');
      cleartext = new Uint8Array(await w.crypto.subtle.decrypt(params(iv), key, data));
    } catch (_) { throw new Error('解锁密码不正确或配置已损坏。原记录仍保留，请核对后重试。'); }
    let result;
    try { result = profile(JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(cleartext))); }
    catch (_) { throw new Error(damaged); }
    finally { cleartext.fill(0); }
    if (!result) throw new Error(damaged);
    fresh();
    return result;
  }
  w.ModelVault = Object.freeze({has, save, unlock, clear, available});
})(window);
