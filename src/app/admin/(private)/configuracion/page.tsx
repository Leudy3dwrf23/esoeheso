import Image from 'next/image';
import Link from 'next/link';
import { pageActor } from '@/lib/page-auth';
import { barbers,business,gallery,hours,services,type Barber,type Hours,type Service } from '@/lib/catalog';
import { rows } from '@/lib/db';
import { WEEKDAYS } from '@/lib/domain';
import { AdminAction,EditForm,type Field } from '@/components/admin-forms';
export const metadata={title:'Configuración'};
const days=WEEKDAYS.map((label,value)=>({label,value}));

function serviceFields(team:Barber[],catalog:Service[],s?:Service):Field[] {
  return [
    {name:'name',label:'Nombre',required:true,value:s?.name},
    {name:'category',label:'Categoría',value:s?.category},
    {name:'description',label:'Descripción',type:'textarea',value:s?.description},
    {name:'price',label:'Precio en RD$',type:'money',min:0,required:true,value:s?.price},
    {name:'minutes',label:'Duración en minutos',type:'number',min:5,max:720,required:true,value:s?.minutes??30},
    {name:'position',label:'Orden de publicación',type:'number',min:0,max:999,required:true,value:s?.position??0},
    {name:'image',label:'Fotografía',type:'image',value:s?.image},
    {name:'active',label:'Publicado',type:'checkbox',value:s?.active??true},
    {name:'addon',label:'Es un adicional',type:'checkbox',value:s?.addon??false},
    {name:'barbers',label:'Barberos habilitados',type:'multi',options:team.map(b=>({value:b.id,label:b.name})),value:s?.barbers??(team.length===1?[team[0].id]:[])},
    {name:'addons',label:'Adicionales compatibles',type:'multi',options:catalog.filter(x=>x.addon&&x.id!==s?.id).map(x=>({value:x.id,label:x.name})),value:s?.addons},
    {name:'incompatible',label:'Servicios incompatibles',type:'multi',options:catalog.filter(x=>!x.addon&&x.id!==s?.id).map(x=>({value:x.id,label:x.name})),value:s?.incompatible},
  ];
}
function barberFields(b?:Barber):Field[] {
  return [{name:'name',label:'Nombre',required:true,value:b?.name},{name:'specialty',label:'Especialidades',value:b?.specialty},
    {name:'image',label:'Fotografía',type:'image',value:b?.image},{name:'active',label:'Disponible',type:'checkbox',value:b?.active??true}];
}
function hourFields(team:Barber[],h?:Hours):Field[] {
  return [
    {name:'barberId',label:'Barbero o horario general',type:'select',value:h?.barber_id,options:team.map(t=>({value:t.id,label:t.name}))},
    {name:'weekday',label:'Día',type:'select',required:true,value:h?.weekday??1,options:days},
    {name:'openMin',label:'Apertura',type:'time',required:true,value:h?.open_min??540},
    {name:'closeMin',label:'Cierre',type:'time',required:true,value:h?.close_min??1080},
  ];
}
function clock(min:number){return String(Math.floor(min/60)).padStart(2,'0')+':'+String(min%60).padStart(2,'0');}
export default async function Page(){
  const actor=await pageActor(true);
  const id=actor.business_id;
  const [info,team,catalog,schedule,photos,accounts]=await Promise.all([business(id),barbers(id,true),services(id,true),hours(id,true),gallery(id),
    rows<{id:string;name:string;email:string;active:boolean}>("SELECT id,name,email,active FROM account WHERE business_id=$1 AND role='barber' ORDER BY name",[id])]);
  const galleryFields=(g?:typeof photos[number]):Field[]=>[
    {name:'title',label:'Título de la foto',required:true,value:g?.title},
    {name:'category',label:'Categoría',required:true,value:g?.category},
    {name:'position',label:'Orden',type:'number',min:0,max:999,required:true,value:g?.position??0},
    {name:'image',label:'Fotografía',type:'image',required:true,value:g?.image},
  ];
  return <><h1>Configuración</h1><div className="chips">{[['negocio','Negocio'],['servicios','Servicios'],['barberos','Barberos'],['horario','Horarios'],['fotos','Galería']].map(([anchor,label])=><a key={anchor} href={'#'+anchor}>{label}</a>)}</div>
    <section className="admin-card" id="negocio"><h2>Negocio y sitio público</h2><EditForm action="business" fields={[
      {name:'name',label:'Nombre comercial',value:info.name,required:true},{name:'slogan',label:'Eslogan',value:info.slogan},
      {name:'description',label:'Descripción comercial',type:'textarea',value:info.description},
      {name:'address',label:'Dirección',value:info.address,required:true},{name:'mapsUrl',label:'Enlace de Google Maps (HTTPS)',value:info.maps_url,required:true},
      {name:'phone',label:'Teléfono',type:'tel',value:info.phone?'+'+info.phone:''},{name:'whatsapp',label:'WhatsApp',type:'tel',value:info.whatsapp?'+'+info.whatsapp:''},
      {name:'instagram',label:'Instagram (enlace HTTPS)',value:info.instagram},
      {name:'logo',label:'Logo',type:'image',value:info.logo},{name:'hero',label:'Fotografía principal',type:'image',value:info.hero},
      {name:'accent',label:'Color de acento',type:'color',value:info.accent},{name:'dark',label:'Color de fondo',type:'color',value:info.dark},
      {name:'policy',label:'Políticas de reservación y cancelación',type:'textarea',value:info.policy},
      {name:'faq',label:'Preguntas frecuentes (pregunta | respuesta, una por línea)',type:'faq',value:info.faq,placeholder:'¿Cómo reservo? | Desde la agenda en línea.'},
      {name:'preparation',label:'Preparación entre citas (min)',type:'number',min:0,max:60,required:true,value:info.preparation},
      {name:'minNotice',label:'Anticipación mínima (min)',type:'number',min:0,max:10080,required:true,value:info.min_notice},
      {name:'maxDays',label:'Máximo de días de anticipación',type:'number',min:1,max:365,required:true,value:info.max_days},
      {name:'loyaltyVisits',label:'Visitas requeridas para fidelización (0 desactiva)',type:'number',min:0,max:1000,required:true,value:info.loyalty_visits},
      {name:'loyaltyReward',label:'Descripción del beneficio',value:info.loyalty_reward},
      {name:'autoConfirm',label:'Confirmar citas web automáticamente',type:'checkbox',value:info.auto_confirm},
      {name:'demo',label:'Mostrar aviso de datos de demostración',type:'checkbox',value:info.demo},
    ]}/></section>
    <section className="admin-card" id="servicios"><h2>Servicios y adicionales</h2>
      <details><summary>Nuevo servicio</summary><EditForm action="service" fields={serviceFields(team,catalog)} label="Crear servicio" reset/></details>
      {catalog.map(s=><details key={s.id}><summary>{s.name} · {s.addon?'Adicional':'Servicio'} · {s.active?'Publicado':'Inactivo'}</summary><EditForm action="service" fields={serviceFields(team,catalog,s)} base={{id:s.id}}/></details>)}
    </section>
    <section className="admin-card" id="barberos"><h2>Barberos y permisos</h2>
      <details><summary>Nuevo barbero</summary><EditForm action="barber" fields={barberFields()} label="Crear barbero" reset/></details>
      {team.map(b=><details key={b.id}><summary>{b.name} · {b.active?'Activo':'Inactivo'}</summary><EditForm action="barber" fields={barberFields(b)} base={{id:b.id}}/><Link className="text-link" href={'/admin/agenda?barber='+b.id+'&view=month'}>Ver agenda e historial</Link></details>)}
      <p className="muted">Cada barbero puede consultar y gestionar su propia agenda. Ventas, finanzas, CRM y configuración requieren una cuenta de propietario.</p>
      <details><summary>Crear acceso de barbero</summary><EditForm action="barber-login" reset label="Crear acceso" fields={[
        {name:'barberId',label:'Barbero',type:'select',required:true,options:team.map(b=>({value:b.id,label:b.name}))},
        {name:'email',label:'Correo',type:'email',required:true},{name:'password',label:'Contraseña (mínimo 12 caracteres)',type:'password',required:true},
      ]}/></details>
      <div className="admin-list">{accounts.map(a=><article key={a.id}><div><strong>{a.name}</strong><p>{a.email} · {a.active?'Activo':'Inactivo'}</p></div>
        <AdminAction action="barber-access" data={{id:a.id,active:!a.active}} label={a.active?'Desactivar':'Activar'} confirm={a.active?'¿Desactivar este acceso y cerrar sus sesiones?':undefined}/></article>)}</div>
    </section>
    <section id="horario" className="admin-card"><h2>Horarios de trabajo</h2>
      <p>Agrega varios intervalos para separar el almuerzo y los descansos. Cuando un barbero tiene horario propio, se usan sus intervalos para toda la semana. Para vacaciones, crea un bloqueo en la agenda.</p>
      <details><summary>Añadir intervalo</summary><EditForm action="hours" fields={hourFields(team)} reset label="Crear intervalo"/></details>
      {schedule.map(h=><details key={h.id}><summary>{h.name??'General'} · {WEEKDAYS[h.weekday]} · {clock(h.open_min)} – {clock(h.close_min)}</summary>
        <EditForm action="hours" fields={hourFields(team,h)} base={{id:h.id}}/><AdminAction action="delete-hours" data={{id:h.id}} label="Eliminar intervalo" confirm="¿Eliminar este intervalo de trabajo?" style="outline danger"/>
      </details>)}
    </section>
    <section className="admin-card" id="fotos"><h2>Galería pública</h2>
      <details><summary>Publicar foto</summary><EditForm action="gallery" fields={galleryFields()} reset label="Publicar fotografía"/></details>
      {photos.map(p=><details key={p.id}><summary>{p.title} · {p.category}</summary><Image src={p.image} alt={p.title} width={160} height={120} className="preview-image" unoptimized/>
      <EditForm action="gallery" fields={galleryFields(p)} base={{id:p.id}}/><AdminAction action="delete-gallery" data={{id:p.id}} label="Retirar fotografía" confirm="¿Retirar esta foto de la galería?" style="outline danger"/></details>)}
    </section>
  </>;
}
