import Link from 'next/link';
import { Boxes } from 'lucide-react';
import { pageActor } from '@/lib/page-auth';
import { products,type Product } from '@/lib/catalog';
import { movements } from '@/lib/admin-queries';
import { localTime,longDate,money } from '@/lib/domain';
import { EditForm,type Field } from '@/components/admin-forms';

export const metadata={title:'Inventario'};
function fields(p?:Product):Field[]{
  return [
    {name:'name',label:'Nombre',required:true,value:p?.name},{name:'category',label:'Categoría',value:p?.category},
    {name:'description',label:'Descripción',type:'textarea',value:p?.description},
    {name:'cost',label:'Costo por unidad (RD$)',type:'money',min:0,required:true,value:p?.cost??0},
    {name:'price',label:'Precio de venta (RD$)',type:'money',min:0,required:true,value:p?.price??0},
    {name:'minimum',label:'Alerta de inventario mínimo',type:'number',min:0,max:10000,required:true,value:p?.minimum??0},
    {name:'image',label:'Fotografía',type:'image',value:p?.image},{name:'active',label:'Publicado',type:'checkbox',value:p?.active??true},
  ];
}
export default async function Page(){
  const user=await pageActor(true);
  const [items,history]=await Promise.all([products(user.business_id,true),movements(user.business_id)]);
  return <><div className="admin-heading"><h1>Inventario</h1><Link className="button" href="#nuevo"><Boxes size={18}/> Nuevo producto</Link></div>
    <section className="admin-card" id="nuevo"><h2>Nuevo producto</h2><EditForm action="product" label="Crear producto" fields={fields()} reset/></section>
    <section className="admin-card"><h2>Productos</h2>{!items.length&&<p className="muted">Sin productos registrados.</p>}
      {items.map(p=><details key={p.id}><summary>{p.name} · {p.stock} en stock · {money(p.price)}{p.stock<=p.minimum?' · Inventario bajo':''}{!p.active?' · Inactivo':''}</summary>
        <EditForm action="product" fields={fields(p)} base={{id:p.id}}/>
        <h3>Movimiento de inventario</h3><EditForm action="stock" base={{id:p.id}} reset label="Registrar movimiento" fields={[
          {name:'quantity',label:'Unidades (negativo para una salida)',type:'number',min:-10000,max:10000,required:true},
          {name:'reason',label:'Motivo de entrada, salida o ajuste',required:true},
        ]}/>
      </details>)}
    </section>
    <section className="admin-card"><h2>Movimientos recientes</h2><div className="admin-list">{history.map(m=><article key={m.id}>
      <div><strong>{m.name}</strong><p>{m.reason} · {longDate(m.created_at)} {localTime(m.created_at)}</p></div><strong>{m.quantity>0?'+':''}{m.quantity}</strong>
    </article>)}</div>{!history.length&&<p className="muted">No hay movimientos registrados.</p>}</section></>;
}
