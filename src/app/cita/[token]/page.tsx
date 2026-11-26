import { notFound } from 'next/navigation';
import { CalendarDays, Check } from 'lucide-react';
import { receipt } from '@/lib/booking';
import { business } from '@/lib/catalog';
import { PublicHeader } from '@/components/public-shell';
import { RescheduleForm } from '@/components/booking-form';
import { day, localTime, longDate, money, statuses } from '@/lib/domain';
import { tokenText } from '@/lib/validation';
export const dynamic='force-dynamic';
export const metadata={title:'Tu cita',robots:{index:false,follow:false}};
export default async function Page({params}:{params:Promise<{token:string}>}) {
  const {token}=await params;
  if(!tokenText.safeParse(token).success) notFound();
  const item=await receipt(token);
  if(!item) notFound();
  const info=await business();
  const now=new Date();
  return <><PublicHeader info={info}/><main className="wrap section narrow" id="contenido">
    <div className="receipt">
      <span className="service-icon"><Check/></span><p className="eyebrow">COMPROBANTE DE RESERVACIÓN</p><h1>Tu cita</h1>
      <span className="tag">{statuses[item.status]}</span>
      <dl><div><dt>Código</dt><dd>{item.code}</dd></div><div><dt>Servicios</dt><dd>{item.service}</dd></div><div><dt>Barbero</dt><dd>{item.barber}</dd></div>
      <div><dt>Fecha y hora</dt><dd>{longDate(item.starts_at)} · {localTime(item.starts_at)}</dd></div><div><dt>Importe</dt><dd>{money(item.total)}</dd></div></dl>
      <p className="muted">Guarda el enlace de esta página. Es privado y da acceso a gestionar la cita.</p>
    </div>
    {['pending','confirmed'].includes(item.status)&&+item.starts_at>+now&&<details><summary><CalendarDays size={18}/> Gestionar reservación</summary><RescheduleForm token={token} maxDays={info.max_days} today={day(now)}/></details>}
  </main></>;
}
