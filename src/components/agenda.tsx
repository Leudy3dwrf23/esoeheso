import Link from 'next/link';
import { Clock3, LockKeyhole, Phone } from 'lucide-react';
import type { Appointment } from '@/lib/booking';
import { localTime, money, statuses, transitions, type Status } from '@/lib/domain';
import { RescheduleForm } from './booking-form';
import { AdminAction } from './admin-forms';
import { AppointmentDetails } from './appointment-details';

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

type AgendaProps = { item: Appointment; owner: boolean; maxDays: number };

function PaymentLink({ item }: { item: Appointment }) {
  return item.sale_id
    ? <Link className="text-link appointment-payment-link" href={'/admin/ventas/' + item.sale_id}>Ver comprobante</Link>
    : <Link className="button small appointment-payment-link" href={'/admin/ventas?cita=' + item.id}>Registrar cobro</Link>;
}

function EntryControls({ item, owner, maxDays, quickStatus, paymentOutside }: AgendaProps & {
  quickStatus?: Status; paymentOutside?: boolean;
}) {
  const otherStatuses = item.status ? transitions[item.status].filter(status => status !== quickStatus) : [];
  return <>
    {item.phone && <a className="text-link phone" href={'tel:+' + item.phone}><Phone size={14} aria-hidden="true"/> Llamar al +{item.phone}</a>}
    {owner && item.status && <p className="muted">{money(item.total)}</p>}
    {otherStatuses.length > 0 && <div className="actions">
      {otherStatuses.map(status => <StatusAction key={status} id={item.id} status={status}/>)}
    </div>}
    {(item.status === 'confirmed' || item.status === 'pending') && <details className="inline-details">
      <summary>Reprogramar</summary><RescheduleForm id={item.id} maxDays={maxDays}/>
    </details>}
    {owner && item.status === 'completed' && !paymentOutside && <PaymentLink item={item}/>}
    {item.kind === 'block' && <AdminAction action="unblock" label="Quitar bloqueo" data={{ id: item.id }} confirm="¿Quieres volver a habilitar este horario?"/>}
  </>;
}

export function WorkdayEntry({ item, owner, maxDays, priority }: AgendaProps & { priority?: string }) {
  const isBlock = item.kind === 'block';
  const quickStatus = item.status ? transitions[item.status].find(status => status !== 'cancelled' && status !== 'no_show') : undefined;
  const showPayment = owner && item.status === 'completed';
  const action = quickStatus ? <StatusAction id={item.id} status={quickStatus} primary/> : showPayment ? <PaymentLink item={item}/> : undefined;
  return <article className="workday-entry" id={isBlock ? undefined : 'cita-'+item.id} aria-labelledby={'nombre-' + item.id} data-priority={!!priority}>
    {priority && <p className="workday-entry-next">{priority}</p>}
    <div className="workday-entry-head">
      <div className="workday-entry-time">
        <time dateTime={item.starts_at.toISOString()}>{localTime(item.starts_at)}</time>
        <small>Hasta {localTime(item.ends_at)}</small>
      </div>
      <div className="workday-entry-title">
        <h2 id={'nombre-' + item.id}>{isBlock ? item.reason : item.client}</h2>
        {item.lines && <p>{item.lines}</p>}
        <p>{item.barber}</p>
      </div>
      <span className={'tag ' + (item.status ?? '')} role="status">{item.status ? statuses[item.status] : 'Bloqueado'}</span>
    </div>
    <AppointmentDetails action={action}>
      {owner && item.client_id && <Link className="text-link" href={'/admin/clientes/' + item.client_id}>Ficha del cliente</Link>}
      <EntryControls item={item} owner={owner} maxDays={maxDays} quickStatus={quickStatus} paymentOutside={showPayment}/>
    </AppointmentDetails>
  </article>;
}

export function AgendaItem({ item, owner, maxDays }: AgendaProps) {
  const label = item.kind === 'block' ? item.reason : item.client;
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
