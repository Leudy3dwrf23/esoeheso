import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { saleDetails,sales } from '@/lib/admin-queries';
import { appointmentAgendaHref } from '@/lib/agenda-links';
import { business } from '@/lib/catalog';
import { localTime,longDate,methods,money } from '@/lib/domain';
import { pageActor } from '@/lib/page-auth';
import { uuid } from '@/lib/validation';
import { EditForm,Print } from '@/components/admin-forms';
import '../checkout.css';
export const metadata={title:'Comprobante interno'};
export default async function Page({params}:{params:Promise<{id:string}>}){
  const actor=await pageActor(true);
  const {id}=await params;
  if(!uuid.safeParse(id).success) notFound();
  const [matches,info]=await Promise.all([sales(actor.business_id,undefined,id),business(actor.business_id)]);
  const sale=matches[0];
  if(!sale) notFound();
  const [lines,payments]=await saleDetails(id);
  const fromAppointment=!!(sale.appointment_id&&sale.appointment_at);
  const backHref=sale.appointment_id&&sale.appointment_at ? appointmentAgendaHref(sale.appointment_id,sale.appointment_at) : '/admin/ventas';
  return <div className="checkout-layout">
    <Link className="checkout-back text-link no-print" href={backHref}>
      <ChevronLeft size={17} aria-hidden="true"/> {fromAppointment?'Volver a la agenda':'Volver a ventas'}
    </Link>
    <article className="receipt printable sale-receipt" aria-labelledby="receipt-title">
      <header>
        <p translate="no">{info.name}</p>
        <h1 id="receipt-title">Comprobante interno</h1>
        <p className="receipt-meta"><strong>{sale.code}</strong><time dateTime={sale.created_at.toISOString()}>{longDate(sale.created_at)} · {localTime(sale.created_at)}</time></p>
      </header>
      <div className="checkout-total">
        <div>
          <span className={'tag '+(sale.void_at?'cancelled':'completed')}>{sale.void_at?'Venta anulada':'Cobro registrado'}</span>
          <span>{sale.void_at?'Total original':'Total cobrado'}</span>
        </div>
        <strong>{money(sale.total)}</strong>
      </div>
      {sale.client&&<p className="receipt-client"><span>Cliente</span><strong>{sale.client}</strong></p>}
      {sale.void_at&&<p className="feedback">Motivo de la anulación. {sale.void_reason}</p>}
      <section><h2>Detalle del cobro</h2>
        <dl>{lines.map((line,i)=><div key={i}><dt>{line.quantity>1&&line.quantity+' × '}{line.name}</dt><dd>{money(line.quantity*line.price)}</dd></div>)}
          {sale.discount>0&&<div><dt>Descuento</dt><dd>{money(-sale.discount)}</dd></div>}
        </dl>
      </section>
      <section><h2>Forma de pago</h2>
        <dl>{payments.map(payment=><div key={payment.method}><dt>{methods[payment.method]}</dt><dd>{money(payment.amount)}</dd></div>)}</dl>
      </section>
      <footer><p className="muted">Documento interno sin valor fiscal.</p><Print/></footer>
    </article>
    {!sale.void_at&&<details className="admin-card no-print receipt-void">
      <summary>Anular venta y registrar devolución</summary>
      <p>Se devuelve el inventario y se registra la reversión en la caja abierta.</p>
      <EditForm action="void-sale" base={{id}} label="Registrar anulación" message="Venta anulada."
        confirm="¿Anular el cobro completo y registrar la devolución?" fields={[{name:'reason',label:'Motivo de la devolución o anulación',required:true}]}/>
    </details>}
  </div>;
}
