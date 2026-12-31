import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {totals,ledger} from './core.js'
const dir=mkdtempSync(join(tmpdir(),'saffron-'))
let server,url,browser
async function start(){
 server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:0,DB_PATH:join(dir,'test.sqlite')}})
 server.stderr.pipe(process.stderr)
 url=(await once(server.stdout,'data'))[0].toString().trim()
}
async function stop(){const exit=once(server,'exit');server.kill();await exit}
function session(){
 let cookie=''
 return async(path,d={},status=200)=>{
  const r=await fetch(url+'/'+path,{method:'POST',headers:{Origin:url,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(d)})
  const data=await r.json()
  assert.equal(r.status,status,path+' '+d.action+' '+JSON.stringify(data).slice(0,150))
  cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie
  return data
 }
}
try{
 await start()
 const manager=session(),cashier=session(),cook=session(),password=randomUUID()
 await manager('setup',{name:'Kitchen',password})
 const state=()=>manager('state')
 const {nonce}=await state()
 for(const [role,fn] of [['cashier',cashier],['kitchen',cook]]){
  const pw=randomUUID()
  await manager('staff',{role,password:pw,nonce})
  await fn('login',{role,password:pw})
 }
 async function edit(action,d={},code=200,fn=manager){
  const {nonce,rev}=await fn('state')
  return fn('change',{nonce,rev,action,...d},code)
 }
 await edit('open',{float:'50'},403,cashier)
 await edit('open',{float:'50'})
 await edit('config',{name:'Cafe',tables:5,address:'Sample',footer:'Thanks',tax:'10',service:'5'})
 await edit('menu',{name:'Lunch',category:'Mains',photo:1,price:'5',available:true,stock:2,extras:'Sauce=0.250'})
 const order={type:'Dine-in',table:2,guests:2,customer:'',notes:''}
 const {id}=await edit('new',order,200,cashier)
 await edit('new',order,400)
 await edit('edit',{...order,id,table:3})
 assert.equal((await state()).orders[0].table,3)
 const line={id,item:1,qty:2,note:'Hot',extras:[0]}
 const stale={nonce,rev:(await state()).rev,action:'add',...line}
 await Promise.all([manager('change',stale),manager('change',stale,409)])
 await edit('add',line,400)
 await edit('void',{id,reason:'Cancelled'})
 assert.equal((await state()).menu[0].stock,2)
 const sale=(await edit('new',order)).id
 await edit('add',{...line,id:sale})
 await edit('discount',{id:sale,discount:'10'})
 await edit('send',{id:sale},200,cashier)
 const kitchen=await cook('state')
 assert.equal(kitchen.orders[0].lines[0].price,undefined)
 assert.equal(kitchen.audit,undefined)
 await edit('pay',{id:sale},403,cook)
 await edit('close',{counted:'50'},400)
 assert.equal(totals((await state()).orders[0]).total,10915)
 const pay={id:sale,method:'Cash',amount:'6',tender:'10'}
 await edit('pay',{...pay,tender:'2'},400)
 await edit('pay',pay)
 await edit('discount',{id:sale,discount:'20'},400)
 await edit('pay',{id:sale,method:'Card',amount:'4.915',ref:'Terminal-01'},200,cashier)
 await edit('pay',pay,400)
 await edit('close',{counted:'56'},400)
 for(let i=0;i<3;i++)await edit('progress',{id:sale,line:1},200,cook)
 await edit('refund',{id:sale,method:'Cash',amount:'6.001',reason:'Over'},400)
 await edit('refund',{id:sale,method:'Cash',amount:'1',reason:'Partial'})
 await edit('cash',{amount:'2',direction:'Out',reason:'Supplies'})
 await edit('close',{counted:'53'})
 await edit('open',{float:'10'})
 await edit('menu',{name:'Tea',category:'Drinks',photo:-1,price:'1',available:true,stock:5,extras:''})
 const delivery={...order,type:'Delivery'}
 await edit('new',delivery,400)
 const another=(await edit('new',{...delivery,notes:'Delivery address'})).id
 await edit('add',{id:another,item:2,qty:1,note:'',extras:[]})
 await edit('send',{id:another})
 await edit('pay',{id:another,method:'Card',amount:'1',ref:'Terminal-01'},400)
 await edit('void',{id:another,reason:'Cancelled'})
 await edit('refund',{id:sale,method:'Card',amount:'1.500',reason:'Return'})
 await edit('staff',{},403,cook)
 await manager('staff',{nonce,role:'cashier',disable:true})
 assert.equal((await cashier('state')).nonce,undefined)
 await stop();await start()
 await manager('login',{role:'manager',password})
 const restored=await state()
 assert.equal(restored.shifts[1].variance,0)
 assert.equal(ledger(restored,restored.shifts[1]).expected,53000)
 assert.equal(ledger(restored,restored.shifts[0]).net,-1500)
 assert.equal(restored.orders.find(o=>o.id===sale).payments[0].change,4000)
 assert.equal(restored.menu[0].stock,0)
 console.log('PASS roles, double submit, table conflicts, stock, voids, tax rounding, cash change, split bill, kitchen, refunds, drawer, restart')
 browser=await chromium.launch({channel:'chrome'})
 const p=await browser.newPage({viewport:{width:1440,height:980}})
 p.setDefaultTimeout(6000)
 const errors=[]
 p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 const act=k=>p.click('[data-act="'+k+'"]')
 const submit=()=>p.click('dialog form button.primary')
 const wait=(q,opts)=>p.waitForSelector(q,opts)
 const nav=async k=>{await p.goto(url+'/#'+k);await wait('nav a.active[href="#'+k+'"]',{state:'attached'})}
 const shot=async name=>{
  await p.mouse.move(1,1);await p.evaluate(()=>document.fonts.ready)
  await p.screenshot({path:name+'.png'})
 }
 await p.goto(url);await act('demo')
 await wait('.product');await p.waitForLoadState('networkidle');await shot('register')
 await act('item/2');await p.check('[name=extras][value="0"]');await submit()
 await wait('.ticket .line:has-text("Extra sauce")')
 await act('send');await wait('.ticket button[data-act=pay]:enabled')
 await act('pay')
 await p.selectOption('select[name=split]','2')
 assert.equal(await p.inputValue('[name=amount]'),'7.288')
 await p.selectOption('select[name=split]','1')
 await p.fill('[name=tender]','20');await shot('payment');await submit()
 await wait('.paper');await shot('receipt')
 assert.match(await p.innerText('.paper'),/Change/)
 await p.emulateMedia({media:'print'})
 assert.ok(await p.isVisible('#print .paper'))
 assert.equal(await p.isVisible('#app'),false)
 assert.match(await p.innerText('#print'),/5.425/)
 await p.emulateMedia({media:'screen'})
 await act('closeDialog')
 await nav('kitchen');await shot('kitchen')
 await nav('tables');await shot('tables')
 await act('table/1');await submit()
 await wait('.ticket .empty');await act('item/10');await submit()
 await wait('.ticket .line');await act('void');await p.fill('[name=reason]','Duplicate');await submit()
 await nav('orders');await act('filter/Paid');await wait('button[data-act^="refund/"]')
 await nav('reports');await shot('reports')
 const [dl]=await Promise.all([p.waitForEvent('download'),act('export')])
 assert.match(readFileSync(await dl.path(),'utf8'),/Cash,14.575/)
 for(const width of [820,390]){
  await p.setViewportSize({width,height:844})
  for(const k of ['register','orders','tables','kitchen','reports','menu','shifts','settings']){
   await p.goto(url+'/#'+k)
   await p.waitForFunction(k=>document.querySelector('nav .active')?.hash==='#'+k,k)
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),k)
   if(k==='register'&&width===390){await shot('mobile');await act('jump');await wait('.ticket')}
  }
 }
 assert.deepEqual(errors,[])
 console.log('PASS Chrome demo register, menu modifiers, checkout, receipt, kitchen, tables, void, reports, export, mobile and tablet layouts')
}finally{
 if(browser)await browser.close()
 if(server&&!server.killed)await stop()
 rmSync(dir,{recursive:true,force:true})
}
