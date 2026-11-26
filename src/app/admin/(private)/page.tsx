import Link from 'next/link';
import { CalendarDays, CalendarPlus, Clock3, LockKeyhole, Package, ReceiptText, Tag, Wallet } from 'lucide-react';
import { agenda,availability } from '@/lib/booking';
import { barbers,business,hours,openNow,products,services } from '@/lib/catalog';
import { dailyNumbers,period,totals } from '@/lib/admin-queries';
import { addDays,dateAt,day,localTime,longDate,money } from '@/lib/domain';
import { pageActor } from '@/lib/page-auth';
import { AgendaItem,Upcoming } from '@/components/agenda';

export default async function Dashboard() {
  const user=await pageActor();
  const owner=user.role==='owner';
  const now=new Date();
  const today=day(now);
  const ending=addDays(today,1);
  const week=period(today,'week');
  const barber=owner?null:user.barber_id;
  const [info,schedule,entries,weekly,todayMoney,weeklyMoney,stock,team,catalog]=await Promise.all([
    business(user.business_id),hours(user.business_id),agenda(user,today,addDays(today,31)),
    dailyNumbers(user.business_id,barber,week.from,week.to),owner?totals(user.business_id,today,ending):null,
    owner?totals(user.business_id,week.from,week.to):null,owner?products(user.business_id,true):[],
    barbers(user.business_id),services(user.business_id),
  ]);
  const free=await Promise.all(team.filter(b=>owner||b.id===barber).map(async b=>{
    const service=catalog.find(s=>!s.addon&&s.barbers.includes(b.id));
    if(!service) return null;
    const {slots}=await availability(user.business_id,{date:today,barberId:b.id,serviceIds:[service.id]});
    return {id:b.id,name:b.name,service:service.name,slots};
  }));
  const upcoming=entries.find(a=>a.kind==='appointment'&&['pending','confirmed','arrived','in_progress'].includes(a.status??'')&&+a.ends_at>+now);
  const todayEntries=entries.filter(a=>+a.starts_at < +dateAt(ending));
  const appointments=todayEntries.filter(a=>a.kind==='appointment');
  const quick=[{Icon:CalendarPlus,href:'/admin/agenda#nueva',text:'Crear cita'},{Icon:LockKeyhole,href:'/admin/agenda#bloquear',text:'Bloquear horario'},
    ...(owner?[{Icon:ReceiptText,href:'/admin/ventas#nueva',text:'Registrar venta'},{Icon:Tag,href:'/admin/promociones#nueva',text:'Crear promoción'},
    {Icon:Wallet,href:'/admin/finanzas#gasto',text:'Registrar gasto'}]:[])];
  const low=stock.filter(p=>p.active&&p.stock<=p.minimum);
  const weekAppointments=weekly.reduce((a,x)=>a+x.quantity,0);
  return <>
    <div className="admin-heading"><div><p className="eyebrow date-label">{longDate(dateAt(today))}</p><h1>Hola, {user.name}</h1></div>
      <span className="tag"><span className={openNow(schedule)?'status-dot open':'status-dot'}/>{schedule.length?openNow(schedule)?'Abierto':'Cerrado':'Horario por configurar'}</span></div>
    {info.demo&&<p className="feedback">Estás usando datos de demostración.</p>}
    <div className="dash-head-grid">
      <Upcoming item={upcoming}/>
      <section className="admin-card today-stats"><h2>Hoy</h2><div className="stat-grid">
        <div><small>Citas</small><strong>{appointments.length}</strong></div>
        <div><small>Pendientes</small><strong>{appointments.filter(a=>a.status==='pending').length}</strong></div>
        <div><small>Completadas</small><strong>{appointments.filter(a=>a.status==='completed').length}</strong></div>
        <div><small>Cancelaciones</small><strong>{appointments.filter(a=>a.status==='cancelled').length}</strong></div>
        {todayMoney&&<><div><small>Ingreso neto</small><strong>{money(Number(todayMoney.revenue)-Number(todayMoney.refunds))}</strong></div>
        <div><small>Previsto pendiente</small><strong>{money(todayMoney.estimate)}</strong></div></>}
      </div></section>
    </div>
    <div className="quick-grid" aria-label="Acciones rápidas">{quick.map(({Icon,href,text})=><Link href={href} key={href}><Icon size={20}/><span>{text}</span></Link>)}</div>
    <div className="dash-grid"><section className="admin-card"><div className="admin-heading"><h2><CalendarDays size={22}/> Agenda de hoy</h2><Link className="text-link" href="/admin/agenda">Ver agenda</Link></div>
      {todayEntries.length?todayEntries.map(item=><AgendaItem key={item.id} owner={owner} maxDays={info.max_days} item={item}/>):<p className="muted">No hay citas ni bloqueos para hoy.</p>}
    </section><div className="dash-side">
      <section className="admin-card"><h2><Clock3 size={21}/> Horarios disponibles</h2>
        {free.some(entry=>entry?.slots.length)?<div className="admin-list">{free.map(entry=>entry&&entry.slots.length>0&&<article key={entry.id}><div><strong>{entry.name}</strong><p>{entry.service} · {entry.slots.slice(0,3).map(localTime).join(' / ')}</p></div><span className="tag">{entry.slots.length}</span></article>)}</div>:<p className="muted">Sin turnos disponibles para los servicios de referencia.</p>}
        <Link className="text-link" href="/admin/agenda#espacios">Ver espacios libres</Link></section>
      <section className="admin-card"><h2>Esta semana</h2><p>{weekAppointments} {weekAppointments===1?'cita':'citas'} · {weekly.find(x=>x.status==='completed')?.quantity??0} completadas</p>{weeklyMoney&&<p>Ingreso neto {money(Number(weeklyMoney.revenue)-Number(weeklyMoney.refunds))}</p>}</section>
      {owner&&<section className="admin-card"><h2><Package size={21}/> Inventario bajo</h2>{low.length?<ul>{low.map(p=><li key={p.id}>{p.name} · {p.stock} disponibles</li>)}</ul>:<p className="muted">No hay productos bajo el mínimo.</p>}<Link className="text-link" href="/admin/inventario">Ver inventario</Link></section>}
    </div></div>
  </>;
}
