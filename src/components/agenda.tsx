import Link from 'next/link';
import { CalendarClock, Clock3, LockKeyhole, Phone } from 'lucide-react';
import { type Appointment } from '@/lib/booking';
import { day,localTime,longDate,money,statuses,transitions } from '@/lib/domain';
import { RescheduleForm } from './booking-form';
import { AdminAction } from './admin-forms';

const nextLabel={pending:'Dejar pendiente',confirmed:'Confirmar',arrived:'Marcar llegada',in_progress:'Iniciar servicio',
  completed:'Finalizar servicio',cancelled:'Cancelar',no_show:'Marcar ausencia'};
export function AgendaItem({item,owner,maxDays}:{item:Appointment;owner:boolean;maxDays:number}) {
  return <article className="agenda-item">
    <div className="agenda-time"><Clock3 size={15}/><strong>{localTime(item.starts_at)}</strong><small>{localTime(item.ends_at)}</small></div>
    <div className="agenda-details">
      <h3>{item.kind==='block'?<><LockKeyhole size={16}/> {item.reason}</>:owner&&item.client_id?<Link href={'/admin/clientes/'+item.client_id}>{item.client}</Link>:item.client}</h3>
      <p>{item.kind==='block'?item.barber:item.lines+' · '+item.barber}</p>
      {item.phone&&<a className="text-link phone" href={'tel:+'+item.phone}><Phone size={14}/> +{item.phone}</a>}
      {item.status&&<div className="appointment-tags"><span className={'tag '+item.status}>{statuses[item.status]}</span>{owner&&<span className="muted">{money(item.total)}</span>}</div>}
      {item.status&&transitions[item.status].length>0&&<div className="actions">
        {transitions[item.status].map(status=><AdminAction key={status} action="appointment" data={{id:item.id,operation:'status',status}} label={nextLabel[status]}
          style={['cancelled','no_show'].includes(status)?'outline danger':'outline'}
          confirm={['cancelled','no_show'].includes(status)?nextLabel[status]+' para esta cita. ¿Continuar?':undefined}/>)}
      </div>}
      {(item.status==='confirmed'||item.status==='pending')&&<details className="inline-details"><summary>Reprogramar</summary><RescheduleForm id={item.id} maxDays={maxDays}/></details>}
      {owner&&item.status==='completed'&&(item.sale_id?<Link className="text-link" href={'/admin/ventas/'+item.sale_id}>Ver comprobante</Link>:<Link className="button small" href={'/admin/ventas?cita='+item.id+'#nueva'}>Registrar cobro</Link>)}
      {item.kind==='block'&&<AdminAction action="unblock" label="Quitar bloqueo" data={{id:item.id}} confirm="¿Quieres volver a habilitar este horario?"/>}
    </div>
  </article>;
}
export function Upcoming({item}:{item?:Appointment}) {
  return <article className="upcoming admin-card">
    <div className="upcoming-heading"><CalendarClock size={23}/><span>Próxima cita</span></div>
    {item?<><div className="upcoming-time">{localTime(item.starts_at)}</div><h2>{item.client}</h2><p>{item.lines} · {item.barber}</p>
    <div className="actions"><span className={'tag '+item.status}>{item.status?statuses[item.status]:''}</span><Link href={'/admin/agenda?date='+day(item.starts_at)}>Ver cita del {longDate(item.starts_at)}</Link></div></>:<><h2>Agenda al día</h2><p>No tienes citas próximas programadas.</p><Link className="text-link" href="/admin/agenda#nueva">Crear cita</Link></>}
  </article>;
}
