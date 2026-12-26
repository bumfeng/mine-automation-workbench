/** Mine Automation Workbench 5.0. Node.js 22+, loopback only. */
import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {Readable} from 'node:stream'
import {relay} from './lib/personal.mjs'
const root=fileURLToPath(new URL('./public/',import.meta.url))
const port=Number(process.env.PORT||5175)
const host='127.0.0.1:'+port,origin='http://'+host
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.pdf':'application/pdf','.zip':'application/zip'}
http.createServer(async(req,res)=>{
 const end=(status,text='')=>{res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8'});res.end(text)}
 try{
  if(req.headers.host!==host)return end(403)
  const name=decodeURIComponent(new URL(req.url,origin).pathname)
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Cache-Control','no-store')
  if(req.method==='POST'&&name==='/api/personal'){
   if(req.headers.origin!==origin)return end(403)
   const data=[];let n=0
   for await(const chunk of req){if((n+=chunk.length)>64000)return end(413);data.push(chunk)}
   const ctrl=new AbortController()
   res.on('close',()=>ctrl.abort())
   const result=await relay(new Request(origin+name,{method:'POST',headers:{'Content-Type':req.headers['content-type']||'',Origin:origin},signal:ctrl.signal,body:Buffer.concat(data)}))
   res.writeHead(result.status,Object.fromEntries(result.headers))
   return Readable.fromWeb(result.body).pipe(res)
  }
  if(req.method!=='GET')return end(405)
  if(name==='/api/info'){res.writeHead(200,{'Content-Type':'application/json'});return res.end('{"enabled":false}')}
  const file=resolve(root,'.'+(name==='/'?'/index.html':name))
  if(!file.startsWith(root)||!file.startsWith(resolve(root)+sep)||!mime[extname(file)])return end(404)
  const content=await readFile(file)
  res.writeHead(200,{'Content-Type':mime[extname(file)]});res.end(content)
 }catch{if(!res.headersSent)end(404);else res.end()}
}).listen(port,'127.0.0.1',()=>console.log('矿山自动化工作台 5.0　'+origin))
