import { BookingForm } from '@/components/booking-form';
import { PublicHeader, PublicFooter } from '@/components/public-shell';
import { barbers,business,promotions,services } from '@/lib/catalog';
import { day } from '@/lib/domain';
export const dynamic='force-dynamic';
export const metadata={title:'Reservar cita'};
export default async function Page({searchParams}:{searchParams:Promise<{servicio?:string;promocion?:string}>}) {
  const [info,query]=await Promise.all([business(),searchParams]);
  const [catalog,team,published]=await Promise.all([services(info.id),barbers(info.id),promotions(info.id)]);
  const offers=published.filter(o=>o.kind!=='loyalty');
  return <><PublicHeader info={info}/><main className="wrap section narrow" id="contenido"><p className="eyebrow">AGENDA EN LÍNEA</p><h1>Reserva tu cita</h1>
    {info.demo&&<p className="feedback">Agenda de demostración. Los servicios y horarios son ilustrativos.</p>}
    <BookingForm catalog={catalog} team={team} selected={query.servicio} maxDays={info.max_days} today={day()} offers={offers} promotion={offers.some(o=>o.id===query.promocion)?query.promocion:undefined}/>
    {info.policy&&<details><summary>Políticas de reservación</summary><p className="preline">{info.policy}</p></details>}
  </main><PublicFooter info={info}/></>;
}
