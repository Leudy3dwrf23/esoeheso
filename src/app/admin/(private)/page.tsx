import Link from 'next/link';
import { CalendarDays, CalendarPlus, ChevronDown, LockKeyhole, ReceiptText, Tag, Wallet } from 'lucide-react';
import { agenda, availability } from '@/lib/booking';
import { barbers, business, hours, openNow, products, services } from '@/lib/catalog';
import { dailyNumbers, period, totals } from '@/lib/admin-queries';
import { newSlotHref } from '@/lib/agenda-links';
import { addDays, dateAt, day, localTime, longDate, money } from '@/lib/domain';
import { pageActor } from '@/lib/page-auth';
import { WorkdayEntry } from '@/components/agenda';
import './dashboard.css';

export default async function Dashboard({searchParams}: {searchParams: Promise<{citas?: string | string[]}>}) {
  const user = await pageActor();
  const {citas} = await searchParams;
  const filter = citas === 'activas' || citas === 'cerradas' ? citas : 'todas';
  const owner = user.role === 'owner';
  const now = new Date();
  const today = day(now);
  const tomorrow = addDays(today, 1);
  const week = period(today, 'week');
  const barber = owner ? null : user.barber_id;
  const id = user.business_id;
  const [info, schedule, entries, weekly, todayMoney, weeklyMoney, stock, team, catalog] = await Promise.all([
    business(id), hours(id), agenda(user, today, addDays(today, 31)),
    dailyNumbers(id, barber, week.from, week.to), owner ? totals(id, today, tomorrow) : null,
    owner ? totals(id, week.from, week.to) : null, owner ? products(id, true) : [],
    barbers(id), services(id),
  ]);
  const free = await Promise.all(team.filter(b => owner || b.id === barber).map(async b => {
    const service = catalog.find(s => !s.addon && s.barbers.includes(b.id));
    if (!service) return null;
    const { slots } = await availability(id, { date: today, barberId: b.id, serviceIds: [service.id] }, undefined, {manual:true});
    return { id: b.id, name: b.name, service, slots };
  }));
  const todayEntries = entries.filter(a => +a.starts_at < +dateAt(tomorrow));
  const appointments = todayEntries.filter(a => a.kind === 'appointment');
  const active = appointments.filter(a => a.status === 'pending' || a.status === 'confirmed' || a.status === 'arrived' || a.status === 'in_progress');
  const closed = appointments.filter(a => a.status === 'completed' || a.status === 'cancelled' || a.status === 'no_show');
  const attending = active.find(a => a.status === 'in_progress') ?? active.find(a => a.status === 'arrived');
  const nextToday = active.find(a => (a.status === 'pending' || a.status === 'confirmed') && +a.ends_at > +now);
  const priority = [attending, nextToday].flatMap(a => a ? [a] : []);
  const visible = filter === 'cerradas' ? closed : filter === 'activas' ? active : todayEntries;
  const ordered = [...priority.filter(a => visible.includes(a)), ...visible.filter(a => !priority.includes(a))];
  const nextDay = !nextToday && entries.find(a => +a.starts_at >= +dateAt(tomorrow)
    && (a.status === 'pending' || a.status === 'confirmed' || a.status === 'arrived' || a.status === 'in_progress'));
  const open = openNow(schedule, now);
  const low = stock.filter(p => p.active && p.stock <= p.minimum);
  const availableBarbers = free.filter(entry => entry !== null && entry.slots.length > 0);
  const weekAppointments = weekly.reduce((a, x) => a + x.quantity, 0);
  const views = [
    { key:'todas', label:'Todas', count:todayEntries.length, href:'/admin' },
    { key:'activas', label:'Activas', count:active.length, href:'/admin?citas=activas' },
    { key:'cerradas', label:'Cerradas', count:closed.length, href:'/admin?citas=cerradas' },
  ];
  const secondaryActions = [
    { Icon: LockKeyhole, href: '/admin/agenda?accion=bloquear', text: 'Bloquear horario' },
    ...(owner ? [
      { Icon: ReceiptText, href: '/admin/ventas#nueva', text: 'Registrar venta' },
      { Icon: Tag, href: '/admin/promociones#nueva', text: 'Crear promoción' },
      { Icon: Wallet, href: '/admin/finanzas#gasto', text: 'Registrar gasto' },
    ] : []),
  ];

  return <div className="workday">
    <header className="workday-header">
      <div>
        <p className="workday-date">{longDate(now)}</p>
        <h1 id="agenda-hoy">Agenda de hoy</h1>
        <div className="workday-meta">
          <span><i aria-hidden="true" className={open ? 'status-dot open' : 'status-dot'}/>
            {schedule.length ? open ? 'Abierto' : 'Cerrado' : 'Horario por configurar'}
          </span>
          {info.demo && <span>Datos de demostración</span>}
        </div>
      </div>
      <div className="workday-actions">
        <Link href="/admin/agenda?accion=nueva" className="button"><CalendarPlus size={17} aria-hidden="true"/> Nueva cita</Link>
        <details className="workday-menu">
          <summary>Más acciones <ChevronDown size={15} aria-hidden="true"/></summary>
          <nav aria-label="Más acciones de la jornada">
            {secondaryActions.map(({ Icon, href, text }) =>
              <Link key={href} href={href}><Icon size={16} aria-hidden="true"/> {text}</Link>
            )}
          </nav>
        </details>
      </div>
    </header>

    <div className="workday-columns">
      <section className="workday-schedule" aria-labelledby="agenda-hoy">
        <div className="workday-section-title">
          <nav className="workday-views" aria-label="Filtrar citas de hoy">
            {views.map(view => <Link key={view.key} href={view.href} scroll={false} prefetch={false}
              aria-current={filter === view.key ? 'page' : undefined}>{view.label} <span>{view.count}</span></Link>)}
          </nav>
          <Link className="text-link" href="/admin/agenda"><CalendarDays size={17} aria-hidden="true"/> Ver calendario</Link>
        </div>
        <div className="workday-entries">
          {ordered.map(item => <WorkdayEntry key={item.id} item={item} owner={owner} maxDays={info.max_days}
            priority={item === attending ? (item.status === 'in_progress' ? 'Atendiendo ahora' : 'Cliente en espera')
              : item === nextToday ? 'Próxima cita' : undefined}/>)}
          {!ordered.length && <div className="workday-empty">
            <p>{filter === 'cerradas' ? 'Todavía no hay citas cerradas hoy.' : filter === 'activas'
              ? 'No quedan citas activas para hoy.' : 'No hay citas ni bloqueos para hoy.'}</p>
            {filter !== 'todas' && <Link className="text-link" href="/admin" scroll={false}>Ver toda la jornada</Link>}
          </div>}
        </div>
        {nextDay && filter !== 'cerradas' && <Link className="workday-future" href={'/admin/agenda?date='+day(nextDay.starts_at)+'#cita-'+nextDay.id}>
          <CalendarDays size={17} aria-hidden="true"/><span><strong>Próxima cita en el calendario</strong>{longDate(nextDay.starts_at)} · {localTime(nextDay.starts_at)}</span>
        </Link>}
      </section>

      <aside className="workday-summary" aria-label="Resumen del negocio">
        <h2>La jornada en cifras</h2>
        <dl className="workday-counts">
          <div><dt>Citas</dt><dd>{appointments.length}</dd></div>
          <div><dt>Pendientes</dt><dd>{appointments.filter(a => a.status === 'pending').length}</dd></div>
          <div><dt>Completadas</dt><dd>{appointments.filter(a => a.status === 'completed').length}</dd></div>
          <div><dt>Canceladas</dt><dd>{appointments.filter(a => a.status === 'cancelled').length}</dd></div>
        </dl>
        {todayMoney && <dl className="workday-amounts">
          <div><dt>Ingreso neto de hoy</dt><dd>{money(Number(todayMoney.revenue) - Number(todayMoney.refunds))}</dd></div>
          <div><dt>Pendiente de cobro</dt><dd>{money(todayMoney.estimate)}</dd></div>
        </dl>}

        <details className="workday-detail">
          <summary>Horarios disponibles <ChevronDown size={16} aria-hidden="true"/></summary>
          {availableBarbers.map(entry => entry && <div key={entry.id} className="workday-slots">
            <strong>{entry.name}</strong><small>{entry.service.name} · {entry.slots.length} horarios</small>
            <div className="chips">{entry.slots.slice(0, 3).map(slot => <Link key={slot} prefetch={false}
              href={newSlotHref('/admin/agenda?date='+today,entry.id,entry.service.id,slot)}
              aria-label={'Crear cita a las '+localTime(slot)+' con '+entry.name}>{localTime(slot)}</Link>)}</div>
          </div>)}
          {!availableBarbers.length && <p>Sin horarios disponibles para los servicios consultados.</p>}
          <Link className="text-link" href="/admin/agenda#espacios">Ver disponibilidad</Link>
        </details>
        <details className="workday-detail">
          <summary>Esta semana <ChevronDown size={16} aria-hidden="true"/></summary>
          <dl className="workday-amounts">
            <div><dt>Citas</dt><dd>{weekAppointments}</dd></div>
            <div><dt>Completadas</dt><dd>{weekly.find(x => x.status === 'completed')?.quantity ?? 0}</dd></div>
            {weeklyMoney && <div><dt>Ingreso neto</dt><dd>{money(Number(weeklyMoney.revenue) - Number(weeklyMoney.refunds))}</dd></div>}
          </dl>
        </details>
        {owner && <details className="workday-detail">
          <summary>Inventario bajo
            <span className="workday-detail-end">{low.length > 0 && <span className="tag">{low.length}</span>}<ChevronDown size={16} aria-hidden="true"/></span>
          </summary>
          {low.length ? <dl className="workday-amounts">{low.map(p =>
            <div key={p.id}><dt>{p.name}</dt><dd>{p.stock} disponibles</dd></div>
          )}</dl> : <p>No hay productos con inventario bajo.</p>}
          <Link className="text-link" href="/admin/inventario">Ver inventario</Link>
        </details>}
      </aside>
    </div>
  </div>;
}
