import {bill,money,sum,active,totals,ledger,tableName,products,categories,types,stages} from './core.js'
const $=q=>document.querySelector(q),app=$('#app'),dialog=$('dialog')
let s,shift,manager,opened,page,selected,category='All',search='',filter='Open',timer,version=0,busy=false,range='All'
const e=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const ic=name=>`<i data-lucide="${name}" aria-hidden="true"></i>`
const icons=()=>lucide.createIcons()
const btn=(act,title,i='',cl='primary',off=false)=>`<button type="button" data-act="${e(act)}" class="${cl}" ${off?'disabled':''} aria-label="${e(title)}">${i?ic(i):''}${cl==='icon'?'':e(title)}</button>`
const actions=(...items)=>`<div class="actions">${items.join('')}</div>`
const bar=(a,b='')=>`<div class="bar">${a}${b}</div>`
const panel=(t,body,side='')=>`<section class="panel">${bar('<h2>'+e(t)+'</h2>',side)}${body}</section>`
const logo=`<div class="logo">${ic('flame')}Saffron</div>`
const badge=t=>`<span class="badge ${['Ready','Paid','Open','Shift open','Served'].includes(t)?'green':t==='Voided'?'red':''}">${e(t)}</span>`
const empty=t=>`<p class="empty">${e(t)}</p>`
const price=(n,label,v='')=>input(n,label,v,'number','min="0" step=".001" required')
const input=(n,label,v='',type='text',attrs='required')=>`<label>${label}<input type="${type}" name="${n}" value="${e(v)}" ${attrs}></label>`
const select=(n,title,list,v)=>`<label>${title}<select name="${n}">${list.map(x=>`<option value="${e(x.id??x)}" ${(x.id??x)===v?'selected':''}>${e(x.name??x)}</option>`).join('')}</select></label>`
const form=(action,body,title,id=0)=>`<form data-action="${action}" data-id="${id}">${body}<div role="alert"></div><button class="primary">${title}</button></form>`
const day=t=>new Date(t+10800000).toISOString().slice(0,10)
const time=t=>new Date(t).toLocaleTimeString('en-GB',{timeZone:'Asia/Bahrain',hour:'2-digit',minute:'2-digit'})
const stamp=t=>day(t)+' · '+time(t)
const number=id=>'#'+id
const order=id=>s.orders.find(o=>o.id===id)
const item=id=>s.menu.find(p=>p.id===id)
const pic=p=>p.photo<0?`<span class="photo plain">${ic('utensils')}</span>`:`<span class="photo"><img src="/menu.png" class="p${p.photo}" alt=""></span>`
const extras=l=>e([...l.extras.map(x=>x.name),l.note].filter(Boolean).join(' · '))
const notify=t=>{clearTimeout(timer);$('#toast').textContent=t;timer=setTimeout(()=>$('#toast').textContent='',2800)}
const popup=(title,body)=>{dialog.innerHTML=bar('<h2>'+e(title)+'</h2>',btn('closeDialog','Close','x','icon'))+body+'<div class="err" role="alert"></div>';icons();if(!dialog.open)dialog.showModal();dialog.scrollTop=0}
async function api(path,d={}){
 const r=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...d,nonce:s?.nonce})})
 const data=await r.json()
 if(!r.ok){if(r.status===401&&s?.nonce)location.reload();throw Error(data.error)}
 return data
}
const password=input('password','Password · 12–128 characters','','password','required minlength="12" maxlength="128"')
function login(){
 app.innerHTML=`<div class="login">${logo}${panel(s.setup?'Set up your restaurant':'Staff sign in',form(s.setup?'setup':'login',(s.setup?input('name','Restaurant name'):select('role','Role',['manager','cashier','kitchen']))+password,s.setup?'Create private register':'Sign in'))}${btn('demo','Explore sample restaurant','arrow-right','outline')}</div>`
}
const pages=[['register','Register','store'],['tables','Tables','grid-2x2'],['orders','Orders','receipt-text'],['kitchen','Kitchen','chef-hat'],['menu','Menu & stock','utensils'],['shifts','Shifts','wallet'],['reports','Reports','chart-no-axes-column'],['settings','Settings','settings']]
function shell(){
 const nav=s.role==='kitchen'?pages.slice(3,4):manager?pages:pages.slice(0,4)
 const current=nav.find(x=>'#'+x[0]===location.hash)||nav[0]
 page=current[0];document.title=current[1]+' · Saffron'
 const count=s.orders.filter(o=>!o.void&&o.lines.some(l=>l.sent&&l.status!=='Served')).length
 app.innerHTML=`<aside>${logo}<small>${e(s.config.name)}</small><nav>${nav.map(([key,title,i])=>`<a href="#${key}" class="${key===page?'active':''}">${ic(i)}${title}${key==='kitchen'&&count?'<em>'+count+'</em>':''}</a>`).join('')}</nav><div class="bottom"><strong>${s.demo?'Demo mode':'Private register'}</strong><small>${s.role} · BHD</small>${btn('logout',s.demo?'Exit demo':'Sign out','log-out','bare')}</div></aside>
 <main><header>${btn('nav','Menu','menu','icon')}<h1>${current[1]}</h1>${s.role!=='kitchen'?badge(opened?'Shift open':'Shift closed'):''}<div class="spacer"></div>${btn('refresh','Refresh','refresh-cw','icon')}${page==='register'?btn('new','New order','plus','outline'):''}</header><div id="body"></div></main>`
 const out=$('#body')
 if(page==='register')register(out)
 else out.innerHTML='<div class="content">'+({tables,orders,kitchen,menu,shifts,reports,settings})[page]()+'</div>'
 icons()
}
function register(out){
 if(!opened){out.innerHTML=panel('Register closed',manager?btn('open','Open shift'):empty('Ask a manager to open the shift.'));return}
 const list=s.orders.filter(active)
 const o=list.find(x=>x.id===selected)||list.find(x=>!x.paid)||list[0]
 selected=o?.id
 const cats=['All',...new Set(s.menu.map(p=>p.category))]
 if(!cats.includes(category))category='All'
 out.innerHTML=`<div class="register"><div class="catalog">${bar('<h2>Menu</h2>',`<label class="search">${ic('search')}<input type="search" placeholder="Search menu…" aria-label="Search menu" value="${e(search)}"></label>`)}
 <div class="chips">${cats.map((c,i)=>btn('category/'+i,c,({All:'layout-grid',Mains:'pizza',Sides:'salad',Drinks:'cup-soda',Desserts:'cake-slice'})[c],category===c?'selected':'chip')).join('')}</div><div id="products"></div></div>
 <section class="ticket">${bar('<h2>Current order</h2>',o?btn('edit/'+o.id,'Edit order','pencil','icon',!!o.payments.length):'')}
 ${o?select('switch','',list.map(x=>({id:x.id,name:tableName(x)+'  ·  '+number(x.id)+(x.paid?' · Paid':'')})),o.id)+ticket(o):empty('Start a new order or choose an item to begin.')+btn('new','New order','plus')}</section></div>`
 if(o)out.insertAdjacentHTML('beforeend',btn('jump',tableName(o)+' · '+bill(totals(o).due),'shopping-bag','jump dark'))
 productsView()
}
function productsView(){
 const data=s.menu.filter(x=>(category==='All'||x.category===category)&&x.name.toLowerCase().includes(search.trim().toLowerCase()))
 $('#products').innerHTML=data.map(p=>`<button class="product" data-act="item/${p.id}" ${!p.stock||!p.available?'disabled':''}>${pic(p)}<strong>${e(p.name)}</strong><span class="bar"><b>${!p.available||!p.stock?'Sold out':bill(p.price)}</b><span class="plus">${ic('plus')}</span></span></button>`).join('')||empty(s.menu.length?'No items match your search.':'Add items in Menu & stock.')
 icons()
}
const row=(label,value)=>`<div class="bar"><span>${e(label)}</span><b>${e(value)}</b></div>`
function summary(o){
 const t=totals(o)
 return `<div class="summary">${row('Subtotal',bill(t.sub))}${o.discount?row('Discount '+o.discount/100+'%', '− '+money(t.discount)):''}${o.service?row('Service '+o.service/100+'%',money(t.service)):''}${row('Tax '+o.tax/100+'%',money(t.tax))}<div class="total">${row('Total',bill(t.total))}</div>${t.received?row('Received',bill(t.received))+row('Balance',bill(t.due)):''}${t.refunded?row('Refunded',bill(t.refunded)):''}</div>`
}
function ticket(o){
 const lock=o.payments.length>0
 const drafts=o.lines.some(l=>l.status==='Draft')
 return `<small>${o.guests} guest(s) · ${time(o.created)} ${e(o.customer)}</small><p>${e(o.notes)}</p>
 <div class="lines">${o.lines.map(l=>`<div class="line">${pic(item(l.item))}<div class="grow">${bar('<strong>'+e(l.name)+'</strong>','<b>'+money(l.price*l.qty)+'</b>')}<small>${extras(l)}</small>${bar(l.status==='Draft'?actions(btn('qty/'+l.id+'/-1','Decrease','minus','icon'),'<b>'+l.qty+'</b>',btn('qty/'+l.id+'/1','Increase','plus','icon')):'× '+l.qty,badge(l.status))}</div></div>`).join('')||empty('Choose a menu item.')}</div>
 ${actions(manager&&!lock?btn('discount','Discount','percent','bare'):'',btn('receipt/'+o.id,'Bill','printer','bare'),manager&&!lock?btn('void','Void','trash-2','danger'):'')}
 ${summary(o)}
 ${drafts?btn('send','Send to kitchen','chef-hat','dark'):''}
 ${o.paid?btn('kitchen','View kitchen','chef-hat'):btn('pay','Pay · '+bill(totals(o).due),'credit-card','primary',!o.lines.length||drafts)}`
}
function tables(){
 return bar('<h2>Dining room</h2>',btn('new','New order','plus'))+'<div class="tiles">'+Array.from({length:s.config.tables},(_,i)=>{
 const o=s.orders.find(o=>o.table===i+1&&active(o))
 return `<button class="panel table ${o?'occupied':''}" data-act="${o?'resume/'+o.id:'table/'+(i+1)}">${bar(ic('utensils'),badge(o?'Occupied':'Open'))}<h2>Table ${String(i+1).padStart(2,'0')}</h2><small>${o?o.guests+' guests · '+time(o.created):'Available'}</small><strong>${o?o.paid?'Paid':bill(totals(o).due):'Start order'}</strong></button>`
 }).join('')+'</div>'
}
const status=o=>o.void?'Voided':totals(o).refunded?'Refunded':o.paid?'Paid':o.payments.length?'Partial':'Open'
function orders(){
 return bar(actions(...['Open','Paid','Voided','All'].map(x=>btn('filter/'+x,x,'',x===filter?'dark':'outline'))),btn('new','New order','plus'))+
 '<div class="stack">'+(s.orders.filter(o=>filter==='All'||(filter==='Open'?active(o):filter==='Paid'?o.paid:o.void)).map(o=>`<section class="panel">${bar('<strong>'+number(o.id)+' · '+tableName(o)+' '+e(o.customer)+'</strong>',badge(status(o)))}<p>${stamp(o.created)} · ${o.lines.length} lines · ${bill(totals(o).total)}</p>${actions(active(o)?btn('resume/'+o.id,'Open order','arrow-right','outline'):'',btn('receipt/'+o.id,'View bill','receipt','outline'),manager&&opened&&o.paid&&totals(o).refunded<totals(o).total?btn('refund/'+o.id,'Refund','undo-2','bare'):'')}</section>`).join('')||empty('No orders here.'))+'</div>'
}
function kitchen(){
 return bar('<h2>Kitchen queue</h2>','<small>Refreshes every 5 seconds</small>')+'<div class="tiles">'+(s.orders.slice().reverse().filter(o=>!o.void&&o.lines.some(l=>l.sent&&l.status!=='Served')).map(o=>panel(tableName(o)+' · '+number(o.id),o.lines.filter(l=>l.sent&&l.status!=='Served').map(l=>`<article>${bar('<strong>'+l.qty+' × '+e(l.name)+'</strong>',badge(l.status))}<p>${extras(l)}</p>${bar('<small>'+time(l.sent)+'</small>',btn('progress/'+o.id+'/'+l.id,({Queued:'Start cooking',Cooking:'Mark ready',Ready:'Serve'})[l.status],'','outline'))}</article>`).join(''),btn('kot/'+o.id,'Print ticket','printer','icon'))).join('')||empty('All caught up.'))+'</div>'
}
function menu(){
 return bar('<h2>Menu items · '+s.menu.length+'</h2>',btn('manage','Add item','plus'))+'<div class="stack">'+s.menu.map(p=>`<button class="panel line" data-act="manage/${p.id}">${pic(p)}<span class="grow"><strong>${e(p.name)}</strong><small>${e(p.category)} · ${bill(p.price)}</small></span>${badge(!p.available?'Hidden':p.stock+' left')}${ic('pencil')}</button>`).join('')+'</div>'
}

function shiftInfo(r){
 const t=ledger(s,r)
 return `<p>${stamp(r.start)} – ${r.end?stamp(r.end):'Now'}</p><div class="summary">${row('Starting float',bill(r.float))}${row('Cash sales after refunds',bill(t.cash))}${row('Card after refunds',bill(t.card))}${r.moves.map(x=>row(x.reason,bill(x.amount))).join('')}${row('Expected drawer',bill(t.expected))}${r.end?row('Counted',bill(r.counted))+row('Variance',bill(r.variance)):''}</div>`
}
function shifts(){
 return bar('<h2>Cash register</h2>',opened?actions(btn('cash','Cash in / out','wallet','outline'),btn('close','Close shift')):btn('open','Open shift','plus'))+'<div class="tiles">'+s.shifts.map(r=>panel('Shift #'+r.id,shiftInfo(r),btn('z/'+r.id,'Print shift','printer','icon'))).join('')+'</div>'
}
function reports(){
 const shifts=range==='All'?s.shifts:s.shifts.filter(r=>r.id===Number(range))
 const ledgers=shifts.map(r=>ledger(s,r))
 const list=s.orders.filter(o=>o.paid&&shifts.some(r=>r.id===o.shift))
 const volumes=new Map()
 for(const o of list)for(const l of o.lines)volumes.set(l.name,(volumes.get(l.name)||0)+l.qty)
 return bar(select('range','Period',['All',...s.shifts.map(x=>({id:String(x.id),name:'Shift '+x.id}))],range),btn('export','Export payments CSV','download'))+
 `<div class="tiles">${[['Sales received','sales'],['Refunds','refunds'],['Net receipts','net']].map(([t,k])=>panel(t,'<h1>'+bill(sum(ledgers,r=>r[k]))+'</h1>')).join('')}</div>
 <div class="tiles">${panel('Settled bills',row('Orders',list.length)+['sub','discount','tax','service'].map(k=>row(({sub:'Subtotal',discount:'Discounts',tax:'Tax',service:'Service'})[k],bill(sum(list,o=>totals(o)[k])))).join(''))}
 ${panel('Units sold before refunds',[...volumes].sort((a,b)=>b[1]-a[1]).map(([k,v])=>row(k,v)).join(''))}</div>
 ${panel('Recent register activity',s.audit.slice(0,60).map(x=>`<article><small>${stamp(x.at)} · ${x.role} · ${e(x.action)}</small>${e(x.detail)}</article>`).join(''))}`
}
function settings(){
 const c=s.config
 return '<div class="tiles">'+panel('Restaurant & billing',form('config',input('name','Restaurant name',c.name)+input('address','Receipt address',c.address,'text','')+input('tables','Number of tables',c.tables,'number','min="1" max="80" required')+price('tax','Tax %',c.tax/100)+price('service','Service charge %',c.service/100)+input('footer','Receipt footer',c.footer,'text','')+'<small>New orders only. Tax applies after discount and service.</small>','Save settings'))+
 panel('Staff access',s.demo?'<p>Exit the demo to configure private staff logins. Demo data is temporary.</p>':['cashier','kitchen'].map(r=>`<article>${bar('<strong>'+r+'</strong>',badge(s.staff[r]?'Enabled':'Disabled'))}${form('staff','<input type="hidden" name="role" value="'+r+'">'+password,'Set password')}${s.staff[r]?btn('disable/'+r,'Disable access','','danger'):''}</article>`).join(''))+'</div>'
}
function receipt(o,kot=false){
 return `<div class="paper"><h2>${e(kot?'Kitchen':o.name)}</h2><p>${e(o.address)}</p><h3>${number(o.id)} · ${tableName(o)}</h3><p>${stamp(o.created)} · ${e(o.customer)}<br>${e(o.notes)}</p>
 ${o.lines.filter(l=>!kot||l.sent&&l.status!=='Served').map(l=>row(l.qty+' × '+l.name,kot?l.status:money(l.price*l.qty))+'<small>'+extras(l)+'</small>').join('')}
 ${kot?'':o.void?'<p>VOID · '+e(o.void)+'</p>':summary(o)+o.payments.map(p=>row(p.method+' '+p.ref,bill(p.amount))+(p.method==='Cash'?row('Tendered',money(p.tender))+row('Change',money(p.change)):'' )).join('')+o.refunds.map(r=>row('Refund · '+r.method+' · '+r.reason,bill(r.amount))).join('')+'<h3>'+(o.paid?'PAID':'UNPAID')+'</h3><p>'+e(o.footer)+'</p>'}</div>`
}
function orderForm(o,table){
 const free=Array.from({length:s.config.tables},(_,i)=>i+1).filter(n=>!s.orders.some(x=>x.id!==o?.id&&active(x)&&x.table===n))
 popup(o?'Order details':'New order',form(o?'edit':'new',select('type','Service',types,o?.type||(free.length?'Dine-in':'Takeaway'))+select('table','Table',free.map(n=>({id:n,name:'Table '+n})),table||o?.table)+input('guests','Guests',o?.guests||1,'number','required min="1" max="100"')+input('customer','Customer / pickup name',o?.customer,'text','')+input('notes','Notes / delivery address',o?.notes,'text',''),o?'Save':'Start order',o?.id))
 sync()
}
function sync(){
 const f=dialog.querySelector('form')
 if(!f)return
 const by=n=>f.elements.namedItem(n)
 if(by('type')){
  by('table').parentElement.hidden=by('type').value!=='Dine-in'
  by('notes').required=by('type').value==='Delivery'
 }
 if(by('tender')){
  const cash=by('method').value==='Cash'
  by('tender').parentElement.hidden=!cash;by('tender').required=cash
  by('ref').parentElement.hidden=cash;by('ref').required=!cash
  const diff=Math.round((+by('tender').value-Number(by('amount').value))*1000)
  $('#change').textContent=cash?(diff<0?'Short by ':'Change ')+bill(Math.abs(diff)):'Record an approved terminal payment only. No card data.'
 }
}
function openDialog(action,id,o){
 const p=item(id),r=order(id)
 switch(action){
 case 'new':case 'table':return orderForm(null,id)
 case 'edit':return orderForm(r)
 case 'item':
 if(!o||o.payments.length){
  orderForm()
  dialog.querySelector('form').dataset.next=id
  dialog.querySelector('form button.primary').textContent='Continue to '+p.name
  return
 }
  return popup(p.name,form('add',pic(p)+row('Unit price',bill(p.price))+'<input name="item" type="hidden" value="'+id+'">'+input('qty','Quantity',1,'number','required min="1" max="'+Math.min(99,p.stock)+'"')+p.extras.map((x,i)=>`<label class="check"><input type="checkbox" name="extras" value="${i}">${e(x.name)} +${money(x.price)}</label>`).join('')+input('note','Kitchen note','','text',''),'Add to order',o.id))
 case 'manage':return popup(p?'Edit menu item':'New menu item',form('menu',input('name','Item name',p?.name)+input('category','Category',p?.category||categories[0])+select('photo','Artwork',[{id:-1,name:'Generic dish'},...products.map((name,id)=>({name,id}))],p?.photo??-1)+price('price','Price · BHD',p?money(p.price):'')+input('stock','Available portions',p?.stock??20,'number','min="0" required')+`<label>Extras · one per line<textarea name="extras" placeholder="Extra sauce=0.250">${e(p?.extras.map(x=>x.name+'='+money(x.price)).join('\n'))}</textarea></label><label class="check"><input type="checkbox" name="available" ${!p||p.available?'checked':''}>Available for sale</label>`,'Save item',id))
 case 'discount':return popup('Order discount',form(action,price('discount','Discount %',o.discount/100),'Apply',o.id))
 case 'void':return popup('Void '+number(o.id),form(action,'<p>Draft and queued portions return to stock. Prepared items stay deducted.</p>'+input('reason','Reason'),'Confirm void',o.id))
 case 'pay':{
  const t=totals(o)
  popup('Payment · '+number(o.id),form(action,row('Balance',bill(t.due))+select('method','Method',['Cash','Card'])+select('split','Split remaining balance',[{id:1,name:'Full or custom amount'},...Array.from({length:11},(_,i)=>({id:i+2,name:'1 of '+(i+2)+' shares'}))],1)+price('amount','Apply to bill · enter less to split',money(t.due))+price('tender','Cash received',money(t.due))+input('ref','Unique terminal reference')+'<strong id="change"></strong>','Record payment',o.id));return sync()
 }
 case 'refund':return popup('Refund '+number(id),form(action,row('Remaining',bill(totals(r).total-totals(r).refunded))+select('method','Original payment method',['Cash','Card'])+price('amount','Amount already returned')+input('reason','Reason')+'<small>Records an external refund. Does not adjust stock.</small>','Record refund',id))
 case 'open':return popup('Open shift',form(action,price('float','Opening cash · BHD','0'),'Open shift'))
 case 'close':return popup('Close register',form(action,shiftInfo(shift)+price('counted','Cash counted'),'Confirm close'))
 case 'cash':return popup('Drawer movement',form(action,select('direction','Cash',['In','Out'])+price('amount','Amount')+input('reason','Reason'),'Save movement'))
 case 'receipt':case 'kot':case 'z':{
  const body=action==='z'?'<h2>Shift '+id+'</h2>'+shiftInfo(s.shifts.find(x=>x.id===id)):receipt(r,action==='kot')
  $('#print').innerHTML=body;return popup('Print preview',body+btn('print','Print / PDF','printer'))
 }
 }
}

function exportPayments(){
 const rows=['Order,Shift,Time,Method,Amount BHD']
 for(const o of s.orders)for(const x of [...o.payments,...o.refunds.map(r=>({...r,amount:-r.amount}))]){
  if(range==='All'||Number(range)===x.shift)rows.push([o.id,x.shift,new Date(x.at).toISOString(),x.method,money(x.amount)].join(','))
 }
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([rows.join('\r\n')],{type:'text/csv'}));a.download='saffron-payments.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
async function load(poll=false){
 const v=++version
 try{
  const data=await api('state')
  if(v!==version||poll&&(busy||dialog.open||data.rev===s.rev&&data.nonce===s.nonce))return
  s=data
  if(!s.nonce){
   if(s.setup&&!sessionStorage.getItem('visited')){sessionStorage.setItem('visited','1');await api('demo');return load()}
   login();icons();return
  }
  manager=s.role==='manager';shift=s.shifts?.[0];opened=shift&&!shift.end
  shell()
 }catch(err){notify(err.message)}
}
function go(key){if(location.hash==='#'+key)shell();else location.hash=key}
async function save(d){
 const r=await api('change',{...d,rev:s.rev})
 dialog.close()
 if(d.action==='new')selected=r.id
 await load()
 if(d.action==='new'||d.action==='open')go('register')
 if(d.action==='new'&&d.next)openDialog('item',d.next,order(r.id))
 if(d.action==='pay'){
  const o=order(d.id)
  if(o.paid)openDialog('receipt',o.id)
  else notify('Balance '+bill(totals(o).due))
 }else if(d.action==='close')openDialog('z',shift.id)
 else if(d.action==='menu'||d.action==='config')notify('Saved')
}
function error(err){
 if(dialog.open){
  dialog.querySelector('.err').textContent=err.message
  if(err.message.includes('register changed'))dialog.querySelector('.err').innerHTML+=' '+btn('reload','Reload register','','bare')
 }else notify(err.message)
}
document.addEventListener('submit',async ev=>{
 ev.preventDefault()
 if(busy)return
 busy=true
 const f=ev.target,fd=new FormData(f),d=Object.fromEntries(fd),action=f.dataset.action,b=f.querySelector('button.primary')
 b.disabled=true
 try{
  if(['setup','demo','login','staff'].includes(action)){
   await api(action,d);dialog.close();await load();if(action==='staff')notify('Access updated');return
  }
  for(const k of ['item','qty','table','guests','tables','photo','stock'])if(k in d)d[k]=Number(d[k])
  if(action==='add')d.extras=fd.getAll('extras').map(Number)
  await save({...d,id:Number(f.dataset.id),next:Number(f.dataset.next)||0,action})
 }catch(err){if(dialog.open)error(err);else f.querySelector('[role=alert]').textContent=err.message}
 finally{busy=false;b.disabled=false}
})
document.addEventListener('input',ev=>{
 if(ev.target.type==='search'){search=ev.target.value;productsView()}
 else if(dialog.open){
  const f=ev.target.form
  if(f?.dataset.action==='pay'&&['split','amount'].includes(ev.target.name)){
   const fields=f.elements
   if(ev.target.name==='split')fields.amount.value=money(Math.ceil(totals(order(Number(f.dataset.id))).due/Number(fields.split.value)))
   else fields.split.value='1'
   fields.tender.value=fields.amount.value
  }
  sync()
 }
})
document.addEventListener('change',ev=>{
 if(ev.target.name==='switch'){selected=Number(ev.target.value);shell()}
 if(ev.target.name==='range'){range=ev.target.value;shell()}
 if(dialog.open)sync()
})
document.addEventListener('click',async ev=>{
 if(ev.target.closest('nav a'))$('aside')?.classList.remove('open')
 const b=ev.target.closest('[data-act]')
 if(!b||b.disabled||busy)return
 const [action,key,n]=b.dataset.act.split('/'),id=Number(key)||0,o=s.orders&&order(selected)
 busy=true;b.disabled=true
 try{
  switch(action){
   case 'nav':return $('aside').classList.toggle('open')
   case 'closeDialog':return dialog.close()
   case 'print':return window.print()
   case 'jump':return $('.ticket').scrollIntoView({behavior:'smooth'})
   case 'demo':case 'logout':
    if(action==='logout'&&s.demo&&!confirm('Exit and clear this temporary demo?'))return
    await api(action);selected=null;range='All';search='';category='All';$('#print').innerHTML='';await load();return
   case 'refresh':case 'reload':dialog.close();await load();return
   case 'category':category=['All',...new Set(s.menu.map(p=>p.category))][id];shell();return
   case 'resume':selected=id;go('register');return
   case 'filter':filter=key;shell();return
   case 'qty':await save({action:'line',id:o.id,line:id,qty:o.lines.find(l=>l.id===id).qty+Number(n)});return
   case 'send':await save({action,id:o.id});return
   case 'progress':await save({action,id,line:Number(n)});return
   case 'kitchen':go('kitchen');return
   case 'export':return exportPayments()
   case 'disable':if(confirm('Disable this login and end its sessions?')){await api('staff',{role:key,disable:true});await load()}return
   default:openDialog(action,id,o)
  }
 }catch(err){error(err)}finally{busy=false;b.disabled=false}
})
window.addEventListener('hashchange',()=>{dialog.close();window.scrollTo(0,0);load()})
setInterval(()=>{if(s?.nonce&&!busy&&!dialog.open&&page==='kitchen')load(true)},5000)
load()
