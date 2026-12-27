'use strict';
const mineModel=(()=>{
 let active=null, saved=false, seq=0, busy;
 let requested=new URLSearchParams(location.search).get("setup")==="ylai";
 const onWeb=false; // Static site and portable file use direct connections only.
 const allowed=()=>location.protocol==='https:'||location.protocol==='file:'||['127.0.0.1','localhost'].includes(location.hostname);
 const presets=apiProtocol.presets, vault=window.ModelVault;
 function refresh(){
   const pill=$('apiSwitch');if(!pill)return;
   const state=active?'已设置':vault.has()?'待解锁':'未设置';
   pill.title='API 设置 · '+state;
   pill.classList.toggle('ready',!!active);pill.classList.toggle('locked',!active&&vault.has());
   const hint=$('apiHint');
   if(hint)hint.textContent=active?active.model:state;
   if($('sApi'))$('sApi').textContent='API 设置 · '+state;
   if($('gApi')){$('gApi').title=active?active.model:state;$('gApi').classList.toggle('ready',!!active);$('gApi').classList.toggle('locked',!active&&vault.has());$('gApiState').textContent=state}
 }
 function clearForm(){
   for(const field of ['myKey','myPass','myUnlock'])if($(field))$(field).value='';
 }
 function forget(){
  clearForm();seq++;busy?.abort();busy=null;
 }
 function stop(){cancelBackground();forget();active=null;saved=false;refresh()}
 $('modal').addEventListener('close',()=>{if(!$('modal').open){confirmAction=null;forget()}});
 window.addEventListener('pagehide',()=>{stop();if($('modal').open)$('modal').close()});
 window.addEventListener('pageshow',refresh);
 window.addEventListener('storage',e=>{if(e.key===null||e.key==='MineAuto.modelProfile.v1'){if(saved){stop();closeBox()}refresh()}});
 const done=(msg)=>{forget();closeBox();refresh();say(msg)};
 const serviceName=c=>new URL(c.url).hostname;
 const destination=c=>c.route==='direct'?'浏览器直连':'本站中转';
 function checkConfig(c){
   if(!c||typeof c.url!=='string'||!allowed()||apiProtocol.urlOf(c.url)!==c.url)throw Error('地址无效，请重新设置。');
   if(c.route!=='direct'&&(!onWeb||!Object.hasOwn(presets,c.route)||presets[c.route][1]!==c.url))throw Error('接口地址与服务商不一致，请重新设置。');
   apiProtocol.validate(c.model,c.apiKey);
   if(c.apiKey.length<7||c.model.includes(c.apiKey)||c.url.includes(c.apiKey))throw Error('请核对密钥，勿把密钥填入模型名称或网址。');
   return c;
 }
 function unlock(after=false){
   modal('解锁 API 设置','<div class="aiPanel"><p>本浏览器已保存加密配置。解锁后在本标签页内使用，解锁密码只在本机处理。</p><label class="apiLabel">解锁密码<input type="password" autocomplete="off" id="myUnlock" maxlength="180" placeholder="输入保存时设置的密码"></label><p class="hint">忘记密码时可清除本机配置后重填。不会删除工程。</p>'+btn('apiClear','清除配置','','small')+'</div>',async()=>{
      const field=$('myUnlock');if(!field)return;
      const token=++seq;const pwd=field.value;field.value='';
      try{
       const c=await vault.unlock(pwd);
       if(token!==seq||!$('modal').open||!$('myUnlock'))return;
       active=checkConfig(c);saved=true;refresh();if(after){reviewSend(after)}else settings();
      }catch(e){if(field.isConnected)error(e)}
   },'解锁');
 }
 function clearAsk(){
   modal('清除 API 配置','<div class="aiPanel"><p>将清除本页面的临时密钥和本浏览器的加密记录，保留泵房工程和点表。不会注销服务商的密钥。</p></div>',()=>{
    if(vault.has())vault.clear();stop();done('已清除本机 API 配置');
   },'确认清除');
 }
 function settings(){
   if(!allowed()){modal('API 设置','<div class="aiPanel">同网临时链接使用明文 HTTP，不能填写密钥。请打开 HTTPS 公开网页，或用自己电脑上的单文件网页。'+planPasteBtn()+'</div>');return}
   if(vault.has()&&!active){unlock();return}
   const which=requested?'ylai':active?.route==='direct'?'custom':active?.route||'custom';
   const route=which!=='custom'&&onWeb?which:'direct';
   const initUrl=presets[which]?.[1]||active?.url||'';
   const reuse=active&&active.route===route&&active.url===initUrl;
   requested=false;
   const directOnly=!onWeb;
   const field=(id,label,value,tip,type='text',max=540)=>'<label class="apiLabel">'+label+'<input type="'+type+'" name="'+id+'" id="'+id+'" maxlength="'+max+'" autocomplete="off" autocapitalize="none" spellcheck="false" value="'+esc(value)+'" placeholder="'+esc(tip)+'"></label>';
   modal('API 设置','<div class="configBox">'+
   '<label class="apiLabel">服务商<select id="myVendor">'+[['custom','自定义'],...Object.keys(presets).map(k=>[k,presets[k][0]])].map(([v,n])=>'<option value="'+v+'" '+(v===which?'selected':'')+'>'+n+'</option>').join('')+'</select></label>'+
   '<div id="urlBox">'+field('myURL','接口地址',initUrl,'https://服务商地址/v1','url')+'</div>'+
   '<div class="apiInfo" id="howRoute"></div>'+
   '<div id="quickSwitch" hidden>'+btn('swapYlai','切到 YLAI 本站中转','','small')+'</div>'+
   '<div class="lineCheck" id="lineCheck" hidden>'+btn('checkLine','检查线路','wave','small')+'<span>不发送密钥或工程</span></div>'+
   '<div class="apiInfo" role="status" id="lineStatus"></div>'+
   field('myKey','API 密钥','',reuse?'已设置，留空沿用原密钥':'粘贴密钥，无需 Bearer 前缀','password',4096)+
   '<div class="listHead"><label for="myModel">模型名称</label>'+btn('getModels','读取模型','list','small')+'</div>'+
   '<input type="text" id="myModel" name="myModel" maxlength="160" autocapitalize="none" spellcheck="false" autocomplete="off" placeholder="从列表选择，或手填准确的模型 ID" value="'+esc(reuse?active.model:'')+'">'+
   '<div id="modelNote" class="apiInfo" aria-live="polite"></div><div id="availableBox" hidden><select id="myAvailable" aria-label="可用模型"></select></div>'+
   waitBox('apiLimit')+
   '<label class="remember"><input id="myRemember" type="checkbox" '+(saved?'checked':'')+(!vault.available()?' disabled':'')+'> 加密保存在本机</label>'+
   '<div id="vaultPwd" hidden>'+field('myPass','解锁密码','','至少 8 位，请勿使用 API 密钥','password',180)+'</div>'+
   '<p class="apiInfo" id="vaultDesc"></p>'+
   '<div class="toolsAPI">'+btn('apiTest','测试连接','wave','small')+(saved?btn('apiLock','锁定','','small'):'')+(active||vault.has()?btn('apiClear','清除配置','','small'):'')+'</div>'+
   '<div id="testResult" class="apiInfo" aria-live="polite"></div></div>',saveSettings,'保存设置');
   const vendor=$('myVendor');
   function routeText(){
     const middle=vendor.value!=='custom'&&!directOnly;
     $('howRoute').textContent=middle?'本站中转 · 读取模型和解析时，密钥经本站转发至 '+new URL(presets[vendor.value][1]).hostname+'，本站不保存密钥。':'本版由浏览器直接连接模型，服务商须允许跨域访问。读取模型时只向所填地址发送密钥，不发送工程。';
     $('myURL').readOnly=vendor.value!=='custom';
     $('lineCheck').hidden=!(middle&&vendor.value==='ylai');
     $('quickSwitch').hidden=true;
     if(onWeb&&vendor.value==='custom'){
      try{if(apiProtocol.urlOf($('myURL').value)===presets.ylai[1])$('quickSwitch').hidden=false}catch{}
     }
   }
   function mark(source){
     seq++;busy?.abort();busy=null;$('err').textContent='';
     const out=$('testResult');out.className='apiInfo';out.textContent='';
     for(const action of ['apiTest','getModels','checkLine']){
       const b=document.querySelector('[data-a="'+action+'"]');if(b)b.disabled=false;
     }
     if(source!=='myModel'){
      $('availableBox').hidden=true;$('myAvailable').replaceChildren();$('modelNote').textContent='';
      $('modelNote').className='apiInfo';
     }else {
       $('modelNote').textContent=$('availableBox').hidden?'':'请核对模型名称，再点“测试连接”。';
     }
     if(source!=='myKey'&&source!=='myModel')$('lineStatus').textContent='';
     if($('lineStatus').dataset.working==='1')$('lineStatus').textContent='';
     let reuse=false;
     try{reuse=active&&apiProtocol.urlOf($('myURL').value)===active.url&&(vendor.value==='custom'||directOnly?'direct':vendor.value)===active.route}catch{}
     $('myKey').placeholder=reuse?'已设置，留空沿用原密钥':'请填写此服务商的 API 密钥';
   }
   vendor.onchange=()=>{
     $('myURL').value=vendor.value==='custom'?'':presets[vendor.value][1];
     $('myKey').value='';$('myModel').value='';routeText();mark('vendor');
   };
   function showRemember(){
     const yes=$('myRemember').checked;$('vaultPwd').hidden=!yes;
     if(saved)$('myPass').placeholder='修改配置时请再次输入解锁密码';
     $('vaultDesc').textContent=yes?'仅本机保留密文，重新打开时需要密码。':'仅在当前标签页使用，刷新或关闭即失效。'+(saved?'保存后将删除原加密记录。':'')+(!vault.available()?'本浏览器不支持加密保存。':'');
     if(!yes)$('myPass').value='';
   }
   $('myRemember').onchange=showRemember;
   for(const k of ['myURL','myKey','myModel'])$(k).oninput=()=>{if(k==='myURL'){$('myKey').value='';routeText()}mark(k);if(k==='myModel')$('myAvailable').value=$('myModel').value.trim()};
   $('myAvailable').onchange=()=>{
     const id=$('myAvailable').value;
     if(!id)return;
     $('myModel').value=id;mark('myModel');
     $('modelNote').textContent='已选择模型，请点“测试连接”验证能否生成工程。';
   };
   routeText();showRemember();
 }
 async function discover(check=false){
   const note=$(check?'lineStatus':'modelNote'),sel=$('myAvailable');
   if(!note||!sel)return;
   const route=$('myVendor').value;
   const current=route!=='custom'&&onWeb?route:'direct';
   if(check&&current!=='ylai')return;
   const token=++seq;
   busy?.abort();const controller=busy=new AbortController();
   const timer=setTimeout(()=>controller.abort(),26000);
   const buttons=[...document.querySelectorAll('[data-a="checkLine"],[data-a="getModels"],[data-a="apiTest"]')];
   buttons.forEach(b=>b.disabled=true);
   try{
     $('err').textContent='';$('testResult').textContent='';
     if(!check){sel.replaceChildren();$('availableBox').hidden=true}
     const c=check?null:readSettings(true);
     note.className='apiInfo showTest';note.dataset.working='1';
     note.textContent=check?'正在检查服务商线路，不发送密钥…':'正在读取可用模型，不发送工程…';
     let models;
     if(current==='direct'){
       models=await apiProtocol.listModels(c.url,c.apiKey,controller.signal);
     }else{
       const payload=check?{provider:current,action:'check'}:{provider:current,action:'models',apiKey:c.apiKey};
       let data,res;
       try{
        res=await fetch('/api/personal',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',redirect:'error',cache:'no-store',signal:controller.signal,body:JSON.stringify(payload)});
        data=await res.json();
       }catch{throw Error('未收到本站中转响应，请检查网络或刷新工作台。')}
       if(token!==seq||!note.isConnected)return;
       if(!res.ok)throw Error(data.error||'请求未完成，请稍后再试。');
       if(check){
        const status=data.status;
        if(status===401||status===200&&data.format){
           note.className='apiInfo apiOK';
           note.textContent='已收到服务商响应（HTTP '+status+'）。尚未验证密钥，请填写新密钥再点“读取模型”。';
        }else{
           note.className='apiInfo apiFail';
           note.textContent='服务商返回 HTTP '+status+'。'+(status===403?'访问受限，请核对服务商的访问条件。':status===200?'未确认模型列表格式，请核对接口地址。':'请核对服务商是否支持该模型列表地址。');
        }
        return;
       }
       models=data.models;
     }
     if(token!==seq||!note.isConnected)return;
     if(!Array.isArray(models)||!models.length)throw Error('服务商没有返回模型列表，可以手填准确的模型 ID。');
     const prev=$('myModel').value.trim();
     sel.add(new Option('请选择可用的对话模型',''));
     for(const model of models)sel.add(new Option(model,model));
     if(models.includes(prev))sel.value=prev;
     $('availableBox').hidden=false;
     note.className='apiInfo apiOK';
     note.textContent='已读取 '+models.length+' 个模型。'+(prev&&!models.includes(prev)?'当前名称不在列表里，请重新选择。':'请选择支持文字对话的模型，再测试连接。');
     sel.scrollIntoView({block:'nearest'});
   }catch(e){
    if(token!==seq||!note.isConnected)return;
    note.className='apiInfo apiFail';note.textContent=controller.signal.aborted?'读取接口已超时。此项独立于模型解析时限。':e.message;note.scrollIntoView({block:'nearest'});
   }finally{clearTimeout(timer);if(seq===token){note.dataset.working='0';buttons.forEach(b=>b.disabled=false)}}
 }
 function readSettings(listOnly=false){
   const url=apiProtocol.urlOf($('myURL').value),provider=$('myVendor').value;
   const route=provider==='custom'||!onWeb?'direct':provider;
   const apiKey=$('myKey').value.trim()||(active&&url===active.url&&route===active.route?active.apiKey:'');
   if(!apiKey)throw Error('请填写对应服务商的 API 密钥。更换地址后需要重新填写。');
   return checkConfig({url,model:listOnly?'model-list':$('myModel').value.trim(),apiKey,route});
 }
 async function saveSettings(){
   if(!$('myURL'))return;
   const form=$('myURL'),save=$('body').querySelector('[data-a="confirm"]');
   try{
     const c=readSettings(),yes=$('myRemember').checked;
     const picker=$('myAvailable');
     if(!$('availableBox').hidden&&picker&&!Array.from(picker.options).some(o=>o.value===c.model))throw Error('此名称不在刚读取的模型列表中，请选择可用模型。');
     if(yes){
       const pass=$('myPass').value;
       if(pass===c.apiKey||pass.length<8)throw Error('请另设至少 8 位解锁密码。');
       const ok=saved&&active&&active.url===c.url;
       save.disabled=true;
       if(ok)await vault.unlock(pass);
       if(!form.isConnected||!$('modal').open)return;
       await vault.save(c,pass);
     }else if(vault.has())vault.clear();
     if(!$('modal').open||!form.isConnected)return;
     rememberWait(Number($('apiLimit').value));active=c;saved=yes;done(yes?'模型设置已加密保存':'模型设置已在本标签页生效');
   }catch(e){if(form.isConnected){save.disabled=false;error(e)}}
 }
 let limit=300;
 try{const n=Number(localStorage.getItem('mine-auto.wait'));if(apiProtocol.canWait.includes(n))limit=n}catch{}
 function choices(value){return apiProtocol.canWait.map(n=>'<option value="'+n+'" '+(n===value?'selected':'')+'>'+n/60+' 分钟</option>').join('')}
 function rememberWait(n){
   if(!apiProtocol.canWait.includes(n))return;
   limit=n;try{localStorage.setItem('mine-auto.wait',String(n))}catch{}
 }
 const sec=start=>Math.floor((Date.now()-start)/1000);
 function waitBox(id){return '<label class="waitPick">模型最长等待<select id="'+id+'">'+choices(limit)+'</select></label>'}
 function connectError(status){
   return [408,504,524].includes(status)?'网关提前超时（HTTP '+status+'），可缩短说明或换用响应更快的模型。':
    status?'中转未返回可读数据（HTTP '+status+'）。请核对网络或服务状态。':'中转连接未完成。请检查网络，或稍后手动重试。';
 }
 async function output(res,phase){
   let result;
   if((res.headers.get('content-type')||'').includes('application/x-ndjson')){
     const update=line=>{
       if(!line.trim())return;
       const item=JSON.parse(line);
       if(item.phase){phase(item.phase);return}
       result=item;
     };
     try{
       if(!res.body?.getReader){(await res.text()).split('\n').forEach(update)}
       else{
        const reader=res.body.getReader(),decoder=new TextDecoder();let rest='';
        for(;;){
          const part=await reader.read();
          rest+=decoder.decode(part.value||new Uint8Array(),{stream:!part.done});
          const lines=rest.split('\n');rest=lines.pop();
          lines.forEach(update);
          if(part.done){update(rest);break}
        }
       }
     }catch{throw Error('中转传输中断，未收到完整结果。请检查网络后重试。')}
   }else{
    try{result=await res.json()}catch{throw Error(connectError(res.status))}
   }
   if(!res.ok||!result?.plan)throw Error(result?.error||'中转连接结束，未收到完整结果。请稍后重试。');
   return result.plan;
 }
 async function invoke(c,text,mode,ctrl,max,phase){
   if(!c.admin)checkConfig(c);
   if(!text.trim()||text.length>(mode==='pump'?4000:mode==='revise'?24000:mode.startsWith('sema')?62000:12000))throw Error('请核对输入内容长度。');
   if(c.apiKey&&text.includes(c.apiKey)||/\bsk-[a-zA-Z0-9._-]{14,}/.test(text))throw Error('请从说明中移除密钥。');
   const remote=c.route!=='direct';
   const timer=setTimeout(()=>ctrl.abort(),(max+(remote?6:0))*1000);
   try{
    let plan;
    if(!remote){
      phase('direct');plan=await apiProtocol.ask(c.url,c.model,c.apiKey,text,ctrl.signal,fetch,mode,phase);
    }else{
      const params={mode,wait:max,pulse:true,text:mode==='ping'?'':text};
      if(!c.admin)Object.assign(params,{provider:c.route,model:c.model,apiKey:c.apiKey,test:mode==='ping'});
      let res;
      try{
       res=await fetch(c.admin?'/api/plan':'/api/personal',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',redirect:'error',cache:'no-store',signal:ctrl.signal,body:JSON.stringify(params)});
      }catch{throw Error(connectError())}
      plan=await output(res,phase);
    }
    if(ctrl.signal.aborted)throw Error();
    return plan;
   }catch(e){
    if(ctrl.signal.aborted)throw Error(remote?'网页等待超时，未收到完整结果。中转限时 '+max+' 秒，网页另留 6 秒传输时间。':'本次直连超过 '+max+' 秒，已停止等待。');
    throw e;
   }finally{clearTimeout(timer)}
 }
 const phases={start:'正在连接中转',direct:'正在等待服务商回复',waiting:'中转已接收，等待模型',reply:'服务商已响应，读取结果'};
 function stopwatch(target,start,max,ctrl){
    let stage='start';
    const paint=()=>{if(target.isConnected)target.textContent=phases[stage]+' · '+sec(start)+' 秒 / '+max+' 秒'};
    const clock=setInterval(()=>{if(!target.isConnected||ctrl.signal.aborted)clearInterval(clock);else paint()},1000);
    paint();
    return {stage:v=>{if(Object.hasOwn(phases,v)){stage=v;paint()}},stop:()=>clearInterval(clock)};
 }
 function testAsk(){
   const c=readSettings();
   if(!$('availableBox').hidden&&!Array.from($('myAvailable').options).some(o=>o.value===c.model))throw Error('请先选择列表中的对话模型。');
   const out=$('testResult');$('err').textContent='';
   out.className='apiInfo showTest';out.innerHTML='将通过'+destination(c)+'向 <b>'+esc(serviceName(c))+'</b> 发送简短对话测试，可能计费。不会发送工程。'+btn('runTest','确认测试','','small');
   out.scrollIntoView({block:'nearest'});
 }
 async function testNow(){
   const target=$('testResult'),start=Date.now();let token;
   try{
    const c=readSettings();token=++seq;
    const controls=[...document.querySelectorAll('[data-a="checkLine"],[data-a="getModels"],[data-a="apiTest"]')];
    controls.forEach(b=>b.disabled=true);
    const ctrl=busy=new AbortController(), max=Number($('apiLimit').value);
    const status=stopwatch(target,start,max,ctrl);
    try{
     const value=await invoke(c,apiProtocol.ping,'ping',ctrl,max,status.stage);
     if(token!==seq||!target.isConnected)return;
     if(!value?.ping)throw Error('未能确认对话格式。');
     target.textContent='对话连接成功，用时 '+sec(start)+' 秒。保存后可解析，工程格式需另行验证。';target.className='apiInfo apiOK';
    }finally{status.stop();if(token===seq)controls.forEach(b=>b.disabled=false)}
   }catch(e){if(target.isConnected&&(token===undefined||token===seq)){target.textContent=e.message+'（用时 '+sec(start)+' 秒）';target.className='apiInfo apiFail';target.scrollIntoView({block:'nearest'})}}
 }
  let bgController
 function cancelBackground(){bgController?.abort();bgController=null}
 function client(){const selected=active;return active?{name:destination(active)+' · '+serviceName(active),model:active.model,match:()=>!!active&&active===selected}:null}
 const sameClient=token=>!!token&&token.match()
 async function checked(c,text,mode,ctrl,max,phase,repair){
    let plan=await invoke(c,text,mode,ctrl,max,phase)
    if(mode!=='open'||ctrl.signal.aborted)return plan
    const issue=MineDraft.assess(plan,text)
    if(!issue||MineDraft.parse(text))return plan
    repair()
    const source=OpenLogic.split(text).map((s,i)=>(i+1)+'. '+s).join('\n')
    const extra=JSON.stringify({requirements:source,diagnostic:issue})
    try{
      const fixed=await invoke(c,extra,'revise',ctrl,max,phase)
      if(!MineDraft.assess(fixed,text))return fixed
      if((!plan.devices?.length||plan.unstructured)&&fixed.devices?.length)return fixed
      return plan
    }catch(e){
      if(ctrl.signal.aborted)throw e
      if(plan&&typeof plan==='object')return {...plan,_revisionError:'自动补写未完成。'+e.message}
      throw e
    }
 }
 async function background(token,text,repair){
   if(!sameClient(token))throw Error('模型设置有变化，请重新开启。')
   cancelBackground()
   const ctrl=bgController=new AbortController()
   try{
    const plan=await checked(active,text,'open',ctrl,limit,()=>{},repair)
    if(ctrl.signal.aborted||!sameClient(token))throw Error('已停止本次分析。')
    return plan
   }finally{if(bgController===ctrl)bgController=null}
 }

 const modeTitle={pump:'排水专用解析',open:'AI 生成程序',advice:'AI 自由分析'};
 const inputFor=mode=>$(mode==='pump'?'prompt':'gInput').value.trim();
 function reviewSend(mode='pump',admin=null){
   const c=admin||active,text=inputFor(mode);
   if(!text)throw Error('请先填写工程要求。');
   if(!c)return settings();
   if(!admin&&text.includes(c.apiKey)||/\bsk-[a-zA-Z0-9._-]{14,}/.test(text))throw Error('请先移除说明中的密钥。');
   const title=modeTitle[mode];
   const how=mode==='pump'?'排水模式只生成独立泵模板。涉及其他工艺或复杂逻辑，请切到通用工程。':mode==='open'?'先提取工艺、提出程序和预期结果，再自动检查。若没有形成可用逻辑，会将原文及检查提示再发送一次补写，最多调用两次。简单顺启可以直接用已标明的本机试算值。':'按你指定的范围自由作答。只生成文字分析，原工程保持不变。';
   const who=admin?'管理员接口 · '+esc(c.host):destination(c)+' · '+esc(serviceName(c));
   modal(title,'<div class="aiPanel"><b>'+who+'　'+esc(c.model)+'</b><p>'+how+'</p><div class="aiText">'+esc(text)+'</div>'+waitBox('reviewLimit')+'<p>按上述范围发送，可能计费。请先脱敏。'+(c.route==='direct'||admin?'':'个人密钥经本站转发。')+'</p>'+btn('apiConfig','API 设置','gear','small')+'</div>',async()=>{
    if((!admin&&active!==c)||text!==inputFor(mode)){error(Error('配置或说明已改变，请重新核对。'));return}
    const max=Number($('reviewLimit').value);rememberWait(max);
    const token=++seq,ctrl=busy=new AbortController(),start=Date.now();
    modal(title,'<div class="aiPanel"><b id="myWait" role="status"></b><div class="gPulse"></div><p>可关闭窗口停止等待。服务商可能已接收请求并计费，网络错误不自动重试。</p>'+btn('close','停止等待','','small')+'</div>');
    const status=stopwatch($('myWait'),start,max,ctrl);
    try{
     const plan=await checked(c,text,mode,ctrl,max,status.stage,()=>{if($('myWait')){$('myWait').insertAdjacentHTML('beforebegin','<p>首次返回未通过检查，正在补写控制逻辑（第 2 次调用）。</p>')}});
     if(seq!==token||!$('myWait')||!$('modal').open)return;
     if(mode==='pump'){
      const q=buildAIProject(plan,text,p.title);
      if(c.apiKey&&JSON.stringify(q).includes(c.apiKey))throw Error('已丢弃包含密钥的结果。');
      generate(q);
     }else Studio.receive(plan,text,mode,sec(start));
    }catch(e){
     if(seq===token&&$('modal').open&&$('myWait'))modal(title+'未完成','<div class="aiPanel"><p class="apiFail">'+esc(e.message)+'</p><p>本次用时 '+sec(start)+' 秒，设定 '+max+' 秒。原说明和工程已保留，未自动重试。</p>'+btn('apiConfig','API 设置','gear','small')+' '+btn('retryAI:'+mode,'重新核对并发送','','small')+'</div>');
    }finally{status.stop()}
   },'发送并解析');
 }
 async function start(mode='pump'){
   if(!Object.hasOwn(modeTitle,mode))return;
   if(!inputFor(mode))return error(Error('请先填写工程要求。'));
   if(active)return reviewSend(mode);
   if(allowed()&&vault.has())return unlock(mode);
   const idx=++seq;
   modal('AI 解析','<div id="checkAdmin">正在检查模型配置…</div>');
   let info;
   if(onWeb)try{
    const r=await fetch('/api/info',{cache:'no-store',signal:AbortSignal.timeout(5500)});if(r.ok)info=await r.json()
   }catch{}
   if(idx!==seq||!$('checkAdmin')||!$('modal').open)return;
   if(info?.enabled)return reviewSend(mode,{admin:true,route:'admin',host:info.host,model:info.model});
   modal(modeTitle[mode],'<div class="aiPanel"><p>在“API 设置”里连接你的对话模型。工作台不会将模拟示例作为 AI 的回答。</p>'+btn('apiConfig','API 设置','gear','teal')+(info?.reason==='signin'?'<p><a href="/signin-with-chatgpt?return_to=%2F" target="_top">登录使用管理员模型</a></p>':'')+'<p>也可以离线查看示例或导入已有方案。</p>'+(mode==='pump'?planPasteBtn():btn('g:paste','导入方案','list','small'))+'</div>');
 }
 function action(k){
   if(k==='apiConfig')settings();
   else if(k==='swapYlai'){$('myVendor').value='ylai';$('myVendor').onchange();$('myKey').focus()}
   else if(k==='getModels')discover();
   else if(k==='checkLine')discover(true);
   else if(k==='apiTest')testAsk();
   else if(k==='runTest')testNow();
   else if(k==='apiClear')clearAsk();
   else if(k==='apiLock'){stop();done('配置已锁定，下次使用需解锁')}
 }
 refresh();
 if(requested)document.addEventListener('DOMContentLoaded',()=>{if(!$('modal').open)settings()},{once:true});
 function sema(){
 const c=active,wait=limit
 if(!c)return null
 return {name:destination(c)+' · '+serviceName(c),model:c.model,wait,async ask(mode,text,signal){
  if(!['semareq','semacode'].includes(mode)||c!==active||signal.aborted)throw Error('已停止或接口配置已更改。')
  const ctrl=new AbortController(),stop=()=>ctrl.abort()
  signal.addEventListener('abort',stop,{once:true})
  try{
   const reply=await invoke(c,text,mode,ctrl,wait,()=>{})
   if(typeof reply.content!=='string')throw Error('模型响应缺少正文。')
   return reply.content
  }finally{signal.removeEventListener('abort',stop)}
 }}
}
return {client,sameClient,background,cancelBackground,hasModel:()=>!!active||vault.has(),sema,start,action,refresh,limit:()=>limit,containsKey:s=>!!active&&s.includes(active.apiKey)};
})();
