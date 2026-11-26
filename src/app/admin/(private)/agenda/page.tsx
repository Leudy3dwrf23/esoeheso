import Link from 'next/link';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { agenda,availability } from '@/lib/booking';
import { barbers,business,promotions,services } from '@/lib/catalog';
import { period } from '@/lib/admin-queries';
import { addDays,dateAt,day,localTime,longDate,statuses,WEEKDAYS } from '@/lib/domain';
import { pageActor } from '@/lib/page-auth';
import { dateOnly,uuid } from '@/lib/validation';
import { BookingForm } from '@/components/booking-form';
import { EditForm } from '@/components/admin-forms';
import { AgendaItem } from '@/components/agenda';

export const metadata={title:'Agenda'};
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}) {
  const user=await pageActor();
  const owner=user.role==='owner';
  const query=await searchParams;
  const today=day();
  const date=dateOnly.safeParse(query.date).success?query.date!:today;
  const view=query.view==='week'||query.view==='month'?query.view:'day';
  const status=query.status&&Object.hasOwn(statuses,query.status)?query.status:undefined;
  const [info,allTeam,catalog,offers]=await Promise.all([business(user.business_id),barbers(user.business_id,true),services(user.business_id),owner?promotions(user.business_id):[]]);
  const team=allTeam.filter(b=>owner||b.id===user.barber_id);
  const barber=uuid.safeParse(query.barber).success&&team.some(b=>b.id===query.barber)?query.barber:undefined;
  const active=team.filter(b=>b.active);
  const {from,to}=period(date,view);
  const entries=await agenda(user,from,to,barber,status);
  const dates=Array.from({length:Math.round((+dateAt(to)-+dateAt(from))/86_400_000)},(_,i)=>addDays(from,i));
  const free=await Promise.all(active.filter(b=>!barber||barber===b.id).map(async item=>{
    const service=catalog.find(s=>!s.addon&&s.barbers.includes(item.id));
    if(!service) return {item,service,slots:[] as string[]};
    const {slots}=await availability(user.business_id,{barberId:item.id,serviceIds:[service.id],date},undefined,{manual:true});
    return {item,service,slots};
  }));
  function href(value:string,range=view) {
    const params=new URLSearchParams({date:value,view:range});
    if(barber) params.set('barber',barber);
    if(status) params.set('status',status);
    return '/admin/agenda?'+params.toString();
  }
  const before=view==='month'?addDays(from,-1):addDays(from,view==='week'?-7:-1);
  return <>
    <div className="admin-heading"><div><p className="eyebrow">RESERVACIONES</p><h1>Agenda</h1></div><Link className="button" href="#nueva"><CalendarDays size={19}/> Nueva cita</Link></div>
    <section className="admin-card">
      <form className="filter-row" method="get">
        <input name="view" type="hidden" value={view}/>
        <label>Fecha<input type="date" name="date" defaultValue={date} required/></label>
        {owner&&<label>Barbero<select name="barber" defaultValue={barber??''}><option value="">Todos</option>{team.map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></label>}
        <label>Estado<select name="status" defaultValue={status??''}><option value="">Todos</option>{Object.entries(statuses).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        <button className="button outline" type="submit">Filtrar</button>
      </form>
      <div className="calendar-toolbar">
        <div className="actions"><Link href={href(before)} className="icon-button" aria-label="Período anterior"><ChevronLeft size={20}/></Link>
          <Link href={href(to)} className="icon-button" aria-label="Período siguiente"><ChevronRight size={20}/></Link><strong>{view==='month'?from.slice(0,7):longDate(dateAt(from))}</strong></div>
        <div className="chips">{([['day','Día'],['week','Semana'],['month','Mes']] as const).map(([id,label])=><Link href={href(date,id)} key={id} aria-current={view===id?'page':undefined}>{label}</Link>)}</div>
      </div>
      {view==='month'&&<div className="month-grid">
        {[...WEEKDAYS.slice(1),WEEKDAYS[0]].map(d=><strong key={d}>{d.slice(0,3)}</strong>)}
        {Array.from({length:(dateAt(from,720).getUTCDay()+6)%7},(_,i)=><span className="calendar-blank" key={i}/>)}
        {dates.map(d=>{const count=entries.filter(a=>day(a.starts_at)===d).length;return <Link href={href(d,'day')} key={d} aria-label={d+' · '+count+' entradas'} aria-current={d===date?'date':undefined}><b>{Number(d.slice(-2))}</b><small>{count>0?count+' '+(count===1?'entrada':'entradas'):''}</small></Link>;})}
      </div>}
      {view!=='month'&&<div className={view==='week'?'week-grid':''}>{dates.map(d=>{
        const items=entries.filter(a=>+a.starts_at<+dateAt(addDays(d,1))&&+a.ends_at>+dateAt(d));
        return <section key={d}><h2 className="date-label">{longDate(dateAt(d))}</h2>{items.length?items.map(item=><AgendaItem key={item.id} item={item} owner={owner} maxDays={info.max_days}/>):<p className="muted">Sin citas ni bloqueos.</p>}</section>;
      })}</div>}
    </section>
    <section className="admin-card" id="espacios"><h2>Espacios libres</h2><p className="muted">{longDate(dateAt(date))}</p>
      {!free.length&&<p className="muted">No hay barberos disponibles.</p>}
      {free.map(({item,service,slots})=><div className="free-list" key={item.id}><strong>{item.name}{service?' · '+service.name+' ('+service.minutes+' min)':''}</strong>
        {slots.length?<div className="chips">{slots.map(slot=><span className="tag" key={slot}>{localTime(slot)}</span>)}</div>:<p className="muted">Sin espacios para esta fecha.</p>}</div>)}
    </section>
    <div className="dash-grid">
      <section className="admin-card" id="nueva"><h2>Crear cita manual</h2><BookingForm catalog={catalog} team={active} today={today} maxDays={info.max_days} offers={offers} admin/></section>
      <section className="admin-card" id="bloquear"><h2>Bloquear horario</h2><p className="muted">Calendario local de Santo Domingo. Usa un intervalo para descansos, días libres o vacaciones.</p>
        <EditForm action="block" reset label="Bloquear horario" message="Horario bloqueado." fields={[
          {name:'barberId',label:'Barbero',type:'select',required:true,value:barber??(active.length===1?active[0].id:undefined),options:active.map(b=>({value:b.id,label:b.name}))},
          {name:'from',label:'Desde',type:'datetime',required:true},{name:'to',label:'Hasta',type:'datetime',required:true},
          {name:'reason',label:'Motivo',required:true,placeholder:'Descanso, vacaciones…'},
        ]}/></section>
    </div>
  </>;
}
