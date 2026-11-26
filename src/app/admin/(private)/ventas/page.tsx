import Link from 'next/link';
import { ReceiptText, Wallet } from 'lucide-react';
import { clients,orders,sales } from '@/lib/admin-queries';
import { products,services } from '@/lib/catalog';
import { cashHistory } from '@/lib/commerce';
import { one } from '@/lib/db';
import { localTime,longDate,money } from '@/lib/domain';
import { pageActor } from '@/lib/page-auth';
import { uuid } from '@/lib/validation';
import { AdminAction,EditForm } from '@/components/admin-forms';
import { Pos } from '@/components/pos';
export const metadata={title:'Ventas'};
const orderLabels:Record<string,string>={pending:'Pendiente',ready:'Listo',collected:'Recogido',cancelled:'Cancelado'};
export default async function Page({searchParams}:{searchParams:Promise<{cita?:string;pedido?:string}>}){
  const actor=await pageActor(true);
  const {cita,pedido}=await searchParams;
  const bid=actor.business_id;
  const [catalog,items,customers,history,pickups,cash,appointment]=await Promise.all([
    services(bid),products(bid),clients(bid),sales(bid),orders(bid),cashHistory(bid),
    uuid.safeParse(cita).success?one<{id:string;label:string;total:number}>(`SELECT a.id,'Cita '||a.code||' · '||c.name label,
      ((SELECT sum(price) FROM appointment_line WHERE appointment_id=a.id)-a.discount)::int total
      FROM appointment a JOIN calendar_entry e ON e.id=a.id JOIN client c ON c.id=a.client_id
      WHERE a.id=$1 AND e.business_id=$2 AND a.status='completed' AND NOT EXISTS(SELECT 1 FROM sale s WHERE s.appointment_id=a.id AND s.void_at IS NULL)`,[cita,bid]):null,
  ]);
  const order=pickups.find(p=>p.id===pedido&&['pending','ready'].includes(p.status));
  const source=appointment?{...appointment,kind:'appointment' as const}:order?{id:order.id,label:'Pedido '+order.code,total:Number(order.total),kind:'order' as const}:undefined;
  const opened=cash[0]&&!cash[0].closed_at?cash[0]:null;
  return <>
    <div className="admin-heading"><h1>Ventas y caja</h1><Link className="button" href="#nueva"><ReceiptText size={19}/> Nueva venta</Link></div>
    <div className="dash-grid">
      <section className="admin-card" id="nueva"><h2>Punto de venta</h2>
        {(cita||pedido)&&!source?<p className="feedback">No encontramos una cita o un pedido pendiente de cobro. <Link className="text-link" href="/admin/ventas#nueva">Volver a ventas</Link></p>
        :opened?<Pos key={source?.id??'counter'} catalog={catalog.filter(s=>!s.addon)} products={items.filter(p=>p.stock>0)} clients={customers} source={source}/>
        :<><p>Abre una caja para registrar ventas y cobros.</p><Link href="#caja" className="text-link">Abrir caja</Link></>}
      </section>
      <section className="admin-card" id="caja"><h2><Wallet size={21}/> Caja</h2>
        {opened?<><p>Abierta · {longDate(opened.opened_at)} {localTime(opened.opened_at)}</p><p>Efectivo esperado <strong>{money(opened.expected??0)}</strong></p>
          <EditForm action="cash-close" label="Cerrar caja" message="Cierre de caja registrado." fields={[{name:'amount',label:'Efectivo contado (RD$)',type:'money',min:0,required:true}]}/>
        </>:<EditForm action="cash-open" label="Abrir caja" message="Caja abierta." fields={[{name:'amount',label:'Fondo inicial (RD$)',type:'money',min:0,value:0,required:true}]}/>}
        <h3>Cierres recientes</h3><div className="admin-list">{cash.filter(x=>x.closed_at).map(x=><article key={x.id}><div><strong>{longDate(x.closed_at!)} · {localTime(x.closed_at!)}</strong><p>Esperado {money(x.expected??0)} · Contado {money(x.counted??0)}</p></div><span>{money((x.counted??0)-Number(x.expected??0))}</span></article>)}</div>
        {!cash.some(x=>x.closed_at)&&<p className="muted">Sin cierres registrados.</p>}
      </section>
    </div>
    <section className="admin-card" id="pedidos"><h2>Pedidos para recoger</h2><div className="admin-list">{pickups.map(p=><article key={p.id}>
      <div><strong>{p.code} · {p.client}</strong><p>{p.lines}</p><p><a className="text-link" href={'tel:+'+p.phone}>+{p.phone}</a> · {longDate(p.created_at)}</p><span className="tag">{orderLabels[p.status]}</span>
      {['pending','ready'].includes(p.status)&&<div className="actions">
        {p.status==='pending'&&<AdminAction action="order-state" label="Marcar listo" data={{id:p.id,status:'ready'}}/>}
        <AdminAction action="order-state" label="Cancelar" style="outline danger" data={{id:p.id,status:'cancelled'}} confirm="¿Cancelar este pedido?"/>
        <Link href={'/admin/ventas?pedido='+p.id+'#nueva'} className="button small">Cobrar y entregar</Link>
      </div>}</div><strong>{money(p.total)}</strong>
    </article>)}</div>{!pickups.length&&<p className="muted">No hay pedidos.</p>}</section>
    <section className="admin-card"><h2>Historial de ventas</h2><div className="admin-list">{history.map(s=><article key={s.id}>
      <div><Link className="text-link" href={'/admin/ventas/'+s.id}>{s.code}</Link><p>{s.lines} · {s.payments}</p><p>{longDate(s.created_at)} {localTime(s.created_at)}{s.client?' · '+s.client:''}</p>{s.void_at&&<span className="tag cancelled">Anulada</span>}</div><strong>{money(s.total)}</strong>
    </article>)}</div>{!history.length&&<p className="muted">No hay ventas registradas.</p>}</section>
  </>;
}
