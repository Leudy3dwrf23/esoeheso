import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { clients,clientVisits,sales } from '@/lib/admin-queries';
import { pageActor } from '@/lib/page-auth';
import { business } from '@/lib/catalog';
import { longDate,localTime,money,statuses,type Status } from '@/lib/domain';
import { uuid } from '@/lib/validation';
import { EditForm } from '@/components/admin-forms';
import { clientFields } from '@/components/client-fields';
export const metadata={title:'Ficha de cliente'};
export default async function Page({params}:{params:Promise<{id:string}>}){
  const actor=await pageActor(true);
  const {id}=await params;
  if(!uuid.safeParse(id).success) notFound();
  const [found,visits,purchases,info]=await Promise.all([clients(actor.business_id,'',id),clientVisits(actor.business_id,id),sales(actor.business_id,id),business(actor.business_id)]);
  const client=found[0];
  if(!client) notFound();
  return <>
    <Link className="text-link" href="/admin/clientes">Volver a clientes</Link>
    <div className="admin-heading">{client.image&&<Image src={client.image} unoptimized alt="" width={64} height={64} className="thumb"/>}<h1>{client.name}</h1><a className="text-link" href={'tel:+'+client.phone}>+{client.phone}</a></div>
    <section className="admin-card stat-grid"><div><small>Visitas completadas</small><strong>{client.visits}</strong></div>
      <div><small>Total gastado</small><strong>{money(client.spent)}</strong></div><div><small>Primera visita</small><strong>{client.first?longDate(client.first):'Pendiente'}</strong></div>
      <div><small>Última visita</small><strong>{client.last?longDate(client.last):'Pendiente'}</strong></div><div><small>Servicio favorito</small><strong>{client.favorite??'Por determinar'}</strong></div>
      {info.loyalty_visits>0&&<div><small>Fidelización</small><strong>{client.visits>=info.loyalty_visits?'Beneficio disponible':client.visits+' / '+info.loyalty_visits}</strong><span>{info.loyalty_reward}</span></div>}
    </section>
    <section className="admin-card"><h2>Datos del cliente</h2><EditForm action="client" base={{id}} fields={clientFields(client)}/></section>
    <div className="dash-grid">
      <section className="admin-card"><h2>Historial de citas</h2><div className="admin-list">{visits.map(v=><article key={v.code}><div><strong>{v.services}</strong><p>{longDate(v.starts_at)} · {localTime(v.starts_at)} · {v.barber}</p><small>{v.code}</small></div><span className="tag">{statuses[v.status as Status]}</span></article>)}</div>{!visits.length&&<p className="muted">Sin citas registradas.</p>}</section>
      <section className="admin-card"><h2>Historial de compras</h2><div className="admin-list">{purchases.map(p=><article key={p.id}><div><Link className="text-link" href={'/admin/ventas/'+p.id}>{p.code}</Link><p>{p.lines}</p>{p.void_at&&<span className="tag">Anulada</span>}</div><strong>{money(p.total)}</strong></article>)}</div>{!purchases.length&&<p className="muted">Sin compras registradas.</p>}</section>
    </div>
  </>;
}
