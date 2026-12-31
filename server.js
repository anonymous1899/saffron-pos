import {createServer} from 'node:http'
import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {store,seed,text,check} from './store.js'

const real=store(process.env.DB_PATH||'saffron.sqlite')
const token=()=>randomBytes(32).toString('hex')
const sessions=new Map()
const assets={'/menu.png':'menu.png','/core.js':'core.js','/':'index.html','/app.js':'app.js','/style.css':'style.css','/icons.js':'node_modules/lucide/dist/umd/lucide.min.js','/font.woff2':'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'}
const types={png:'image/png',html:'text/html',css:'text/css',js:'text/javascript',woff2:'font/woff2'}
const drop=k=>{const s=sessions.get(k);if(s?.demo)s.store.db.close();sessions.delete(k)}
setInterval(()=>{for(const [k,s] of sessions)if(s.expires<Date.now())drop(k)},60000).unref()
function hash(v,salt=token()){
 check(typeof v==='string'&&v.length>=12&&v.length<=128,'Use 12–128 characters.')
 return salt+':'+scryptSync(v,salt,64).toString('hex')
}
let attempts=[]
const server=createServer(async(req,res)=>{
 res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'")
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Cache-Control','no-store')
 const send=(d,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(d))}
 try{
  const path=req.url,host='127.0.0.1:'+server.address().port
  check(req.headers.host===host,'Use the local address.',403)
  if(req.method==='GET'&&Object.hasOwn(assets,path)){
   const f=assets[path];res.writeHead(200,{'Content-Type':types[f.split('.').pop()]});return res.end(readFileSync(f))
  }
  check(req.method==='POST'&&req.headers.origin==='http://'+host&&req.headers['content-type']==='application/json','Forbidden',403)
  let raw='',d
  req.setEncoding('utf8')
  for await(const part of req){raw+=part;check(raw.length<24000,'Request too large.',413)}
  try{d=JSON.parse(raw)}catch{check(false)}
  check(d&&typeof d==='object')
  const key=req.headers.cookie?.match(/(?:^|; )saffron=([a-f0-9]{64})/)?.[1]
  if(sessions.get(key)?.expires<Date.now())drop(key)
  const session=sessions.get(key)
  const creds=real.get('SELECT hash,cashier,kitchen FROM settings');const stored=creds.hash
  if(path==='/logout'){drop(key);return send({ok:true})}
  if(['/demo','/setup','/login'].includes(path)){
   check(sessions.size<100,'Too many sessions.')
   const demo=path==='/demo',role=path==='/login'?d.role:'manager';check(['manager','cashier','kitchen'].includes(role))
   if(path==='/setup'){
    check(!stored,'Already set up.')
    const initial=real.state();initial.config.name=text(d.name,60);real.run('UPDATE settings SET data=?, hash=?',JSON.stringify(initial),hash(d.password))
   }
   if(path==='/login'){
    attempts=attempts.filter(t=>Date.now()-t<60000)
    check(attempts.length<8,'Wait a minute before retrying.',429);attempts.push(Date.now())
    const secret=role==='manager'?stored:creds[role];check(secret&&timingSafeEqual(Buffer.from(secret),Buffer.from(hash(d.password,secret.split(':')[0]))),'Incorrect password.',401)
    attempts.pop()
   }
   const workspace=demo?store(':memory:'):real
   if(demo)seed(workspace)
   drop(key)
   const k=token()
   sessions.set(k,{role,store:workspace,demo,expires:Date.now()+28800000,nonce:token()})
   res.setHeader('Set-Cookie','saffron='+k+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800')
   return send({ok:true})
  }
  if(!session&&path==='/state')return send({setup:!stored})
  check(session,'Sign in again.',401)

  const {store:s,demo,nonce,role}=session
  if(path==='/state'){
   const data=s.state()
   const common={demo,nonce,role}
   if(role==='kitchen')return send({...common,rev:data.rev,config:{name:data.config.name},orders:data.orders.filter(o=>!o.void).map(o=>({id:o.id,table:o.table,type:o.type,lines:o.lines.filter(x=>x.sent&&x.status!=='Served').map(({id,name,qty,extras,note,status,sent})=>({id,name,qty,extras:extras.map(x=>({name:x.name})),note,status,sent}))})).filter(o=>o.lines.length)})
   if(role==='cashier'){data.audit=[];data.shifts=data.shifts.slice(0,1).map(({id,end})=>({id,end}))}
   return send({...data,...common,staff:{cashier:!!creds.cashier,kitchen:!!creds.kitchen}})
  }
  check(d.nonce===nonce,'Session changed. Reload to continue.',409)
  if(path==='/staff'){
   check(!demo&&role==='manager'&&['cashier','kitchen'].includes(d.role),'Private manager access required.',403)
   s.run('UPDATE settings SET '+d.role+'=?',d.disable?null:hash(d.password))
   for(const [k,u] of sessions)if(!u.demo&&u.role===d.role)drop(k)
   return send({ok:true})
  }
  if(path==='/change')return send(s.change(d,role))
  check(false,'Not found.',404)
 }catch(e){if(!e.status)console.error(e.message);send({error:e.status?e.message:'Unable to complete request.'},e.status||500)}
})
server.listen(Number(process.env.PORT??3280),'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port))
