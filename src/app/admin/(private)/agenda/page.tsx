import Link from 'next/link';
import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react';
import { agenda, availability } from '@/lib/booking';
import { barbers, business, promotions, services } from '@/lib/catalog';
import { period } from '@/lib/admin-queries';
import { newSlotHref } from '@/lib/agenda-links';
import { addDays, dateAt, day, localTime, longDate, statuses, WEEKDAYS, ZONE } from '@/lib/domain';
import { pageActor } from '@/lib/page-auth';
import { dateOnly } from '@/lib/validation';
import { BookingForm, type InitialSchedule } from '@/components/booking-form';
import { EditForm } from '@/components/admin-forms';
import { AgendaItem } from '@/components/agenda';
import './agenda.css';

export const metadata = {title:'Agenda'};
const views = [['day','Día'], ['week','Semana'], ['month','Mes']] as const;
const shortDate = new Intl.DateTimeFormat('es-DO', {timeZone:ZONE, day:'numeric', month:'short'});
const monthName = new Intl.DateTimeFormat('es-DO', {timeZone:ZONE, month:'long', year:'numeric'});

export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}) {
  const user = await pageActor();
  const owner = user.role === 'owner';
  const query = await searchParams;
  const today = day();
  const parsedDate = dateOnly.safeParse(query.date);
  const date = parsedDate.success ? parsedDate.data : today;
  const view = query.view === 'week' || query.view === 'month' ? query.view : 'day';
  const status = Object.keys(statuses).find(key => key === query.status) as keyof typeof statuses | undefined;
  const [info, allTeam, catalog] = await Promise.all([
    business(user.business_id), barbers(user.business_id,true), services(user.business_id),
  ]);
  const team = allTeam.filter(b => owner || b.id === user.barber_id);
  const barber = team.find(b => b.id === query.barber);
  const active = team.filter(b => b.active);
  function href(value:string, range = view, extra:Record<string,string> = {}) {
    const params = new URLSearchParams({date:value, view:range});
    if (barber) params.set('barber',barber.id);
    if (status) params.set('status',status);
    for (const [key,param] of Object.entries(extra)) params.set(key,param);
    return '/admin/agenda?' + params.toString();
  }

  if (query.accion === 'nueva' || query.accion === 'bloquear') {
    const creating = query.accion === 'nueva';
    const title = creating ? 'Nueva cita' : 'Bloquear horario';
    const bookingDate = date >= today && date <= addDays(today,info.max_days) ? date : today;
    const member = active.find(b => b.id === query.profesional);
    const service = catalog.find(s => !s.addon && s.id === query.servicio && member && s.barbers.includes(member.id));
    let schedule: InitialSchedule | undefined;
    if (creating && member && service && query.hora) {
      const {slots} = await availability(user.business_id,{barberId:member.id,serviceIds:[service.id],date:bookingDate},undefined,{manual:true});
      const selectedSlot = bookingDate === date ? slots.find(slot => slot === query.hora) : undefined;
      schedule = {barberId:member.id, date:bookingDate, slots, selectedSlot,
        notice:selectedSlot ? undefined : 'Ese horario ya no está disponible. Elige otra hora o fecha.'};
    }
    const offers = creating && owner ? await promotions(user.business_id) : [];
    return <div className="agenda-task">
      <Link className="text-link" href={href(date)}><ChevronLeft size={16}/> Volver a la agenda</Link>
      <h1>{title}</h1>
      <section className="admin-card">
        {creating ? <BookingForm key={[date, query.profesional, query.servicio, query.hora, barber?.id].join('/')}
          catalog={catalog} team={active} today={today} maxDays={info.max_days} offers={offers} admin
          defaultDate={bookingDate} defaultBarber={barber?.id} selected={service?.id} initialSchedule={schedule}/>
          : <EditForm action="block" reset label={title} message="Horario bloqueado." fields={[
            {name:'barberId',label:'Barbero',type:'select',required:true,value:barber?.id ?? (active.length===1 ? active[0].id : undefined),options:active.map(b=>({value:b.id,label:b.name}))},
            {name:'from',label:'Desde',type:'datetime',required:true},{name:'to',label:'Hasta',type:'datetime',required:true},
            {name:'reason',label:'Motivo',required:true,placeholder:'Descanso, vacaciones…'},
          ]}/>}
      </section>
    </div>;
  }

  const {from,to} = period(date,view);
  const [entries, free] = await Promise.all([
    agenda(user,from,to,barber?.id,status),
    Promise.all(active.filter(b => !barber || b.id === barber.id).map(async item => {
      const service = catalog.find(s => !s.addon && s.barbers.includes(item.id));
      const slots = service ? (await availability(user.business_id,{barberId:item.id,serviceIds:[service.id],date},undefined,{manual:true})).slots : [];
      return {item, service, slots};
    })),
  ]);
  const dates = Array.from({length:Math.round((+dateAt(to)-+dateAt(from))/86_400_000)},(_,i)=>addDays(from,i));
  const before = addDays(from,view==='week' ? -7 : -1);
  const periodLabel = view==='month' ? monthName.format(dateAt(from)) : view==='week'
    ? shortDate.formatRange(dateAt(from),dateAt(addDays(to,-1))) : longDate(dateAt(date));
  const filters = [barber?.name,status && statuses[status]].filter(Boolean).join(' · ');
  return <>
    <header className="admin-heading"><h1>Agenda</h1><div className="actions">
      <Link id="nueva" className="button" href={href(date,view,{accion:'nueva'})}><CalendarPlus size={18}/> Nueva cita</Link>
      <Link id="bloquear" className="text-link" href={href(date,view,{accion:'bloquear'})}>Bloquear horario</Link>
    </div></header>
    <section className="admin-card agenda-calendar" aria-labelledby="calendar-date">
      <div className="calendar-toolbar">
        <div className="actions">
          <Link href={href(before)} className="icon-button" aria-label="Período anterior"><ChevronLeft size={20}/></Link>
          <Link href={href(today)} className="button outline small">Hoy</Link>
          <Link href={href(to)} className="icon-button" aria-label="Período siguiente"><ChevronRight size={20}/></Link>
        </div>
        <nav className="chips" aria-label="Vista de la agenda">{views.map(([id,label])=><Link href={href(date,id)} key={id} aria-current={view===id?'page':undefined}>{label}</Link>)}</nav>
      </div>
      <h2 id="calendar-date" className="date-label">{periodLabel}</h2>
      <details className="agenda-filters" key={href(date)}>
        <summary>Fecha y filtros{filters && <span> · {filters}</span>}</summary>
        <form className="filter-row" method="get">
          <input name="view" type="hidden" value={view}/>
          <label>Fecha<input type="date" name="date" defaultValue={date} required/></label>
          {owner&&<label>Barbero<select name="barber" defaultValue={barber?.id??''}><option value="">Todos</option>{team.map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></label>}
          <label>Estado<select name="status" defaultValue={status??''}><option value="">Todos</option>{Object.entries(statuses).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
          <button className="button outline" type="submit">Aplicar</button>
          {filters && <Link href={'/admin/agenda?'+new URLSearchParams({date,view})} className="text-link">Quitar filtros</Link>}
        </form>
      </details>
      {view==='month'&&<div className="month-grid">
        {[...WEEKDAYS.slice(1),WEEKDAYS[0]].map(d=><strong key={d}>{d.slice(0,3)}</strong>)}
        {Array.from({length:(dateAt(from,720).getUTCDay()+6)%7},(_,i)=><span className="calendar-blank" key={i}/>)}
        {dates.map(d=>{const count=entries.filter(a=>day(a.starts_at)===d).length;return <Link href={href(d,'day')} key={d} aria-label={longDate(dateAt(d))+' · '+count+' entradas'} aria-current={d===today?'date':undefined}><b>{Number(d.slice(-2))}</b><small>{count>0?count+' '+(count===1?'entrada':'entradas'):''}</small></Link>;})}
      </div>}
      {view!=='month'&&<div className={view==='week'?'week-grid':''}>{dates.map(d=>{
        const items=entries.filter(a=>+a.starts_at<+dateAt(addDays(d,1))&&+a.ends_at>+dateAt(d));
        return <section key={d}>{view==='week'&&<h3 className="date-label"><Link className="text-link" href={href(d,'day')}>{longDate(dateAt(d))}</Link></h3>}{items.length?items.map(item=><AgendaItem key={item.id} item={item} owner={owner} maxDays={info.max_days}/>):<p className="muted">{filters?'Sin resultados con estos filtros.':'Sin citas ni bloqueos.'}</p>}</section>;
      })}</div>}
    </section>
    <section className="admin-card" id="espacios"><h2>Espacios libres</h2><p className="muted">{longDate(dateAt(date))}</p>
      {!free.length&&<p className="muted">No hay barberos disponibles.</p>}
      {free.map(({item,service,slots})=>{
        const slotLink = (slot:string) => service && <Link key={slot} prefetch={false}
          href={newSlotHref(href(date),item.id,service.id,slot)}
          aria-label={'Crear cita a las '+localTime(slot)+' con '+item.name+' para '+service.name}>{localTime(slot)}</Link>;
        return <div className="free-list" key={item.id}><strong>{item.name}</strong>
          {service && <p className="muted">{service.name} · {service.minutes} min</p>}
          {slots.length ? <><div className="chips">{slots.slice(0,4).map(slotLink)}</div>
            {slots.length>4 && <details><summary>Ver {slots.length-4} horarios más</summary><div className="chips">{slots.slice(4).map(slotLink)}</div></details>}</>
          : <p className="muted">Sin espacios para esta fecha.</p>}</div>;
      })}
    </section>
  </>;
}
