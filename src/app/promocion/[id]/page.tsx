import { notFound } from 'next/navigation';
import Link from 'next/link';
import { MessageCircle } from 'lucide-react';
import { business,promotions,services } from '@/lib/catalog';
import { money,whatsapp,WEEKDAYS } from '@/lib/domain';
import { PublicHeader,PublicFooter } from '@/components/public-shell';
import { uuid } from '@/lib/validation';
export const dynamic='force-dynamic';
export const metadata={title:'Promoción'};
export default async function Page({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  if(!uuid.safeParse(id).success) notFound();
  const info=await business();
  const [items,catalog]=await Promise.all([promotions(info.id),services(info.id)]);
  const item=items.find(p=>p.id===id);
  if(!item) notFound();
  const url=process.env.APP_ORIGIN?new URL('/promocion/'+id,process.env.APP_ORIGIN).href:'';
  const promoText=item.kind==='percent'?item.amount+' % de descuento':item.kind==='package'?'Precio del paquete '+money(item.amount):'Descuento de '+money(item.amount);
  return <><PublicHeader info={info}/><main className="wrap section narrow" id="contenido">
    <p className="eyebrow">PROMOCIÓN</p><h1>{item.title}</h1><p className="preline">{item.description}</p><strong>{promoText}</strong>
    <p>Del {item.starts_on} al {item.ends_on}{item.weekdays.length?' · '+item.weekdays.map(d=>WEEKDAYS[d]).join(', '):''}</p>
    {item.services.length>0&&<p>Aplica a {catalog.filter(s=>item.services.includes(s.id)).map(s=>s.name).join(', ')}.</p>}
    {item.kind==='loyalty'&&<p>Beneficio después de {info.loyalty_visits} visitas completadas. {info.loyalty_reward}</p>}
    <div className="actions">{item.kind==='loyalty'?<Link className="button" href="/reservar">Reservar y consultar el beneficio en el local</Link>:<Link className="button" href={'/reservar?promocion='+id}>Reservar con esta promoción</Link>}
    {url&&<a className="button outline" href={'https://wa.me/?text='+encodeURIComponent(item.title+' · '+url)} target="_blank" rel="noreferrer"><MessageCircle size={18}/> Compartir</a>}
    {info.whatsapp&&<a className="text-link" href={whatsapp(info.whatsapp,'Hola, me interesa la promoción '+item.title)} target="_blank" rel="noreferrer">Consultar por WhatsApp</a>}</div>
  </main><PublicFooter info={info}/></>;
}
