import { Shop } from '@/components/shop';
import { PublicHeader,PublicFooter } from '@/components/public-shell';
import { business,products } from '@/lib/catalog';
export const dynamic='force-dynamic';
export const metadata={title:'Tienda'};
export default async function Page() {
  const info=await business();
  const items=await products(info.id);
  return <><PublicHeader info={info}/><main className="wrap section" id="contenido"><p className="eyebrow">RECOGIDA EN EL LOCAL</p><h1>Tienda</h1>
  {info.demo&&<p className="feedback">Catálogo de demostración.</p>}
  <Shop catalog={items} phone={info.whatsapp}/></main><PublicFooter info={info}/></>;
}
