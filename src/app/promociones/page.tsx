import Link from 'next/link';
import { PublicFooter,PublicHeader } from '@/components/public-shell';
import { business,promotions } from '@/lib/catalog';
import { dateAt,day,longDate,money } from '@/lib/domain';

export const dynamic='force-dynamic';
export const metadata={title:'Promociones'};
export default async function Page() {
  const info=await business();
  const list=await promotions(info.id);
  const today=day();
  return <><PublicHeader info={info}/><main className="wrap section" id="contenido">
    <h1>Promociones</h1>
    {info.demo&&<p className="feedback">Promociones de demostración.</p>}
    {list.length?<div className="product-grid">
      {list.map(p=><article key={p.id} className="product"><div>
        <p className="eyebrow">{p.starts_on>today?'PRÓXIMAMENTE':p.kind==='loyalty'?'FIDELIZACIÓN':'OFERTA'}</p><h2>{p.title}</h2>
        <p>{p.description}</p>
        <strong>{p.kind==='percent'?p.amount+' % de descuento':p.kind==='package'?money(p.amount)+' el paquete':money(p.amount)+' de descuento'}</strong>
        <p>{longDate(dateAt(p.starts_on))} – {longDate(dateAt(p.ends_on))}</p>
        <Link className="text-link" href={'/promocion/'+p.id}>Ver condiciones</Link>
      </div></article>)}
    </div>:<p className="muted">No hay promociones publicadas.</p>}
  </main><PublicFooter info={info}/></>;
}
