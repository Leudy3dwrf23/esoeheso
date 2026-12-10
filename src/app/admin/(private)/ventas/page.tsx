import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChevronLeft, ReceiptText, Wallet } from 'lucide-react';
import { appointmentCharge, clients, hasOpenCash, orders, sales } from '@/lib/admin-queries';
import { products,services } from '@/lib/catalog';
import { cashHistory } from '@/lib/commerce';
import { appointmentAgendaHref } from '@/lib/agenda-links';
import { localTime,longDate,money } from '@/lib/domain';
import { pageActor } from '@/lib/page-auth';
import { uuid } from '@/lib/validation';
import { AdminAction,EditForm } from '@/components/admin-forms';
import { Pos } from '@/components/pos';
import './checkout.css';
export const metadata={title:'Ventas'};
const orderLabels:Record<string,string>={pending:'Pendiente',ready:'Listo',collected:'Recogido',cancelled:'Cancelado'};

async function AppointmentCheckout({businessId,id}: {businessId:number; id:string}) {
  const appointment=uuid.safeParse(id).success ? await appointmentCharge(businessId,id) : null;
  if (appointment?.sale_id) redirect('/admin/ventas/'+appointment.sale_id);

  return <div className="checkout-layout" id="nueva">
    <Link className="checkout-back text-link" href={appointment ? appointmentAgendaHref(appointment.id,appointment.starts_at) : '/admin'}>
      <ChevronLeft size={17} aria-hidden="true"/> Volver a la agenda
    </Link>
    <h1>Cobrar cita</h1>
    {appointment ? <AppointmentPayment businessId={businessId} appointment={appointment}/>
      : <p className="feedback">No encontramos una cita completada para cobrar. Revisa su estado en la agenda.</p>}
  </div>;
}

async function AppointmentPayment({businessId,appointment}: {
  businessId:number; appointment:NonNullable<Awaited<ReturnType<typeof appointmentCharge>>>;
}) {
  const opened=await hasOpenCash(businessId);
  const [catalog,items]=opened ? await Promise.all([services(businessId),products(businessId)]) : [[],[]];
  return <section className="admin-card appointment-checkout" aria-labelledby="checkout-client">
    <header className="checkout-client">
      <div>
        <h2 id="checkout-client">{appointment.client}</h2>
        {appointment.services && <p>{appointment.services}</p>}
      </div>
      <small className="muted">{appointment.code}</small>
    </header>
    {opened ? <Pos key={appointment.id} catalog={catalog.filter(s=>!s.addon)} products={items.filter(s=>s.stock>0)}
      clients={[]} source={{id:appointment.id,label:appointment.code,total:appointment.total,kind:'appointment'}}/>
      : <>
        <div className="checkout-total"><span>Total de la cita</span><strong>{money(appointment.total)}</strong></div>
        <h3>Caja cerrada</h3>
        <p className="muted">Ingresa el efectivo inicial para abrir la caja y seguir con este cobro.</p>
        <EditForm action="cash-open" label="Abrir caja" message="Caja abierta." fields={[
          {name:'amount',label:'Fondo inicial (RD$)',type:'money',min:0,value:0,required:true},
        ]}/>
      </>}
  </section>;
}

export default async function Page({searchParams}:{searchParams:Promise<{cita?:string;pedido?:string}>}){
  const actor=await pageActor(true);
  const {cita,pedido}=await searchParams;
  const bid=actor.business_id;
  if (cita) return <AppointmentCheckout businessId={bid} id={cita}/>;
  const [catalog,items,customers,history,pickups,cash]=await Promise.all([
    services(bid),products(bid),clients(bid),sales(bid),orders(bid),cashHistory(bid),
  ]);
  const order=pickups.find(p=>p.id===pedido&&['pending','ready'].includes(p.status));
  const source=order?{id:order.id,label:'Pedido '+order.code,total:Number(order.total),kind:'order' as const}:undefined;
  const opened=cash[0]&&!cash[0].closed_at?cash[0]:null;
  return <>
    <div className="admin-heading"><h1>Ventas y caja</h1><Link className="button" href="#nueva"><ReceiptText size={19}/> Nueva venta</Link></div>
    <div className="dash-grid">
      <section className="admin-card" id="nueva"><h2>Punto de venta</h2>
        {pedido&&!source?<p className="feedback">No encontramos un pedido pendiente de cobro. <Link className="text-link" href="/admin/ventas#nueva">Volver a ventas</Link></p>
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
