import { z } from 'zod';
import { finance,period } from '@/lib/admin-queries';
import { day } from '@/lib/domain';
import { endpoint } from '@/lib/http';
import { requireUser } from '@/lib/security';
import { dateOnly,parse } from '@/lib/validation';

function cell(value:string|number) {
  const text=String(value);
  const clean=typeof value==='string' && /^[\s]*[=+\-@]/.test(text) ? "'"+text : text;
  return '"'+clean.replaceAll('"','""')+'"';
}
const dop=(v:string|number)=>Number(v)/100;
export async function GET(request:Request) {
  let csv:string|undefined;
  const result=await endpoint(async()=>{
    const actor=await requireUser(true);
    const url=new URL(request.url);
    const date=parse(dateOnly,url.searchParams.get('date')??day());
    const length=parse(z.enum(['day','week','month']),url.searchParams.get('period')??'month');
    const {from,to}=period(date,length);
    const r=await finance(actor.business_id,from,to);
    const data:(string|number)[][]=[
      ['Inicio',from],['Fin exclusivo',to],[],['Indicador','Período actual DOP','Período anterior DOP'],
      ['Cobros',dop(r.current.revenue),dop(r.previous.revenue)],['Devoluciones',dop(r.current.refunds),dop(r.previous.refunds)],
      ['Gastos',dop(r.current.expenses),dop(r.previous.expenses)],['Costo de productos',dop(r.current.cost),dop(r.previous.cost)],
      ['Ticket promedio',dop(r.current.average),dop(r.previous.average)],['Previsto pendiente',dop(r.current.estimate),dop(r.previous.estimate)],
      [],['Tipo','Concepto','Cantidad','Subtotal DOP','Neto asignado DOP'],
      ...r.breakdown.map(x=>[x.kind,x.name,Number(x.quantity),dop(x.subtotal),dop(x.net)]),
      [],['Servicios solicitados','Citas'],...r.popular.map(x=>[x.name,x.visits]),
      [],['Hora','Citas'],...r.demand.map(x=>[x.hour,x.visits]),[],['Gasto','Categoría','Monto DOP'],
      ...r.expenses.map(x=>[x.description,x.category,dop(x.amount)]),
    ];
    csv='\uFEFF'+data.map(row=>row.map(cell).join(',')).join('\r\n');
  });
  if(!csv) return result;
  return new Response(csv,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="yeiker-finanzas.csv"','Cache-Control':'no-store'}});
}
