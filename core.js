export const sum=(rows,fn)=>rows.reduce((n,x)=>n+fn(x),0)
export const active=o=>!o.void&&(!o.paid||o.lines.some(x=>x.status!=='Served'))
export function totals(o){
 const sub=sum(o.lines,x=>x.qty*x.price)
 const discount=Math.round(sub*o.discount/10000)
 const service=Math.round((sub-discount)*o.service/10000)
 const tax=Math.round((sub-discount+service)*o.tax/10000)
 const total=sub-discount+service+tax
 const received=sum(o.payments,p=>p.amount)
 return {sub,discount,service,tax,total,received,due:total-received,refunded:sum(o.refunds,p=>p.amount)}
}
export function ledger(s,shift){
 const rows=s.orders.flatMap(o=>[...o.payments,...o.refunds.map(r=>({...r,amount:-r.amount}))]).filter(x=>x.shift===shift.id)
 const cash=sum(rows.filter(x=>x.method==='Cash'),x=>x.amount)
 const card=sum(rows.filter(x=>x.method==='Card'),x=>x.amount)
 const sales=sum(rows.filter(x=>x.amount>0),x=>x.amount)
 const refunds=-sum(rows.filter(x=>x.amount<0),x=>x.amount)
 return {cash,card,sales,refunds,net:cash+card,expected:shift.float+cash+sum(shift.moves,x=>x.amount)}
}
export const products=['Classic burger','Margherita pizza','Lemon chicken bowl','Tomato rigatoni','Caesar salad','French fries','Hummus','Chicken shawarma','Iced latte','Mint lemonade','Berry cheesecake','Brownie sundae']
export const stages=['Draft','Queued','Cooking','Ready','Served']
export const types=['Dine-in','Takeaway','Delivery']
export const categories=['Mains','Sides','Drinks','Desserts']
export const tableName=o=>o.table?'Table '+String(o.table).padStart(2,'0'):o.type
export const money=n=>(n/1000).toFixed(3)
export const bill=n=>'BHD '+money(n)
