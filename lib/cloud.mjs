import {runQuery} from './personal.mjs'
export const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
function endpoint(config){
 const v=new URL(config.MINE_AI_URL)
 if(v.protocol!=='https:'||v.username||v.password||v.hash||v.search)throw Error()
 v.pathname=v.pathname.replace(/\/+$/,'')||'/v1'
 if(!v.pathname.endsWith('/chat/completions'))v.pathname=v.pathname.replace(/\/$/,'')+'/chat/completions'
 return v
}
export function availability(config,user){
 if(!['MINE_AI_KEY','MINE_AI_MODEL','MINE_AI_URL','MINE_AI_USERS'].every(k=>config[k]?.trim()))return {enabled:false,reason:'unset'}
 if(!user)return {enabled:false,reason:'signin'}
 if(!config.MINE_AI_USERS.split(',').map(t=>t.trim().toLowerCase()).includes(user.email.toLowerCase()))return {enabled:false,reason:'denied'}
 try{return {enabled:true,provider:'compatible',host:endpoint(config).host,model:config.MINE_AI_MODEL}}catch{return {enabled:false,reason:'unset'}}
}
const bad=(error,status=400)=>reply({error},status)
export async function processRequest(req,config,user,call=fetch){
 const auth=availability(config,user)
 if(!auth.enabled)return bad('该站点未配置模型或当前账号未获授权。',403)
 if(req.method!=='POST'||req.headers.get('Origin')!==new URL(req.url).origin||!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||''))return bad('请从工作台确认后发送。',403)
 if(Number(req.headers.get('Content-Length'))>64000)return bad('说明过长。',413)
 let body;
 try{body=await req.json()}catch{}
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['text','mode','pulse','wait'].includes(k)))return bad('请求字段有误。')
 return runQuery(req,{...body,apiKey:config.MINE_AI_KEY,model:auth.model},endpoint(config).href,call)
}
