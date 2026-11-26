import Link from 'next/link';
import { Download,Wallet } from 'lucide-react';
import { finance,period } from '@/lib/admin-queries';
import { addDays,dateAt,day,localTime,longDate,methods,money } from '@/lib/domain';
import { pageActor } from '@/lib/page-auth';
import { dateOnly } from '@/lib/validation';
import { EditForm,Print } from '@/components/admin-forms';

export const metadata={title:'Finanzas'};
export default async function Page({searchParams}:{searchParams:Promise<{date?:string;period?:string}>}){
  const actor=await pageActor(true);
  const q=await searchParams;
  const date=dateOnly.safeParse(q.date).success?q.date!:day();
  const length=q.period==='day'||q.period==='week'?q.period:'month';
  const {from,to}=period(date,length);
  const r=await finance(actor.business_id,from,to);
  const net=(v:typeof r.current)=>Number(v.revenue)-Number(v.refunds);
  const stats=[
    {title:'Cobros',n:Number(r.current.revenue),p:Number(r.previous.revenue)},
    {title:'Devoluciones',n:Number(r.current.refunds),p:Number(r.previous.refunds)},
    {title:'Ingreso neto',n:net(r.current),p:net(r.previous)},
    {title:'Gastos',n:Number(r.current.expenses),p:Number(r.previous.expenses)},
    {title:'Beneficio bruto estimado',n:net(r.current)-Number(r.current.cost),p:net(r.previous)-Number(r.previous.cost)},
    {title:'Ticket promedio',n:Number(r.current.average),p:Number(r.previous.average)},
    {title:'Previsto pendiente de cobro',n:Number(r.current.estimate),p:Number(r.previous.estimate)},
  ];
  return <>
    <div className="admin-heading"><h1>Finanzas</h1><div className="actions no-print"><Link href="#gasto" className="button"><Wallet size={18}/> Registrar gasto</Link><Print/></div></div>
    <form className="admin-card filter-row no-print"><label>Fecha de referencia<input type="date" name="date" defaultValue={date} required/></label>
      <label>Período<select name="period" defaultValue={length}><option value="day">Día</option><option value="week">Semana</option><option value="month">Mes</option></select></label>
      <button className="button outline">Aplicar</button><a className="button outline" href={'/api/report?date='+date+'&period='+length}><Download size={18}/> Descargar CSV</a>
    </form>
    <p>{longDate(dateAt(from))} – {longDate(dateAt(addDays(to,-1)))} · {r.current.sales} {r.current.sales===1?'venta':'ventas'}</p>
    <section className="admin-card stat-grid">{stats.map(s=><div key={s.title}><small>{s.title}</small><strong>{money(s.n)}</strong><span>Anterior {money(s.p)}</span></div>)}</section>
    <section className="admin-card"><h2>Ventas por servicio y producto</h2>
      {r.breakdown.length?<div className="table-wrap"><table><thead><tr><th>Concepto</th><th>Tipo</th><th>Cantidad neta</th><th>Importe neto estimado</th></tr></thead><tbody>{r.breakdown.map(x=><tr key={x.kind+x.name}><td>{x.name}</td><td>{x.kind}</td><td>{x.quantity}</td><td>{money(x.net??0)}</td></tr>)}</tbody></table></div>:<p className="muted">Sin ventas en este período.</p>}
    </section>
    <div className="dash-grid"><section className="admin-card"><h2>Servicios más solicitados</h2><div className="admin-list">{r.popular.map(x=><article key={x.name}><span>{x.name}</span><strong>{x.visits}</strong></article>)}</div>{!r.popular.length&&<p className="muted">Sin actividad en este período.</p>}</section>
    <section className="admin-card"><h2>Horas de mayor demanda</h2><div className="admin-list">{r.demand.map(x=><article key={x.hour}><span>{localTime(dateAt(date,x.hour*60))}</span><strong>{x.visits} citas</strong></article>)}</div>{!r.demand.length&&<p className="muted">Sin actividad en este período.</p>}</section></div>
    <section className="admin-card" id="gasto"><h2>Gastos</h2><div className="no-print"><EditForm action="expense" reset label="Registrar gasto" fields={[
      {name:'amount',label:'Importe (RD$)',type:'money',min:0.01,required:true},
      {name:'category',label:'Categoría',required:true},{name:'description',label:'Descripción',type:'textarea',required:true},
      {name:'method',label:'Método de pago',type:'select',required:true,value:'cash',options:Object.entries(methods).map(([value,label])=>({value,label}))},
    ]}/></div><div className="admin-list">{r.expenses.map(x=><article key={x.id}><div><strong>{x.description}</strong><p>{x.category} · {methods[x.method]} · {longDate(x.created_at)}</p></div><strong>{money(x.amount)}</strong></article>)}</div>{!r.expenses.length&&<p className="muted">Sin gastos en este período.</p>}</section>
  </>;
}
