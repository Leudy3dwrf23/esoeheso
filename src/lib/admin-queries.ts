import { one,rows,transaction,type Sql } from './db';
import { addDays,dateAt,day } from './domain';
import type { Actor } from './security';

export type ClientRow={id:string;name:string;phone:string;image:string|null;notes:string;visits:number;
  first:Date|null;last:Date|null;spent:string;favorite:string|null};
export function clients(id:number,search='',clientId?:string) {
  const query='%'+search.replace(/[\\%_]/g,'\\$&')+'%';
  const digits=search.replace(/\D/g,'');
  return rows<ClientRow>(`SELECT c.*,
    (SELECT count(*)::int FROM appointment WHERE client_id=c.id AND status='completed') visits,
    (SELECT min(ce.starts_at) FROM appointment a JOIN calendar_entry ce ON ce.id=a.id WHERE a.client_id=c.id AND a.status='completed') first,
    (SELECT max(ce.starts_at) FROM appointment a JOIN calendar_entry ce ON ce.id=a.id WHERE a.client_id=c.id AND a.status='completed') last,
    coalesce((SELECT sum(s.total) FROM sale s WHERE s.client_id=c.id AND s.void_at IS NULL),0) spent,
    (SELECT l.name FROM appointment_line l JOIN appointment a ON a.id=l.appointment_id
      WHERE a.client_id=c.id AND a.status='completed' GROUP BY l.name ORDER BY count(*) DESC,l.name LIMIT 1) favorite
    FROM client c WHERE c.business_id=$1 AND ($4::uuid IS NULL OR c.id=$4)
    AND (c.name ILIKE $2 OR ($3<>'' AND c.phone LIKE '%'||$3||'%'))
    ORDER BY visits DESC,c.name LIMIT 100`,[id,query,digits,clientId??null]);
}
export function clientVisits(id:number,clientId:string) {
  return rows<{code:string;status:string;starts_at:Date;barber:string;services:string}>(`SELECT a.code,a.status,ce.starts_at,b.name barber,
    (SELECT string_agg(name,', ' ORDER BY name) FROM appointment_line WHERE appointment_id=a.id) services
    FROM appointment a JOIN calendar_entry ce ON ce.id=a.id JOIN barber b ON b.id=ce.barber_id
    WHERE ce.business_id=$1 AND a.client_id=$2 ORDER BY ce.starts_at DESC LIMIT 150`,[id,clientId]);
}
export type Sale={id:string;code:string;total:number;discount:number;created_at:Date;void_at:Date|null;void_reason:string|null;client:string|null;lines:string;payments:string;appointment_id:string|null;appointment_at:Date|null};
export function sales(id:number,clientId?:string,saleId?:string) {
  return rows<Sale>(`SELECT s.*,c.name client,e.starts_at appointment_at,
    (SELECT string_agg(quantity||' × '||name,', ' ORDER BY name) FROM sale_line WHERE sale_id=s.id) lines,
    (SELECT string_agg(CASE method WHEN 'cash' THEN 'Efectivo' WHEN 'transfer' THEN 'Transferencia' ELSE 'Tarjeta' END,', ' ORDER BY method)
      FROM payment WHERE sale_id=s.id) payments
    FROM sale s LEFT JOIN client c ON c.id=s.client_id
    LEFT JOIN calendar_entry e ON e.id=s.appointment_id AND e.business_id=s.business_id WHERE s.business_id=$1
    AND ($2::uuid IS NULL OR s.client_id=$2) AND ($3::uuid IS NULL OR s.id=$3)
    ORDER BY s.created_at DESC LIMIT 100`,[id,clientId??null,saleId??null]);
}
export function appointmentCharge(businessId:number, appointmentId:string) {
  return one<{id:string;code:string;client:string;services:string;starts_at:Date;total:number;sale_id:string|null}>(`
    SELECT a.id,a.code,c.name client,e.starts_at,
      (SELECT string_agg(name, ', ' ORDER BY name) FROM appointment_line WHERE appointment_id=a.id) services,
      (COALESCE((SELECT sum(price) FROM appointment_line WHERE appointment_id=a.id),0)-a.discount)::int total,
      (SELECT id FROM sale WHERE business_id=$1 AND appointment_id=a.id AND void_at IS NULL) sale_id
    FROM appointment a JOIN calendar_entry e ON e.id=a.id JOIN client c ON c.id=a.client_id
    WHERE e.business_id=$1 AND a.id=$2 AND a.status='completed'`,
    [businessId,appointmentId]);
}
export async function hasOpenCash(businessId:number) {
  return !!await one('SELECT 1 FROM cash_session WHERE business_id=$1 AND closed_at IS NULL',[businessId]);
}
export function saleDetails(id:string) {
  return Promise.all([
    rows<{name:string;quantity:number;price:number}>('SELECT name,quantity,price FROM sale_line WHERE sale_id=$1 ORDER BY name',[id]),
    rows<{method:'cash'|'transfer'|'card';amount:number}>('SELECT method,amount FROM payment WHERE sale_id=$1 ORDER BY method',[id]),
  ]);
}
export type Order={id:string;code:string;status:string;created_at:Date;client:string;phone:string;lines:string;total:number};
export function orders(id:number) {
  return rows<Order>(`SELECT o.id,o.code,o.status,o.created_at,c.name client,c.phone,
    string_agg(l.quantity||' × '||l.name,', ' ORDER BY l.name) lines,sum(l.quantity::bigint*l.price)::bigint total
    FROM pickup_order o JOIN client c ON c.id=o.client_id JOIN order_line l ON l.order_id=o.id
    WHERE o.business_id=$1 GROUP BY o.id,c.id ORDER BY o.created_at DESC LIMIT 100`,[id]);
}
export function movements(id:number) {
  return rows<{id:string;name:string;quantity:number;reason:string;created_at:Date}>(`SELECT m.id,p.name,m.quantity,m.reason,m.created_at
    FROM stock_movement m JOIN product p ON p.id=m.product_id WHERE p.business_id=$1 ORDER BY m.created_at DESC LIMIT 100`,[id]);
}

export type Totals={revenue:string;refunds:string;expenses:string;cost:string;sales:number;average:string;estimate:string};
export async function totals(id:number,from:string,to:string,tx?:Sql) {
  return (await one<Totals>(`WITH collected AS (
      SELECT id,total FROM sale WHERE business_id=$1 AND created_at >= $2 AND created_at < $3
    ), reversed AS (
      SELECT id,total FROM sale WHERE business_id=$1 AND void_at >= $2 AND void_at < $3
    ), booked AS (
      SELECT a.id,a.discount FROM appointment a JOIN calendar_entry c ON c.id=a.id
      WHERE c.business_id=$1 AND c.starts_at >= $2 AND c.starts_at < $3
      AND a.status IN ('pending','confirmed','arrived','in_progress','completed')
      AND NOT EXISTS(SELECT 1 FROM sale WHERE appointment_id=a.id AND void_at IS NULL)
    )
    SELECT coalesce((SELECT sum(total) FROM collected),0) revenue,coalesce((SELECT sum(total) FROM reversed),0) refunds,
    coalesce((SELECT sum(amount) FROM expense WHERE business_id=$1 AND created_at >= $2 AND created_at < $3),0) expenses,
    coalesce((SELECT sum(l.unit_cost::bigint*l.quantity) FROM sale_line l JOIN collected c ON c.id=l.sale_id),0)-
    coalesce((SELECT sum(l.unit_cost::bigint*l.quantity) FROM sale_line l JOIN reversed r ON r.id=l.sale_id),0) cost,
    (SELECT count(*)::int FROM collected) sales,coalesce((SELECT round(avg(total)) FROM collected),0) average,
    coalesce((SELECT sum(l.price) FROM appointment_line l JOIN booked b ON b.id=l.appointment_id),0)-
    coalesce((SELECT sum(discount) FROM booked),0) estimate`,[id,dateAt(from),dateAt(to)],tx))!;
}
export async function finance(id:number,from:string,to:string) {
  const length=Math.round((+dateAt(to)-+dateAt(from))/86_400_000);
  const args=[id,dateAt(from),dateAt(to)];
  return transaction(async tx=>{
    await tx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const current=await totals(id,from,to,tx);
    const previous=await totals(id,addDays(from,-length),from,tx);
    const breakdown=await rows<{name:string;kind:string;quantity:string;subtotal:string;net:string}>(`WITH events AS (
      SELECT id,discount,total,1 sign FROM sale WHERE business_id=$1 AND created_at >= $2 AND created_at < $3
      UNION ALL SELECT id,discount,total,-1 sign FROM sale WHERE business_id=$1 AND void_at >= $2 AND void_at < $3
    )
      SELECT l.name,CASE WHEN l.product_id IS NULL THEN 'Servicio' ELSE 'Producto' END kind,
      sum(l.quantity*e.sign) quantity,sum(l.quantity::bigint*l.price*e.sign) subtotal,
      round(sum((l.quantity::numeric*l.price*e.total/nullif(e.total::numeric+e.discount,0))*e.sign)) net
      FROM sale_line l JOIN events e ON e.id=l.sale_id GROUP BY l.name,kind ORDER BY subtotal DESC`,args,tx);
    const popular=await rows<{name:string;visits:number}>(`SELECT l.name,count(*)::int visits FROM appointment_line l JOIN appointment a ON a.id=l.appointment_id
      JOIN calendar_entry c ON c.id=a.id WHERE c.business_id=$1 AND c.starts_at >= $2 AND c.starts_at < $3 AND a.status NOT IN ('cancelled','no_show')
      GROUP BY l.name ORDER BY visits DESC,l.name LIMIT 10`,args,tx);
    const demand=await rows<{hour:number;visits:number}>(`SELECT extract(hour FROM c.starts_at AT TIME ZONE 'America/Santo_Domingo')::int AS "hour",count(*)::int visits
      FROM calendar_entry c JOIN appointment a ON a.id=c.id WHERE c.business_id=$1 AND c.starts_at >= $2 AND c.starts_at < $3 AND a.status NOT IN ('cancelled','no_show')
      GROUP BY 1 ORDER BY visits DESC,1 LIMIT 10`,args,tx);
    const expenses=await rows<{id:string;category:string;description:string;amount:number;method:'cash'|'transfer'|'card';created_at:Date}>(`SELECT id,category,description,amount,method,created_at
      FROM expense WHERE business_id=$1 AND created_at >= $2 AND created_at < $3 ORDER BY created_at DESC LIMIT 150`,args,tx);
    return {current,previous,breakdown,popular,demand,expenses};
  });
}
export function period(date:string,length:'day'|'week'|'month') {
  if(length==='day') return {from:date,to:addDays(date,1)};
  if(length==='week') {
    const wd=new Date(date+'T12:00:00Z').getUTCDay();
    const from=addDays(date,-((wd+6)%7));
    return {from,to:addDays(from,7)};
  }
  const from=date.slice(0,7)+'-01';
  return {from,to:new Date(Date.UTC(Number(date.slice(0,4)),Number(date.slice(5,7)),1)).toISOString().slice(0,10)};
}
export type Notification={id:string;message:string;href:string;created_at:Date;unread:boolean};
export async function notifications(actor:Actor) {
  return transaction(async tx=>{
    await rows(`WITH picked AS (
      SELECT a.id,c.barber_id,c.starts_at FROM appointment a JOIN calendar_entry c ON c.id=a.id
      WHERE c.business_id=$1 AND ($2::uuid IS NULL OR c.barber_id=$2) AND a.status IN ('pending','confirmed')
        AND a.reminded_at IS NULL AND c.starts_at BETWEEN now() AND now()+interval '60 minutes' FOR UPDATE OF a SKIP LOCKED
      ), updated AS (
        UPDATE appointment SET reminded_at=now() FROM picked WHERE appointment.id=picked.id RETURNING picked.*
      ) INSERT INTO notification(business_id,barber_id,message,href)
      SELECT $1,barber_id,'Próxima cita · '||to_char(starts_at AT TIME ZONE 'America/Santo_Domingo','HH24:MI'),
      '/admin/agenda?date='||to_char(starts_at AT TIME ZONE 'America/Santo_Domingo','YYYY-MM-DD') FROM updated`,
      [actor.business_id,actor.role==='owner'?null:actor.barber_id],tx);
    return rows<Notification>(`SELECT n.id,n.message,n.href,n.created_at,nr.account_id IS NULL unread FROM notification n
      LEFT JOIN notification_read nr ON nr.notification_id=n.id AND nr.account_id=$3
      WHERE n.business_id=$1 AND ($2::uuid IS NULL OR n.barber_id=$2) ORDER BY n.created_at DESC LIMIT 80`,
      [actor.business_id,actor.role==='owner'?null:actor.barber_id,actor.id],tx);
  });
}
export async function dailyNumbers(id:number,barberId:string|null,from=day(),to=addDays(from,1)){
  return rows<{status:string;quantity:number}>(`SELECT a.status,count(*)::int quantity FROM appointment a JOIN calendar_entry c ON c.id=a.id
    WHERE c.business_id=$1 AND ($2::uuid IS NULL OR c.barber_id=$2) AND c.starts_at >= $3 AND c.starts_at < $4 GROUP BY a.status`,
    [id,barberId,dateAt(from),dateAt(to)]);
}
