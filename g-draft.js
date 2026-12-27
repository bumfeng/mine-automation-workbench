/* Short, unambiguous starts can be previewed without network access.
   Everything outside this grammar stays with the general model. */
(function(root){
'use strict'
const number=s=>{
 if(/^\d+(?:\.\d+)?$/.test(s))return Number(s)
 const num='零一二三四五六七八九',x=s.replace(/两/g,'二')
 if(x==='半')return .5
 if(!/^([一二三四五六七八九]?十[一二三四五六七八九]?|[一二三四五六七八九])$/.test(x))return NaN
 if(!x.includes('十'))return num.indexOf(x)
 const [a,b]=x.split('十');return (a?num.indexOf(a):1)*10+(b?num.indexOf(b):0)
}
function parse(text){
 if(typeof text!=='string'||text.length>250)return null
 let s=text.normalize('NFKC').replace(/[\s，。、:：,;；!！]+/g,'').replace(/啟動|起动/g,'启动')
 if(!/(顺序|依次|逐台|先后|按序|分时|顺次|顺控|逐个|顺着|一个接一个|间隔|每隔)/.test(s)||!/(启动|开启|开机|顺控|起机)/.test(s))return null
 if(/禁止|不得|不允许|不能|不要|同时|轮换|倒序|反序|逆序|故障|急停|停机|停止|联锁|跳过|备用|循环|超时|切换|复位|报警|自动重启|[<>!=]|[1-9]号/.test(s))return null
 const parts=s.match(/(\d+|[一二两三四五六七八九十]+)(台|套|部|条|个|组)([\u4e00-\u9fa5a-zA-Z]{1,50})/)
 if(!parts)return null
 const count=number(parts[1]);if(!Number.isInteger(count)||count<2||count>32)return null
 const unit=parts[2],idx=s.indexOf(parts[0]),tail=s.slice(idx+parts[1].length+1)
 const type=tail.split(/按|顺序|进行|自动|依次|逐台|先后|逐个|顺次|顺控|分时|启动|每隔|每台|依照|间隔|开机|开启|一个接一个|顺着|确认|收到|在|上一台|前一台|全部|起机|第|先|\d/)[0]
 if(!type||type.length>12||/和|及|分别|不|再|后|同时|先|由|需要|每|前|延时|连锁|并|若|应|要求|如果|当|到|待|且/.test(type))return null
 const prefix=s.slice(0,idx),rest=tail.slice(type.length)
 const norm=(prefix+rest).replace(/(?:改为|改成|调整到|设成|生成|写一?个|写出|请|给我|我想|我需要|现在有|需要|帮我|编写|做一?个|实现|有|共|设计|的|程序|控制|编程|要求|让|设置|为|进行|依次|按序|按顺序|顺序|逐台|分时|逐个|先后|顺次|自动|依照顺序|顺控|起机|开启|开机|顺着|一个接一个|启动)/g,'')
 const feedback=/(反馈|运行正常|确认运行|运行后)/.test(rest+prefix)
 const times=[...(rest+prefix).matchAll(/(\d+(?:\.\d+)?|[一二两三四五六七八九十半]+)(毫秒|分钟|分|秒钟|秒|ms|min|s)/ig)]
 if(times.length>1||times.length&&feedback)return null
 let gap=5
 if(times.length){
  const a=times[0];gap=number(a[1])*(/^(分|分钟|min)$/i.test(a[2])?60:/^(ms|毫秒)$/i.test(a[2])?.001:1)
  if(!Number.isFinite(gap)||gap<.1||gap>86400||Math.abs(gap*1000-Math.round(gap*1000))>1e-7)return null
  gap=Math.round(gap*1000)/1000
 }
 const left=norm.replace(times[0]?.[0]||'','').replace(/(?:每隔|相隔|时间|间隔|延时|每台|每次|相邻|之间|两台|隔|一台|一部|一条|每|再|等|下一台|上一台|后|前一台|前台|下台|运行反馈|运行正常|正常运行|反馈|收到|确认|到位|有|后才|才|运行|先|等待|反馈信号|方可|信号|并|是|以|后面|从小到大|按编号|按)/g,'')
 if(left||(!times.length&&/间隔|延时|每隔/.test(norm)&&/\d/.test(norm)))return null
 return {count,type,unit,gap,mode:feedback?'feedback':'delay',specified:!!times.length||feedback}
}
function make(text,options={}){
 const p=parse(text);if(!p)return null
 const {count,type,unit}=p
 const mode=options.mode??p.mode,feedback=mode==='feedback',gap=Number(options.gap??p.gap)
 if(!['delay','feedback'].includes(mode)||!feedback&&(!Number.isFinite(gap)||gap<.1||gap>86400||Math.abs(gap*1000-Math.round(gap*1000))>1e-7))throw Error('间隔请填 0.1 至 86400 秒，最多三位小数。')
 const order=options.order||Array.from({length:count},(_,i)=>i+1)
 if(!Array.isArray(order)||order.length!==count||new Set(order).size!==count||order.some(n=>!Number.isInteger(n)||n<1||n>count))throw Error('请让每台设备在启动顺序里只出现一次。')
 const letter=/风机|风扇/.test(type)?'F':/泵/.test(type)?'P':/皮带|输送/.test(type)?'B':'U'
 const name=n=>n+'号'+type,id=n=>letter+n,cmd=n=>id(n)+'.StartRequest',run=n=>id(n)+'.Run'
 const station='PLC1',point=(id,name,io)=>({id,name,io,unit:''})
 const devices=[{id:'G',name:'模拟控制组',type:'仿真控制',station,points:[
  point('Start','启动顺控','DI'),point('Stop','停止顺控','DI'),point('Fault','模拟总故障','DI'),point('Done','全组已发令脉冲','M'),point('Trip','故障闭锁','M')]}]
 for(let n=1;n<=count;n++){
  const points=[point('StartRequest',name(n)+'启动请求','DO')]
  if(feedback&&n!==order.at(-1))points.push(point('Run',name(n)+'运行反馈','DI'))
  devices.push({id:id(n),name:name(n),type,station,points})
 }
 const req=root.OpenLogic.split(text).map((_,i)=>i+1)
 const steps=order.map((n,i)=>({name:'启动'+name(n),outputs:order.slice(0,i+1).map(cmd),advance:feedback&&i<count-1?run(n):'',holdMs:i<count-1&&!feedback?Math.round(gap*1000):0,timeoutMs:0}))
 const seq={kind:'sequence',name:type+'顺序启动',req,start:'G.Start',stop:'G.Stop',fault:'G.Fault',done:'G.Done',trip:'G.Trip',steps,holdLast:true,timedFromEntry:true}
 const how=feedback?'上一台运行反馈有效后启动下一台':'相邻启动请求间隔 '+gap+' 秒'
 const process='收到启动信号，按 '+order.join('、')+' 号依次发出启动请求。'+how+'，前面的请求保持，全部发出后保持到停止。'
 const assumption='离线试算假设：'+(!p.specified&&!options.mode?'间隔暂取 '+gap+' 秒。':'')+'使用一组模拟启停和总故障信号。停止即撤销全部请求，故障闭锁，复位并重新启动后才可运行。未设置超时。'
 const questions=[assumption,'请核对实际启停、反馈、超时和联锁条件。启动请求不代表设备已经运行。']
 const requirements=req.map(index=>({index,refs:['G.Start','G.Stop','G.Fault',...order.map(cmd)],detail:process+' '+assumption}))
 const test=(name,...steps)=>({name,station,req,steps}),step=(inputs,expect,ticks=1)=>({ticks,inputs,expect})
 const at=k=>Object.fromEntries(order.map((n,i)=>[cmd(n),i<k]))
 const start=()=>step({'G.Start':true},at(1))
 const tests=[test('启动与停止',start(),step({'G.Stop':true},at(0)),step({'G.Stop':false},at(0))),
  test('故障解除后保持闭锁',start(),step({'G.Fault':true},{...at(0),'G.Trip':true}),step({'G.Fault':false,'G.Start':false},at(0)),step({'G.Start':true},{...at(0),'G.Trip':true}))]
 const inc=Math.ceil(Math.round(gap*1000)/100),path=[start()]
 let ticks=1,n=1
 while(n<count&&path.length<=9&&ticks+(feedback?2:inc)<599){
   if(feedback||inc>1)path.push(step({'G.Start':false},at(n),feedback?1:inc-1))
   path.push(step(feedback?{[run(order[n-1])]:true}:{},at(n+1)))
   ticks+=feedback?2:inc;n++
 }
 if(n===count)path.push(step({},at(n),2))
 if(n>1)tests.unshift(test(n===count?'顺序启动并保持':'前 '+n+' 台启动顺序',...path))
 const plan={title:count+unit+type+'顺序启动',process,devices,rules:[],automation:[seq],requirements,questions,tests}
 return {plan,settings:{count,type,unit,order,mode,gap},assumption,how}
}
function assess(value,text){
 try{
  if(!value||value.unstructured)return '未得到结构化的控制定义。'
  const x=root.OpenLogic.normalize(value,text)
  const layout=root.MinePLC.prepare(x)
  if(!layout.jobs.length)return '只有设备或点位，缺少可以执行的启动、停止或判断逻辑。'
  if((/顺序启|顺控|依次启|逐台启|顺次启|先后启/.test(text)||parse(text))&&!x.automation?.some(m=>m.kind==='sequence'))return '需用 sequence 表示顺序，不能仅列出设备或同时驱动输出。'
  const brief=parse(text)
  if(brief){
   const m=x.automation?.find(v=>v.kind==='sequence')
   if(!m||m.steps.length!==brief.count||!m.holdLast||!m.steps.every((s,i)=>s.outputs.length>=i+1))return '启动步骤数量、累计保持或末步保持不完整。'
   if(brief.mode==='delay'&&(!m.timedFromEntry||m.steps.slice(0,-1).some(s=>s.advance||s.holdMs!==Math.round(brief.gap*1000))))return '试算间隔不符合要求。'
   if(brief.mode==='feedback'&&m.steps.slice(0,-1).some(s=>!s.advance))return '缺少上一台设备的运行反馈。'
  }
  if(x.rules.length<(value.rules||[]).length)return '部分逻辑未通过点位或依赖校验。请检查未声明的信号、类型、重复输出和循环依赖。'
  for(const st of layout.stations)root.MinePLC.compile(x,st)
  return ''
 }catch(e){return e.message.slice(0,420)}
}
root.MineDraft={make,parse,assess}
})(window)
