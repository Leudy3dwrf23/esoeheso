import Link from 'next/link';
import { CalendarClock, ChevronDown, Clock3, LockKeyhole, Phone } from 'lucide-react';
import type { Appointment } from '@/lib/booking';
import { day, localTime, longDate, money, statuses, transitions, type Status } from '@/lib/domain';
import { RescheduleForm } from './booking-form';
import { AdminAction } from './admin-forms';

const nextLabel = {
  pending: 'Dejar pendiente', confirmed: 'Confirmar', arrived: 'Marcar llegada', in_progress: 'Iniciar servicio',
  completed: 'Finalizar servicio', cancelled: 'Cancelar', no_show: 'Marcar ausencia',
};

function StatusAction({ id, status, primary = false }: { id: string; status: Status; primary?: boolean }) {
  const confirm = status === 'cancelled' || status === 'no_show';
  return <AdminAction action="appointment" data={{ id, operation: 'status', status }} label={nextLabel[status]}
    style={confirm ? 'outline danger' : primary ? '' : 'outline'}
    confirm={confirm ? nextLabel[status] + ' para esta cita. ¿Continuar?' : undefined}/>;
}

type AgendaProps = { item: Appointment; owner: boolean; maxDays: number; compact?: boolean };

function EntryControls({ item, owner, maxDays }: AgendaProps) {
  return <>
    {item.phone && <a className="text-link phone" href={'tel:+' + item.phone}><Phone size={14}/> +{item.phone}</a>}
    {owner && item.status && <p className="muted">{money(item.total)}</p>}
    {item.status && transitions[item.status].length > 0 && <div className="actions">
      {transitions[item.status].map(status => <StatusAction key={status} id={item.id} status={status}/>)}
    </div>}
    {(item.status === 'confirmed' || item.status === 'pending') && <details className="inline-details">
      <summary>Reprogramar</summary><RescheduleForm id={item.id} maxDays={maxDays}/>
    </details>}
    {owner && item.status === 'completed' && (item.sale_id
      ? <Link className="text-link" href={'/admin/ventas/' + item.sale_id}>Ver comprobante</Link>
      : <Link className="button small" href={'/admin/ventas?cita=' + item.id + '#nueva'}>Registrar cobro</Link>)}
    {item.kind === 'block' && <AdminAction action="unblock" label="Quitar bloqueo" data={{ id: item.id }} confirm="¿Quieres volver a habilitar este horario?"/>}
  </>;
}

export function AgendaItem({ item, owner, maxDays, compact = false }: AgendaProps) {
  const label = item.kind === 'block' ? item.reason : item.client;
  if (compact) {
    return <details className="workday-entry">
      <summary>
        <time dateTime={item.starts_at.toISOString()}>{localTime(item.starts_at)}</time>
        <span className="workday-entry-title"><strong>{label}</strong><small>{item.kind === 'block' ? 'Horario bloqueado' : item.lines} · {item.barber}</small></span>
        {item.status && <span className={'tag ' + item.status}>{statuses[item.status]}</span>}
        <ChevronDown size={16} aria-hidden="true"/>
      </summary>
      <div className="agenda-details workday-entry-body">
        <p>{localTime(item.starts_at)} – {localTime(item.ends_at)}</p>
        {owner && item.client_id && <Link className="text-link" href={'/admin/clientes/' + item.client_id}>Ficha del cliente</Link>}
        <EntryControls item={item} owner={owner} maxDays={maxDays}/>
      </div>
    </details>;
  }

  return <article className="agenda-item" id={item.kind === 'appointment' ? 'cita-' + item.id : undefined}>
    <div className="agenda-time"><Clock3 size={15}/><strong>{localTime(item.starts_at)}</strong><small>{localTime(item.ends_at)}</small></div>
    <div className="agenda-details">
      <h3>{item.kind === 'block' ? <><LockKeyhole size={16}/> {label}</> : owner && item.client_id
        ? <Link href={'/admin/clientes/' + item.client_id}>{label}</Link> : label}</h3>
      <p>{item.kind === 'block' ? item.barber : item.lines + ' · ' + item.barber}</p>
      {item.status && <span className={'tag ' + item.status}>{statuses[item.status]}</span>}
      <EntryControls item={item} owner={owner} maxDays={maxDays}/>
    </div>
  </article>;
}

export function Upcoming({ item, today }: { item?: Appointment; today: string }) {
  if (!item || !item.status) {
    return <section className="workday-next workday-next-empty">
      <CalendarClock size={24} aria-hidden="true"/><div><h2>Sin citas próximas</h2><p>No hay citas activas en los próximos 31 días.</p></div>
    </section>;
  }
  const appointmentDay = day(item.starts_at);
  const isToday = appointmentDay === today;
  const nextStatus = isToday ? transitions[item.status][0] : undefined;
  return <section className="workday-next" aria-label={item.status === 'in_progress' ? 'Cita en servicio' : 'Próxima cita'}>
    <div className="workday-next-time">
      <span><CalendarClock size={16}/>{item.status === 'in_progress' ? 'En servicio' : 'Próxima cita'}</span>
      <time dateTime={item.starts_at.toISOString()}>{localTime(item.starts_at)}</time>
      <small>{isToday ? 'Hoy' : longDate(item.starts_at)}</small>
    </div>
    <div className="workday-next-person">
      <h2>{item.client}</h2><p>{item.lines} · {item.barber}</p>
      <span className={'tag ' + item.status}>{statuses[item.status]}</span>
    </div>
    <div className="workday-next-actions">
      {nextStatus && <StatusAction id={item.id} status={nextStatus} primary/>}
      <Link className="text-link" href={'/admin/agenda?date=' + appointmentDay + '#cita-' + item.id}>Ver en agenda</Link>
    </div>
  </section>;
}
