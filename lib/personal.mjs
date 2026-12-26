import {apiProtocol as api} from './protocol.mjs';
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
export async function relay(request,call=fetch){
 const reject=(error,status=400)=>reply({error},status);
 if(request.method!=='POST'||request.headers.get('Origin')!==new URL(request.url).origin||!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))return reject('请通过工作台页面发起请求。',403);
 if(Number(request.headers.get('Content-Length'))>64000)return reject('内容过长。',413);
 let body;
 try{const raw=await request.text();if(raw.length>64000)return reject('内容过长。',413);body=JSON.parse(raw)}catch{return reject('请求格式有误。')}
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['provider','model','apiKey','text','test','action','mode','wait','pulse'].includes(k)))return reject('请求字段有误。');
 const {provider,model,apiKey,test}=body;
 if(typeof provider!=='string'||!Object.hasOwn(api.presets,provider))return reject('自定义地址仅支持浏览器直连。');
 if(body.action==='check'){
   if(Object.keys(body).some(k=>!['provider','action'].includes(k))||provider!=='ylai')return reject('检查线路不使用密钥。');
   try{
     const res=await call(api.listURL(api.presets[provider][1]),{method:'GET',headers:{Accept:'application/json'},redirect:'manual',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(11000)});
     const status=res.status;
     if(status===200){
       let data=null;try{data=await res.json()}catch{}
       return reply({status,format:Array.isArray(data?.data)||Array.isArray(data)});
     }
     return reply({status});
   }catch{return reject('本站未能访问服务商模型列表，请核对域名或稍后重试。',502)}
 }
 if(body.action==='models'){
   if(Object.keys(body).some(k=>!['provider','apiKey','action'].includes(k))||typeof apiKey!=='string'||apiKey.length<7)return reject('请先填写服务商密钥。');
   try{
    const models=await api.listModels(api.presets[provider][1],apiKey,AbortSignal.timeout(22000),call,true);
    return reply({models});
   }catch(e){return reject(e.message||'读取模型失败。',502)}
 }
 if(body.action!==undefined)return reject('未知的请求类型。');
 return runQuery(request,body,api.presets[provider][1],call);
}
// Wait limits are enforced independently of the model output validator.
export async function runQuery(request,body,endpoint,call=fetch){
 const reject=(error,status=400)=>reply({error},status);
 const {apiKey,model,test,wait=300,pulse=false}=body;
 const mode=test===true?(body.mode==='ping'?'ping':'pump'):(body.mode??'pump');
 if(!['open','advice','pump','ping'].includes(mode)||!api.canWait.includes(wait)||typeof pulse!=='boolean'||(test!==undefined&&typeof test!=='boolean'))return reject('任务或等待时间无效。');
 const text=mode==='ping'?api.ping:test===true?api.testText:body.text;
 const max=mode==='pump'?4000:12000;
 if(typeof text!=='string'||!text.trim()||text.length>max)return reject('请填写 1 至 '+max+' 字控制说明。');
 try{api.validate(model,apiKey)}catch(e){return reject(e.message)}
 if(apiKey.length<7||text.includes(apiKey)||/\bsk-[a-zA-Z0-9._-]{14,}/.test(text))return reject('请检查密钥长度，且勿在控制说明中放入密钥。');
 const controller=new AbortController();
 const cancel=()=>controller.abort();
 const timeout=setTimeout(cancel,wait*1000);
 request.signal?.addEventListener('abort',cancel,{once:true});
 if(request.signal?.aborted)cancel();
 const execute=async stage=>{
  try{
   const plan=await api.ask(endpoint,model,apiKey,text,controller.signal,call,mode,stage);
   if(controller.signal.aborted)throw Error('超时');
   if(mode==='pump'&&(!Number.isInteger(plan.count)||!Number.isInteger(plan.stations)||!Array.isArray(plan.signals)||!Array.isArray(plan.notes)||Object.keys(plan).some(k=>!['count','stations','mode','signals','notes','units'].includes(k))))return {error:'结果不符合排水专用模板。请改用通用工程。',status:422};
   return {plan};
  }catch(e){
   const msg=controller.signal.aborted?'本站中转等待已达 '+wait+' 秒，未收到完整结果。可调整等待时间或拆分任务。':e.message;
   return {error:!msg||msg.includes(apiKey)?'模型请求未完成。':msg,status:controller.signal.aborted?504:502};
  }finally{clearTimeout(timeout);request.signal?.removeEventListener('abort',cancel)}
 };
 if(!pulse){const result=await execute(()=>{});return reply(result,result.status||200)}
 // Send only fixed progress signals, then one complete result. Never log payloads.
 const encoder=new TextEncoder();let timer,closed=false;
 const stream=new ReadableStream({
  async start(out){
   function send(v){if(!closed)out.enqueue(encoder.encode(JSON.stringify(v)+'\n'))}
   let phase='waiting';send({phase});
   timer=setInterval(()=>send({phase}),12000);
   try{
    const res=await execute(v=>{phase=v;send({phase})});
    if(!closed)send(res);
   }finally{clearInterval(timer);if(!closed)out.close()}
  },
  cancel(){closed=true;clearInterval(timer);cancel()}
 });
 return new Response(stream,{headers:{'Cache-Control':'private, no-store, no-transform','Content-Type':'application/x-ndjson; charset=utf-8','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
}
