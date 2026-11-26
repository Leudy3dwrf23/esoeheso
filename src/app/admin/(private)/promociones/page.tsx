import Link from 'next/link';
import { Tag } from 'lucide-react';
import { pageActor } from '@/lib/page-auth';
import { business,promotions,services,type Promotion,type Service } from '@/lib/catalog';
import { addDays,day,WEEKDAYS } from '@/lib/domain';
import { EditForm,type Field } from '@/components/admin-forms';
export const metadata={title:'Promociones'};
const kinds=[{value:'percent',label:'Porcentaje'},{value:'fixed',label:'Descuento fijo'},{value:'package',label:'Paquete'},{value:'loyalty',label:'Fidelización'}];
function fields(catalog:Service[],p?:Promotion):Field[]{
  return [
    {name:'title',label:'Título',required:true,value:p?.title},{name:'kind',label:'Tipo',type:'select',required:true,value:p?.kind??'percent',options:kinds},
    {name:'description',label:'Descripción',type:'textarea',value:p?.description},
    {name:'amount',label:'Valor (porcentaje o importe en RD$)',type:'promotionAmount',value:p?(p.kind==='percent'?p.amount:p.amount/100):10,min:0,max:100000,required:true},
    {name:'startsOn',label:'Inicio',type:'date',value:p?.starts_on??day(),required:true},
    {name:'endsOn',label:'Vencimiento',type:'date',value:p?.ends_on??addDays(day(),30),required:true},
    {name:'weekdays',label:'Días válidos (vacío = todos)',type:'multi',options:WEEKDAYS.map((label,value)=>({label,value})),value:p?.weekdays},
    {name:'services',label:'Servicios requeridos',type:'multi',options:catalog.map(s=>({value:s.id,label:s.name})),value:p?.services},
    {name:'featured',label:'Destacar en el inicio',type:'checkbox',value:p?.featured??true},
    {name:'active',label:'Publicada',type:'checkbox',value:p?.active??true},
  ];
}
export default async function Page(){
  const actor=await pageActor(true);
  const id=actor.business_id;
  const [items,catalog,info]=await Promise.all([promotions(id,true),services(id,true),business(id)]);
  return <><div className="admin-heading"><h1>Promociones</h1><Link className="button" href="#nueva"><Tag size={18}/> Nueva promoción</Link></div>
    <section className="admin-card" id="nueva"><h2>Nueva promoción</h2>
      <EditForm action="promotion" fields={fields(catalog)} reset label="Crear promoción"/></section>
    <section className="admin-card"><h2>Promociones registradas</h2>{!items.length&&<p className="muted">No se han creado promociones.</p>}
      {items.map(p=><details key={p.id}><summary>{p.title} · {kinds.find(k=>k.value===p.kind)?.label}{!p.active?' · Inactiva':''}</summary>
        {p.active&&p.ends_on>=day()&&<Link className="text-link" href={'/promocion/'+p.id}>Ver enlace público</Link>}<EditForm action="promotion" fields={fields(catalog,p)} base={{id:p.id}}/>
      </details>)}
    </section>
    <section className="admin-card"><h2>Fidelización</h2><p>{info.loyalty_visits?info.loyalty_visits+' visitas completadas para acceder al beneficio.':'El beneficio por visitas está desactivado.'}</p>
      {info.loyalty_reward&&<p>{info.loyalty_reward}</p>}<Link className="text-link" href="/admin/configuracion#negocio">Configurar visitas y beneficio</Link></section>
  </>;
}
