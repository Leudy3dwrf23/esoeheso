import Link from 'next/link';
import { notFound } from 'next/navigation';
import { saleDetails,sales } from '@/lib/admin-queries';
import { business } from '@/lib/catalog';
import { localTime,longDate,methods,money } from '@/lib/domain';
import { pageActor } from '@/lib/page-auth';
import { uuid } from '@/lib/validation';
import { EditForm,Print } from '@/components/admin-forms';
export const metadata={title:'Comprobante interno'};
export default async function Page({params}:{params:Promise<{id:string}>}){
  const actor=await pageActor(true);
  const {id}=await params;
  if(!uuid.safeParse(id).success) notFound();
  const [matches,info]=await Promise.all([sales(actor.business_id,undefined,id),business(actor.business_id)]);
  const sale=matches[0];
  if(!sale) notFound();
  const [lines,payments]=await saleDetails(id);
  return <>
    <Link className="text-link no-print" href="/admin/ventas">Volver a ventas</Link>
    <div className="receipt printable">
      <p className="eyebrow">{info.name}</p><h1>Comprobante interno</h1><p>{sale.code} · {longDate(sale.created_at)} {localTime(sale.created_at)}</p>
      {sale.client&&<p>Cliente {sale.client}</p>}{sale.void_at&&<p className="feedback">Anulada · {sale.void_reason}</p>}
      <dl>{lines.map((x,i)=><div key={i}><dt>{x.quantity} × {x.name}</dt><dd>{money(x.quantity*x.price)}</dd></div>)}
        {sale.discount>0&&<div><dt>Descuento</dt><dd>{money(-sale.discount)}</dd></div>}
        <div><dt>Total</dt><dd>{money(sale.total)}</dd></div>
        {payments.map(p=><div key={p.method}><dt>{methods[p.method]}</dt><dd>{money(p.amount)}</dd></div>)}
      </dl><p className="muted">Documento interno sin valor fiscal.</p><Print/>
    </div>
    {!sale.void_at&&<section className="admin-card no-print"><h2>Anulación y devolución total</h2><p>Registra el motivo. Se devuelven las unidades al inventario y se registra la reversión en la caja abierta.</p>
      <EditForm action="void-sale" base={{id}} label="Registrar anulación" message="Venta anulada." fields={[{name:'reason',label:'Motivo de la devolución o anulación',required:true}]}/>
    </section>}
  </>;
}
