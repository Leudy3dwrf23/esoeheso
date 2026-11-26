import { z } from 'zod';
import { one, rows, transaction, type Sql } from './db';
import { notify } from './catalog';
import { upsertClient } from './booking';
import { BusinessError } from './domain';
import { audit, code, type Actor } from './security';
import { cents, person, quantity, uuid } from './validation';

const productLines=z.array(z.object({id:uuid,quantity})).max(30).refine(lines=>new Set(lines.map(l=>l.id)).size===lines.length);
export const orderInput=person.extend({items:productLines.refine(lines=>lines.length>0)});
const paymentMethods=z.enum(['cash','transfer','card']);
export const saleInput=z.object({requestKey:uuid,clientId:uuid.optional(),appointmentId:uuid.optional(),orderId:uuid.optional(),
  products:productLines.default([]),services:productLines.default([]),discount:cents.default(0),
  payments:z.array(z.object({method:paymentMethods,amount:cents})).min(1).max(3).refine(list=>new Set(list.map(p=>p.method)).size===list.length),
}).refine(v=>!v.orderId || !v.appointmentId);
type ProductLine={id:string;name:string;price:number;cost:number;stock:number;minimum:number;active:boolean};
type Line={service_id:string|null;product_id:string|null;name:string;price:number;unit_cost:number;quantity:number};
type Cash={id:string;opening:number;opened_at:Date;closed_at:Date|null;counted:number|null;expected:string|null};

async function lockProducts(tx:Sql,id:number,ids:string[],active=true) {
  const result=await rows<ProductLine>(`SELECT id,name,price,cost,stock,minimum,active FROM product
    WHERE business_id=$1 AND id=ANY($2::uuid[]) AND (active OR NOT $3) ORDER BY id FOR UPDATE`,[id,ids,active],tx);
  if (result.length!==new Set(ids).size) throw new BusinessError('Hay productos que ya no están disponibles.',409);
  return new Map(result.map(item=>[item.id,item]));
}
export async function requestOrder(businessId:number,input:z.infer<typeof orderInput>) {
  return transaction(async tx=>{
    const items=await lockProducts(tx,businessId,input.items.map(i=>i.id));
    const cart=input.items.map(line=>{
      const item=items.get(line.id)!;
      if (item.stock<line.quantity) throw new BusinessError('Inventario insuficiente para '+item.name+'.',409);
      return {item,quantity:line.quantity};
    });
    const client=await upsertClient(businessId,input.name,input.phone,tx);
    const orderCode=code('PED');
    const order=await one<{id:string}>('INSERT INTO pickup_order(business_id,client_id,code) VALUES ($1,$2,$3) RETURNING id',[businessId,client,orderCode],tx);
    for(const {item,quantity} of cart) await rows('INSERT INTO order_line VALUES ($1,$2,$3,$4,$5)',[order!.id,item.id,item.name,quantity,item.price],tx);
    await notify(tx,businessId,'Nuevo pedido para recoger · '+orderCode,'/admin/ventas#pedidos');
    return {code:orderCode,total:cart.reduce((acc,{item,quantity})=>acc+item.price*quantity,0),items:cart.map(({item,quantity})=>({name:item.name,quantity}))};
  });
}
async function cashLock(tx:Sql,businessId:number) {
  await rows('SELECT pg_advisory_xact_lock(7729,$1)',[businessId],tx);
}
async function getOpenCash(tx:Sql,businessId:number) {
  const cash=await one<Cash>('SELECT * FROM cash_session WHERE business_id=$1 AND closed_at IS NULL',[businessId],tx);
  if(!cash) throw new BusinessError('Abre la caja antes de registrar esta operación.',409);
  return cash;
}
export async function stockChange(tx:Sql,actor:Actor,item:ProductLine,delta:number,reason:string,sale?:string) {
  if(item.stock+delta<0) throw new BusinessError('Inventario insuficiente para '+item.name+'.',409);
  await rows('UPDATE product SET stock=stock+$2 WHERE id=$1',[item.id,delta],tx);
  await rows('INSERT INTO stock_movement(product_id,account_id,sale_id,quantity,reason) VALUES ($1,$2,$3,$4,$5)',[item.id,actor.id,sale ?? null,delta,reason],tx);
  if(item.stock>item.minimum && item.stock+delta<=item.minimum) await notify(tx,actor.business_id,'Inventario bajo · '+item.name,'/admin/inventario');
  item.stock+=delta;
}
export async function adjustStock(actor:Actor,id:string,quantity:number,reason:string) {
  await transaction(async tx=>{
    const items=await lockProducts(tx,actor.business_id,[id],false);
    await stockChange(tx,actor,items.get(id)!,quantity,reason);
    await audit(tx,actor,'stock.adjust',id);
  });
}
export async function openCash(actor:Actor,opening:number) {
  await transaction(async tx=>{
    await cashLock(tx,actor.business_id);
    const item=await one<{id:string}>(`INSERT INTO cash_session(business_id,opened_by,opening) VALUES ($1,$2,$3)
      ON CONFLICT (business_id) WHERE closed_at IS NULL DO NOTHING RETURNING id`,[actor.business_id,actor.id,opening],tx);
    if(!item) throw new BusinessError('Ya hay una caja abierta.',409);
    await audit(tx,actor,'cash.open',item.id);
  });
}
async function expectedCash(tx:Sql,cash:Cash) {
  const result=await one<{expected:string}>(`SELECT $2::bigint
    + coalesce((SELECT sum(p.amount) FROM payment p JOIN sale s ON s.id=p.sale_id WHERE s.cash_id=$1 AND p.method='cash'),0)
    - coalesce((SELECT sum(p.amount) FROM payment p JOIN sale s ON s.id=p.sale_id WHERE s.void_cash_id=$1 AND p.method='cash'),0)
    - coalesce((SELECT sum(amount) FROM expense WHERE cash_id=$1 AND method='cash'),0) expected`,[cash.id,cash.opening],tx);
  return result!.expected;
}
export async function closeCash(actor:Actor,counted:number) {
  await transaction(async tx=>{
    await cashLock(tx,actor.business_id);
    const cash=await getOpenCash(tx,actor.business_id);
    const expected=await expectedCash(tx,cash);
    await rows('UPDATE cash_session SET closed_at=now(),closed_by=$2,counted=$3,expected=$4 WHERE id=$1',[cash.id,actor.id,counted,expected],tx);
    await audit(tx,actor,'cash.close',cash.id);
  });
}
export async function expense(actor:Actor,amount:number,category:string,description:string,method:z.infer<typeof paymentMethods>) {
  await transaction(async tx=>{
    await cashLock(tx,actor.business_id);
    const cash=method==='cash'?await getOpenCash(tx,actor.business_id):undefined;
    const item=await one<{id:string}>(`INSERT INTO expense(business_id,account_id,cash_id,amount,category,description,method)
      VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,[actor.business_id,actor.id,cash?.id ?? null,amount,category,description,method],tx);
    await audit(tx,actor,'expense.create',item!.id);
  });
}
export async function recordSale(actor:Actor,input:z.infer<typeof saleInput>) {
  return transaction(async tx=>{
    const businessId=actor.business_id;
    await cashLock(tx,businessId);
    const saved=await one<{id:string;code:string;total:number}>('SELECT id,code,total FROM sale WHERE business_id=$1 AND request_key=$2',[businessId,input.requestKey],tx);
    if(saved) return saved;
    const cash=await getOpenCash(tx,businessId);
    const lines:Line[]=[];
    let client=input.clientId ?? null;
    let appointmentDiscount=0;
    if(input.appointmentId) {
      const entry=await one<{status:string;client_id:string;discount:number}>(`SELECT a.status,a.client_id,a.discount FROM appointment a
        JOIN calendar_entry c ON c.id=a.id WHERE a.id=$1 AND c.business_id=$2 FOR UPDATE OF a`,[input.appointmentId,businessId],tx);
      if(!entry || entry.status!=='completed') throw new BusinessError('Solo puedes cobrar una cita completada.');
      if(await one('SELECT id FROM sale WHERE appointment_id=$1 AND void_at IS NULL',[input.appointmentId],tx)) throw new BusinessError('Esta cita ya tiene un cobro.',409);
      client=entry.client_id;
      appointmentDiscount=entry.discount;
      lines.push(...await rows<Line>(`SELECT service_id,NULL product_id,name,price,0 unit_cost,1 quantity FROM appointment_line WHERE appointment_id=$1`,[input.appointmentId],tx));
    }
    const productIds=input.products.map(line=>line.id);
    let ordered:Line[]=[];
    if(input.orderId) {
      const item=await one<{client_id:string;status:string}>('SELECT client_id,status FROM pickup_order WHERE id=$1 AND business_id=$2 FOR UPDATE',[input.orderId,businessId],tx);
      if(!item || !['pending','ready'].includes(item.status)) throw new BusinessError('El pedido ya no está disponible para cobrar.',409);
      client=item.client_id;
      ordered=await rows<Line>('SELECT NULL service_id,product_id,name,price,quantity,0 unit_cost FROM order_line WHERE order_id=$1',[input.orderId],tx);
      productIds.push(...ordered.map(line=>line.product_id!));
    }
    if(client && !await one('SELECT id FROM client WHERE business_id=$1 AND id=$2',[businessId,client],tx)) throw new BusinessError('Cliente no encontrado.');
    const products=await lockProducts(tx,businessId,productIds);
    const services=await rows<{id:string;name:string;price:number}>('SELECT id,name,price FROM service WHERE business_id=$1 AND active AND id=ANY($2::uuid[])',[businessId,input.services.map(s=>s.id)],tx);
    if(services.length!==input.services.length) throw new BusinessError('Algún servicio ya no está disponible.');
    for(const item of services) lines.push({service_id:item.id,product_id:null,name:item.name,price:item.price,unit_cost:0,quantity:input.services.find(s=>s.id===item.id)!.quantity});
    for(const line of input.products) {
      const item=products.get(line.id)!;
      lines.push({service_id:null,product_id:item.id,name:item.name,price:item.price,unit_cost:item.cost,quantity:line.quantity});
    }
    lines.push(...ordered.map(line=>({...line,unit_cost:products.get(line.product_id!)!.cost})));
    if(!lines.length) throw new BusinessError('Selecciona al menos un servicio o producto.');
    const subtotal=lines.reduce((total,line)=>total+line.price*line.quantity,0);
    const discount=appointmentDiscount+input.discount;
    if(discount>subtotal || subtotal>2_147_483_647) throw new BusinessError('Revisa el subtotal y el descuento.');
    const total=subtotal-discount;
    if(input.payments.reduce((acc,p)=>acc+p.amount,0)!==total) throw new BusinessError('El total de los pagos debe coincidir con el importe.');
    const savedSale=await one<{id:string;code:string;total:number}>(`INSERT INTO sale(business_id,account_id,client_id,appointment_id,order_id,cash_id,code,total,discount,request_key)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id,code,total`,[businessId,actor.id,client,input.appointmentId ?? null,input.orderId ?? null,cash.id,code('VTA'),total,discount,input.requestKey],tx);
    for(const line of lines) {
      await rows('INSERT INTO sale_line(sale_id,service_id,product_id,name,quantity,price,unit_cost) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [savedSale!.id,line.service_id,line.product_id,line.name,line.quantity,line.price,line.unit_cost],tx);
      if(line.product_id) await stockChange(tx,actor,products.get(line.product_id)!,-line.quantity,'Venta',savedSale!.id);
    }
    for(const payment of input.payments) await rows('INSERT INTO payment VALUES ($1,$2,$3)',[savedSale!.id,payment.method,payment.amount],tx);
    if(input.orderId) await rows("UPDATE pickup_order SET status='collected' WHERE id=$1",[input.orderId],tx);
    await audit(tx,actor,'sale.create',savedSale!.id);
    return savedSale!;
  });
}
export async function voidSale(actor:Actor,id:string,reason:string) {
  await transaction(async tx=>{
    await cashLock(tx,actor.business_id);
    const cash=await getOpenCash(tx,actor.business_id);
    const sale=await one<{id:string;order_id:string|null}>(`SELECT id,order_id FROM sale WHERE id=$1 AND business_id=$2 AND void_at IS NULL FOR UPDATE`,[id,actor.business_id],tx);
    if(!sale) throw new BusinessError('La venta ya se anuló o no existe.',409);
    const lines=await rows<{product_id:string;quantity:number}>('SELECT product_id,quantity FROM sale_line WHERE sale_id=$1 AND product_id IS NOT NULL',[id],tx);
    const items=await lockProducts(tx,actor.business_id,lines.map(l=>l.product_id),false);
    for(const line of lines) await stockChange(tx,actor,items.get(line.product_id)!,line.quantity,'Devolución / anulación',id);
    await rows('UPDATE sale SET void_at=now(),void_reason=$2,void_cash_id=$3 WHERE id=$1',[id,reason,cash.id],tx);
    if(sale.order_id) await rows("UPDATE pickup_order SET status='ready' WHERE id=$1 AND status='collected'",[sale.order_id],tx);
    await audit(tx,actor,'sale.void',id);
  });
}
export async function orderState(actor:Actor,id:string,target:'ready'|'cancelled') {
  await transaction(async tx=>{
    const result=await one('UPDATE pickup_order SET status=$3 WHERE id=$1 AND business_id=$2 AND status IN (\'pending\',\'ready\') AND status<>$3 RETURNING id',[id,actor.business_id,target],tx);
    if(!result) throw new BusinessError('El pedido no admite ese cambio.',409);
    await audit(tx,actor,'order.'+target,id);
  });
}
export async function cashHistory(id:number) {
  const items=await rows<Cash>('SELECT * FROM cash_session WHERE business_id=$1 ORDER BY opened_at DESC LIMIT 20',[id]);
  if(items[0]&&!items[0].closed_at) {
    const cash=items[0];
    cash.expected=await expectedCash({query:rows} as Sql,cash);
  }
  return items;
}
