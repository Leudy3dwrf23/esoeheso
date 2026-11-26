import Link from 'next/link';
import { Search,UserRoundPlus } from 'lucide-react';
import { clients } from '@/lib/admin-queries';
import { pageActor } from '@/lib/page-auth';
import { money } from '@/lib/domain';
import { EditForm } from '@/components/admin-forms';
import { clientFields } from '@/components/client-fields';
export const metadata={title:'Clientes'};
export default async function Page({searchParams}:{searchParams:Promise<{q?:string}>}){
  const actor=await pageActor(true);
  const {q=''}=await searchParams;
  const search=typeof q==='string'?q.trim().slice(0,100):'';
  const list=await clients(actor.business_id,search);
  return <><div className="admin-heading"><h1>Clientes</h1><Link className="button" href="#nuevo"><UserRoundPlus size={18}/> Nuevo cliente</Link></div>
    <section className="admin-card"><form className="filter-row" role="search"><label>Buscar por nombre o teléfono<input name="q" defaultValue={search} maxLength={100}/></label><button className="button outline"><Search size={17}/> Buscar</button></form>
    {list.length?<div className="admin-list">{list.map(c=><article key={c.id}>
      <div><Link className="text-link" href={'/admin/clientes/'+c.id}>{c.name}</Link><p>+{c.phone} · {c.visits} {c.visits===1?'visita':'visitas'}</p></div>
      <strong>{money(c.spent)}</strong></article>)}</div>:<p className="muted">No se encontraron clientes.</p>}</section>
    <section id="nuevo" className="admin-card"><h2>Nuevo cliente</h2><EditForm action="client" reset fields={clientFields()} label="Crear cliente"/></section></>;
}
