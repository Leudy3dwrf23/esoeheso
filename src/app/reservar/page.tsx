import type { CSSProperties } from 'react';
import { z } from 'zod';
import { BookingForm, type InitialSchedule } from '@/components/booking-form';
import { PublicHeader, PublicFooter } from '@/components/public-shell';
import { availability } from '@/lib/booking';
import { barbers, business, promotions, services } from '@/lib/catalog';
import { addDays, BusinessError, day } from '@/lib/domain';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Reservar cita' };

type Query = {
  servicio?: string;
  promocion?: string;
  barbero?: string;
  fecha?: string;
  hora?: string;
};

const linkedSchedule = z.object({
  barbero: z.uuid(),
  fecha: z.iso.date(),
  hora: z.iso.datetime({offset:true}),
});

export default async function Page({searchParams}: {searchParams: Promise<Query>}) {
  const [info, query] = await Promise.all([business(), searchParams]);
  const [catalog, team, published] = await Promise.all([services(info.id), barbers(info.id), promotions(info.id)]);
  const offers = published.filter(item => item.kind !== 'loyalty');
  const service = catalog.find(item => item.id === query.servicio && !item.addon);
  const promo = offers.find(item => item.id === query.promocion);
  const today = day();
  const link = linkedSchedule.safeParse(query);
  let initialSchedule: InitialSchedule | undefined;

  if (link.success && service && service.barbers.includes(link.data.barbero) && team.some(b => b.id === link.data.barbero)) {
    const {barbero, fecha, hora} = link.data;
    const date = fecha >= today && fecha <= addDays(today, info.max_days) ? fecha : today;
    const timestamp = new Date(hora).toISOString();
    try {
      const {slots} = await availability(info.id, {barberId:barbero, date, serviceIds:[service.id]});
      const selectedSlot = date === fecha && slots.includes(timestamp) ? timestamp : undefined;
      initialSchedule = {
        barberId:barbero, date, slots, selectedSlot,
        notice: selectedSlot ? undefined : 'Ese horario ya no está disponible. Elige otra hora o fecha.',
      };
    } catch (error) {
      // The catalog can change while a previously published link is being opened.
      if (!(error instanceof BusinessError)) throw error;
    }
  }

  const theme = {'--gold':info.accent, '--ink':info.dark} as CSSProperties;
  return <div style={theme}>
    <PublicHeader info={info} booking/>
    <main className="wrap section narrow booking-page" id="contenido">
      <h1>Reserva tu cita</h1>
      {info.demo && <p className="booking-demo">Agenda de demostración · Servicios y horarios de ejemplo.</p>}
      <BookingForm key={[service?.id, promo?.id, initialSchedule?.barberId, initialSchedule?.date, initialSchedule?.selectedSlot].join('/')}
        catalog={catalog} team={team} selected={service?.id} initialSchedule={initialSchedule}
        maxDays={info.max_days} today={today} offers={offers} promotion={promo?.id}/>
      {info.policy && <details className="booking-policy"><summary>Políticas de reservación</summary><p className="preline">{info.policy}</p></details>}
    </main>
    <PublicFooter info={info}/>
  </div>;
}
