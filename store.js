import {DatabaseSync} from 'node:sqlite'
import {products,stages,types,categories,active,ledger,totals,sum} from './core.js'
export function check(ok,message='Check your input.',status=400){
 if(!ok)throw Object.assign(Error(message),{status})
}
export function text(v,max=120,optional=false){
 check(typeof v==='string'&&(optional||v.trim())&&v.trim().length<=max,'Enter valid text up to '+max+' characters.')
 return v.trim()
}
function amount(v){
 check(typeof v==='string'&&/^\d{1,7}(\.\d{1,3})?$/.test(v),'Enter a nonnegative amount with up to three decimals.')
 return Math.round(Number(v)*1000)
}
function rate(v){
 check(typeof v==='string'&&/^\d{1,3}(\.\d{1,2})?$/.test(v)&&+v<=100,'Use a percentage between 0 and 100.')
 return Math.round(Number(v)*100)
}
function integer(v,min,max){
 check(Number.isSafeInteger(v)&&v>=min&&v<=max,'Expected a whole number between '+min+' and '+max+'.')
 return v
}
function choose(v,list){check(list.includes(v));return v}
function find(rows,id){
 const r=rows.find(x=>x.id===id)
 check(r,'Record unavailable. Refresh and try again.',404);return r
}
function fresh(){
 return {rev:0,config:{name:'Saffron',address:'',tax:0,service:0,tables:12,footer:'Thank you for dining with us.'},menu:[],orders:[],shifts:[],audit:[]}
}
export function store(path){
 const db=new DatabaseSync(path)
 db.exec('CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, hash TEXT,cashier TEXT,kitchen TEXT,data TEXT)')
 const run=(q,...args)=>db.prepare(q).run(...args)
 const get=(q,...args)=>db.prepare(q).get(...args)
 run('INSERT OR IGNORE INTO settings(id,data) VALUES(1,?)',JSON.stringify(fresh()))
 const state=()=>JSON.parse(get('SELECT data FROM settings').data)
 const write=s=>run('UPDATE settings SET data=?',JSON.stringify(s))
 function change(d,role='manager'){
  db.exec('BEGIN IMMEDIATE')
  try{
   const s=state()
   check(d.rev===s.rev,'The register changed. Refresh and try again.',409)
   check(role==='manager'||(role==='kitchen'?d.action==='progress':['new','edit','add','line','send','pay','progress'].includes(d.action)),'Manager access required.',403)
   const detail=apply(s,d,role)
   s.rev++;s.audit.unshift({at:Date.now(),role,action:d.action,detail})
   write(s);db.exec('COMMIT')
   return {id:d.action==='new'?s.orders[0].id:d.id}
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 return {db,run,get,state,write,change}
}
function apply(s,d,role){
 const now=Date.now(),cfg=s.config,shift=s.shifts[0]
 if(d.action==='config'){
  const tables=integer(d.tables,1,80)
  check(!s.orders.some(o=>active(o)&&o.table>tables),'A removed table is still occupied.')
  s.config={name:text(d.name,70),address:text(d.address,150,true),tax:rate(d.tax),service:rate(d.service),tables,footer:text(d.footer,140,true)}
  return cfg.name+' → '+s.config.name
 }
 if(d.action==='menu'){
  const p={id:d.id||s.menu.length+1,name:text(d.name,60),category:text(d.category,32),price:amount(d.price),photo:integer(d.photo,-1,11),stock:integer(d.stock,0,999999),available:!!d.available,extras:[]}
  check(p.price>0&&p.price<=1000000,'Item price must be between 0.001 and 1000 BHD.')
  for(const row of text(d.extras,500,true).split('\n').filter(x=>x.trim())){
   const [name,price,...rest]=row.split('=')
   check(!rest.length&&price,'Use Add-on=0.500 on each line.')
   const cost=amount(price.trim());check(cost<=1000000&&p.extras.length<10)
   p.extras.push({name:text(name,40),price:cost})
  }
  if(d.id)Object.assign(find(s.menu,d.id),p);else s.menu.push(p)
  return p.name+' · '+p.stock+' available'
 }
 if(d.action==='open'){
  check(!shift||shift.end,'Shift already open.')
  s.shifts.unshift({id:s.shifts.length+1,start:now,float:amount(d.float),moves:[]})
  return 'Shift '+s.shifts[0].id
 }
 check(shift&&!shift.end,'Open a register shift first.')
 if(d.action==='cash'){
  const value=amount(d.amount)*(choose(d.direction,['In','Out'])==='Out'?-1:1)
  check(value&&ledger(s,shift).expected+value>=0,'Check the cash amount.')
  shift.moves.push({amount:value,reason:text(d.reason),at:now})
  return d.direction+' · '+d.reason
 }
 if(d.action==='close'){
  check(!s.orders.some(active),'Serve, settle or void all open tickets first.')
  shift.counted=amount(d.counted);shift.end=now
  shift.variance=shift.counted-ledger(s,shift).expected
  return 'Shift '+shift.id
 }
 if(d.action==='new'||d.action==='edit'){
  const o=d.action==='new'?{id:1001+s.orders.length,shift:shift.id,created:now,...cfg,discount:0,lines:[],payments:[],refunds:[],serial:0}:find(s.orders,d.id)
  check(!o.void&&!o.payments.length&&!o.paid,'Order is locked.')
  o.type=choose(d.type,types)
  o.table=o.type==='Dine-in'?integer(d.table,1,cfg.tables):0
  check(!o.table||!s.orders.some(x=>x.id!==o.id&&active(x)&&o.table===x.table),'Table already occupied.')
  o.guests=integer(d.guests,1,100)
  o.customer=text(d.customer,80,true);o.notes=text(d.notes,300,o.type!=='Delivery')
  if(d.action==='new')s.orders.unshift(o)
  return '#'+o.id+' · '+o.type+' '+(o.table||'')
 }
 const o=find(s.orders,d.id),label='#'+o.id
 check(!o.void,'Order voided.')
 if(d.action==='refund'){
  const method=choose(d.method,['Cash','Card']),value=amount(d.amount)
  const paid=rows=>sum(rows.filter(x=>x.method===method),x=>x.amount)
  check(o.paid&&value>0&&value<=paid(o.payments)-paid(o.refunds),'Refund exceeds the paid balance for this method.')
  if(method==='Cash')check(value<=ledger(s,shift).expected,'Insufficient drawer cash.')
  o.refunds.push({at:now,amount:value,method,reason:text(d.reason),shift:shift.id})
  return label+' · '+d.reason
 }
 if(d.action==='progress'){
  const line=find(o.lines,d.line)
  const index=stages.indexOf(line.status)
  check(index>0&&index<4,'This item cannot advance.')
  line.status=stages[index+1]
  return label+' · '+line.name+' · '+line.status
 }
 check(!o.paid,'Order already paid.')
 if(d.action==='pay'){
  check(o.lines.length&&!o.lines.some(l=>l.status==='Draft'),'Send all items to the kitchen first.')
  const method=choose(d.method,['Cash','Card']),value=amount(d.amount),due=totals(o).due
  check(value<=due&&(value>0||!due),'Payment exceeds the remaining balance or is zero.')
  const tender=method==='Cash'?amount(d.tender):value
  check(tender>=value,'Cash received is too low.')
  const ref=method==='Card'?text(d.ref,80):''
  check(!ref||!s.orders.some(x=>x.payments.some(p=>p.ref===ref)),'Terminal reference already recorded.')
  o.payments.push({at:now,method,amount:value,tender,change:tender-value,ref,shift:shift.id})
  if(value===due)o.paid=now
  return label+' · '+method+' · '+d.amount
 }
 check(!o.payments.length,'Order contents are locked after the first payment.')
 switch(d.action){
 case 'add':{
  const p=find(s.menu,d.item)
  check(p.available&&p.stock>0,'Item is sold out or unavailable.')
  check(Array.isArray(d.extras)&&new Set(d.extras).size===d.extras.length)
  const extras=d.extras.map(i=>p.extras[integer(i,0,p.extras.length-1)])
  const qty=integer(d.qty,1,99)
  check(qty<=p.stock&&o.lines.length<100,'Insufficient portions or line limit reached.')
  p.stock-=qty
  o.lines.push({id:++o.serial,item:p.id,name:p.name,price:p.price+sum(extras,x=>x.price),extras,note:text(d.note,180,true),qty,status:'Draft'})
  return label+' · '+qty+' × '+p.name
 }
 case 'line':{
  const l=find(o.lines,d.line),p=find(s.menu,l.item)
  check(l.status==='Draft','Sent items are locked.')
  const qty=integer(d.qty,0,99)
  check(qty<=l.qty||p.available&&qty-l.qty<=p.stock,'Insufficient stock.')
  p.stock+=l.qty-qty;l.qty=qty
  if(!qty)o.lines=o.lines.filter(x=>x!==l)
  return label+' · '+l.name+' × '+qty
 }
 case 'send':{
  const lines=o.lines.filter(x=>x.status==='Draft')
  check(lines.length,'No draft lines.')
  for(const l of lines){l.sent=now;l.status='Queued'}
  return label+' · '+lines.length+' lines'
 }
 case 'discount':o.discount=rate(d.discount);return label+' · '+d.discount+'%'
 case 'void':
  o.void=text(d.reason)
  for(const l of o.lines)if(['Draft','Queued'].includes(l.status))find(s.menu,l.item).stock+=l.qty
  return label+' · '+o.void
 default:check(false,'Unknown action.')
 }
}
export function seed(db){
 const s=fresh()
 s.config.tax=1000
 s.menu=products.map((name,i)=>({id:i+1,name,photo:i,price:[3900,4500,4200,3800,2600,1400,1900,2800,1800,1600,2400,2700][i],category:categories[[0,0,0,0,1,1,1,0,2,2,3,3][i]],stock:i===6?5:28,available:true,extras:i<8?[{name:'Extra sauce',price:250},{name:'Extra cheese',price:450}]:[{name:'Extra topping',price:300}]}))
 db.write(s)
 let rev=0
 const run=(action,data)=>db.change({action,rev:rev++,...data})
 run('open',{float:'100'})
 for(const [table,items] of [[2,[2,9]],[7,[8,6]],[4,[1,6,10]]]){
  const {id}=run('new',{type:'Dine-in',table,guests:2,customer:'',notes:''})
  for(const item of items)run('add',{id,item,qty:item===10?2:1,extras:[],note:item===1?'No onions':''})
  if(table!==4)run('send',{id})
  if(table===2)run('progress',{id,line:1})
 }
}
