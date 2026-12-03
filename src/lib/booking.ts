import { business, notify, services, type Business, type Hours, type Promotion, type Service } from './catalog';
import { one, rows, transaction, type Sql } from './db';
import { addDays, BusinessError, dateAt, day, longDate, localTime, phoneNumber, statuses, transitions, type Status } from './domain';
import { firstAvailableDay, freeSlots, selectServices } from './availability';
import { audit, code, digest, sameBarber, secret, type Actor } from './security';

type SlotInput = {barberId:string; date:string; serviceIds:string[]};
type BookingInput = {barberId:string; startsAt:string; serviceIds:string[]; name:string; phone:string; promotionId?:string; expectedTotal?:number;expectedMinutes?:number};
export type Appointment = {
  id:string; barber_id:string; barber:string; starts_at:Date; ends_at:Date; occupied_until:Date;
  kind:'appointment'|'block'; reason:string; status:Status|null; code:string|null; client_id:string|null;
  client:string|null; phone:string|null; total:number; lines:string|null; sale_id:string|null;
};
export type Receipt = {id:string; code:string; status:Status; service:string; barber:string; starts_at:Date; ends_at:Date; total:number};

export async function lockSchedule(tx: Sql, businessId: number) {
  await rows('SELECT pg_advisory_xact_lock(7618,$1)',[businessId],tx);
}

// The public preview only needs occupied intervals. Customer details never leave the agenda.
export async function suggestedSlots(info:Business, service:Service, barberIds:string[], schedule:Hours[], now:Date) {
  const today=day(now);
  const days=Math.min(info.max_days+1,7);
  const entries=await rows<{barber_id:string; starts_at:Date; occupied_until:Date}>(`
    SELECT barber_id, starts_at, occupied_until FROM calendar_entry
    WHERE business_id=$1 AND barber_id=ANY($2::uuid[]) AND blocking
      AND starts_at<$4 AND occupied_until>$3`,
    [info.id,barberIds,dateAt(today),dateAt(addDays(today,days))]);
  const calendars=barberIds.map(barberId=>{
    const personal=schedule.filter(h=>h.barber_id===barberId);
    return {
      barberId,
      windows:personal.length ? personal : schedule.filter(h=>h.barber_id===null),
      occupied:entries.filter(e=>e.barber_id===barberId).map(e=>({start:+e.starts_at,end:+e.occupied_until})),
    };
  });
  return firstAvailableDay(calendars,{
    now, minutes:service.minutes, prep:info.preparation, notice:info.min_notice, maxDays:info.max_days,
  },days);
}

async function windowsFor(businessId:number, barberId:string, date:string, tx?:Sql) {
  const wd = new Date(date+'T12:00:00Z').getUTCDay();
  return rows<Hours>(`SELECT * FROM hours WHERE business_id=$1 AND weekday=$3 AND
    (barber_id=$2 OR (barber_id IS NULL AND NOT EXISTS
      (SELECT 1 FROM hours WHERE business_id=$1 AND barber_id=$2)))
    ORDER BY open_min`,[businessId,barberId,wd],tx);
}
async function busyFor(businessId:number, barberId:string, date:string, except?:string, tx?:Sql) {
  const occupied = await rows<{starts_at:Date;occupied_until:Date}>(`SELECT starts_at,occupied_until FROM calendar_entry
    WHERE business_id=$1 AND barber_id=$2 AND starts_at<$4 AND occupied_until>$3 AND blocking AND ($5::uuid IS NULL OR id<>$5)`,
    [businessId,barberId,dateAt(date),dateAt(addDays(date,1)),except ?? null],tx);
  return occupied.map(row => ({start:+row.starts_at,end:+row.occupied_until}));
}
async function activeBarber(businessId:number, barberId:string, tx?:Sql) {
  if (!await one('SELECT id FROM barber WHERE business_id=$1 AND id=$2 AND active',[businessId,barberId],tx)) {
    throw new BusinessError('El barbero seleccionado no está disponible.',404);
  }
}

export async function availability(businessId:number, input:SlotInput, tx?:Sql, options:{except?:string; manual?:boolean; walkIn?:boolean; snapshot?:{minutes:number; prep:number}}={}) {
  const {barberId,date,serviceIds} = input;
  await activeBarber(businessId,barberId,tx);
  const info = await business(businessId,tx);
  const selection = options.snapshot ? undefined : selectServices(await services(businessId,false,tx),serviceIds,barberId);
  const minutes = options.snapshot?.minutes ?? selection!.minutes;
  const prep = options.snapshot?.prep ?? info.preparation;
  const windows = await windowsFor(businessId,barberId,date,tx);
  const occupied = await busyFor(businessId,barberId,date,options.except,tx);
  const slots = freeSlots({date,windows,occupied,minutes,prep,notice:info.min_notice,maxDays:info.max_days,now:new Date(),manual:options.manual,walkIn:options.walkIn});
  return {info,selection,minutes,prep,slots};
}
export async function upsertClient(businessId:number,name:string,rawPhone:string,tx:Sql) {
  const phone = phoneNumber(rawPhone);
  const result = await one<{id:string}>(`INSERT INTO client(business_id,name,phone) VALUES ($1,$2,$3)
    ON CONFLICT(business_id,phone) DO UPDATE SET phone=excluded.phone RETURNING id`,[businessId,name,phone],tx);
  return result!.id;
}
async function offer(businessId:number,promotionId:string|undefined,clientId:string|undefined,ids:string[],subtotal:number,date:string,tx:Sql,actor?:Actor) {
  if (!promotionId) return {name:null,discount:0};
  const promo = await one<Promotion>(`SELECT p.*,ARRAY(SELECT service_id FROM promotion_service WHERE promotion_id=p.id) services
    FROM promotion p WHERE id=$1 AND business_id=$2 AND active AND $3::date BETWEEN starts_on AND ends_on`,[promotionId,businessId,date],tx);
  if (!promo || promo.weekdays.length && !promo.weekdays.includes(new Date(date+'T12:00:00Z').getUTCDay()) ||
      promo.services.length && !promo.services.every(id=>ids.includes(id))) throw new BusinessError('La promoción no aplica a esta selección o fecha.');
  if (promo.kind === 'loyalty') {
    if (actor?.role!=='owner' || !clientId) throw new BusinessError('El propietario debe validar este beneficio en el local.');
    const businessInfo = await business(businessId,tx);
    const visits = await one<{visits:number}>(`SELECT count(*)::int visits FROM appointment a JOIN calendar_entry c ON c.id=a.id
      WHERE a.client_id=$1 AND a.status='completed' AND c.business_id=$2`,[clientId,businessId],tx);
    if (!businessInfo.loyalty_visits || (visits?.visits ?? 0)<businessInfo.loyalty_visits) throw new BusinessError('El cliente aún no reúne las visitas para esta promoción.');
  }
  const discount = promo.kind === 'percent' ? Math.floor(subtotal * promo.amount/100) :
    promo.kind === 'package' ? Math.max(0,subtotal-promo.amount) : promo.amount;
  return {name:promo.title,discount:Math.min(discount,subtotal)};
}
export async function quote(businessId:number,input:BookingInput,actor?:Actor,walkIn=false) {
  if(actor) sameBarber(actor,input.barberId);
  return transaction(async tx=>{
    const start=new Date(input.startsAt);
    const date=day(start);
    const {slots,selection,minutes}=await availability(businessId,{...input,date},tx,{manual:!!actor,walkIn});
    if(!slots.includes(start.toISOString())) throw new BusinessError('Ese horario ya no está disponible.',409);
    const phone=phoneNumber(input.phone);
    const client=actor?.role==='owner'
      ? await one<{id:string}>('SELECT id FROM client WHERE business_id=$1 AND phone=$2',[businessId,phone],tx) : undefined;
    const promotion=await offer(businessId,input.promotionId,client?.id,input.serviceIds,selection!.subtotal,date,tx,actor);
    return {total:selection!.subtotal-promotion.discount,discount:promotion.discount,minutes};
  });
}
export async function reserve(businessId:number,input:BookingInput,actor?:Actor,source:'web'|'phone'|'walk_in'='web') {
  if (actor) sameBarber(actor,input.barberId);
  return transaction(async tx => {
    await lockSchedule(tx,businessId);
    const start = new Date(input.startsAt);
    const date = day(start);
    const {info,slots,minutes,prep,selection} = await availability(businessId,{...input,date},tx,{manual:!!actor,walkIn:source==='walk_in'});
    if (!slots.includes(start.toISOString())) throw new BusinessError('Ese horario ya no está disponible.',409);
    const clientId = await upsertClient(businessId,input.name,input.phone,tx);
    const promotion = await offer(businessId,input.promotionId,clientId,input.serviceIds,selection!.subtotal,date,tx,actor);
    const total=selection!.subtotal-promotion.discount;
    if ((input.expectedTotal!==undefined&&input.expectedTotal!==total)||(input.expectedMinutes!==undefined&&input.expectedMinutes!==minutes)) {
      throw new BusinessError('El precio o la duración cambió. Revisa la reservación de nuevo antes de confirmar.',409);
    }
    const entry = await one<{id:string}>(`INSERT INTO calendar_entry(business_id,barber_id,kind,starts_at,ends_at,occupied_until)
      VALUES ($1,$2,'appointment',$3,$4,$5) RETURNING id`,[businessId,input.barberId,start,new Date(+start+minutes*60_000),new Date(+start+(minutes+prep)*60_000)],tx);
    const id = entry!.id;
    const token = secret();
    const receiptCode = code('CITA');
    const status:Status = source === 'walk_in' ? 'arrived' : actor || info.auto_confirm ? 'confirmed' : 'pending';
    await rows('INSERT INTO appointment(id,client_id,code,token_digest,status,source,promotion_name,discount) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [id,clientId,receiptCode,digest(token),status,source,promotion.name,promotion.discount],tx);
    for (const line of selection!.lines) {
      await rows('INSERT INTO appointment_line(appointment_id,service_id,name,price,minutes) VALUES ($1,$2,$3,$4,$5)',[id,line.id,line.name,line.price,line.minutes],tx);
    }
    await notify(tx,businessId,'Nueva cita · '+longDate(start)+' '+localTime(start),'/admin/agenda?date='+date,input.barberId);
    if (actor) await audit(tx,actor,'appointment.create',id);
    return {token,code:receiptCode,status,total,minutes};
  });
}
const receiptSql = `SELECT a.id,a.code,a.status,b.name barber,c.starts_at,c.ends_at,
  string_agg(l.name,', ' ORDER BY l.name) service, (sum(l.price)-a.discount)::int total
  FROM appointment a JOIN calendar_entry c ON c.id=a.id JOIN barber b ON b.id=c.barber_id
  JOIN appointment_line l ON l.appointment_id=a.id WHERE a.token_digest=$1 GROUP BY a.id,b.id,c.id`;

export function receipt(token:string) {
  return one<Receipt>(receiptSql,[digest(token)]);
}
async function findAppointment(selector:{id:string; actor:Actor}|{token:string},tx:Sql,lock=false) {
  const params = 'token' in selector ? [digest(selector.token)] : [selector.id,selector.actor.business_id];
  const filter = 'token' in selector ? 'a.token_digest=$1' : 'a.id=$1 AND c.business_id=$2';
  const result = await one<{id:string;status:Status;business_id:number;barber_id:string;starts_at:Date;ends_at:Date;occupied_until:Date}>(
    'SELECT a.id,a.status,c.business_id,c.barber_id,c.starts_at,c.ends_at,c.occupied_until FROM appointment a JOIN calendar_entry c ON c.id=a.id WHERE '+filter+(lock?' FOR UPDATE OF a,c':''),params,tx);
  if (!result) throw new BusinessError('No encontramos la cita.',404);
  if ('actor' in selector) sameBarber(selector.actor,result.barber_id);
  return result;
}
function canChange(slot: {status:Status;starts_at:Date},privateLink:boolean) {
  if (!['pending','confirmed'].includes(slot.status) || (privateLink && +slot.starts_at <= Date.now())) {
    throw new BusinessError('Esta cita ya no admite cambios.',409);
  }
}
export async function reschedule(selector:{id:string;actor:Actor}|{token:string},date:string,startsAt?:string) {
  return transaction(async tx => {
    const initial = await findAppointment(selector,tx);
    if (startsAt) await lockSchedule(tx,initial.business_id);
    const slot = startsAt ? await findAppointment(selector,tx,true) : initial;
    const fromLink = 'token' in selector;
    canChange(slot,fromLink);
    const {slots} = await availability(slot.business_id,{barberId:slot.barber_id,date,serviceIds:[]},tx,
      {except:slot.id,manual:!fromLink,snapshot:{minutes:(+slot.ends_at-+slot.starts_at)/60_000,prep:(+slot.occupied_until-+slot.ends_at)/60_000}});
    if (!startsAt) return {slots};
    const start = new Date(startsAt);
    if (!slots.includes(start.toISOString())) throw new BusinessError('Ese horario ya no está disponible.',409);
    const end = new Date(+start+(+slot.ends_at-+slot.starts_at));
    const occupiedUntil = new Date(+start+(+slot.occupied_until-+slot.starts_at));
    await rows('UPDATE calendar_entry SET starts_at=$2, ends_at=$3, occupied_until=$4 WHERE id=$1',[slot.id,start,end,occupiedUntil],tx);
    await rows('UPDATE appointment SET reminded_at=NULL WHERE id=$1',[slot.id],tx);
    await notify(tx,slot.business_id,'Cita reprogramada · '+longDate(start)+' '+localTime(start),'/admin/agenda?date='+date,slot.barber_id);
    if ('actor' in selector) await audit(tx,selector.actor,'appointment.reschedule',slot.id);
    return {slots};
  });
}
export async function changeStatus(selector:{id:string;actor:Actor}|{token:string},target:Status) {
  await transaction(async tx => {
    const initial = await findAppointment(selector,tx);
    await lockSchedule(tx,initial.business_id);
    const slot = await findAppointment(selector,tx,true);
    if ('token' in selector) {
      canChange(slot,true);
      if (target !== 'cancelled') throw new BusinessError('Acción no permitida.',403);
    }
    if (!transitions[slot.status].includes(target)) throw new BusinessError('No se puede cambiar el estado de esta cita.',409);
    await rows('UPDATE appointment SET status=$2 WHERE id=$1',[slot.id,target],tx);
    if (['cancelled','no_show'].includes(target)) await rows('UPDATE calendar_entry SET blocking=false WHERE id=$1',[slot.id],tx);
    if (target==='cancelled') await notify(tx,slot.business_id,'Cita cancelada · '+longDate(slot.starts_at),'/admin/agenda?date='+day(slot.starts_at),slot.barber_id);
    if ('actor' in selector) await audit(tx,selector.actor,'appointment.'+target,slot.id);
  });
}
export async function agenda(actor:Actor,from:string,to:string,barberId?:string,status?:string) {
  if (barberId) sameBarber(actor,barberId);
  if (status && !(status in statuses)) throw new BusinessError('Estado inválido.');
  return rows<Appointment>(`SELECT c.id,c.barber_id,c.kind,c.reason,c.starts_at,c.ends_at,c.occupied_until,b.name barber,
    a.status,a.code,a.client_id,cl.name client,cl.phone,
    coalesce((SELECT sum(price) FROM appointment_line WHERE appointment_id=a.id)-a.discount,0)::int total,
    (SELECT string_agg(name,', ' ORDER BY name) FROM appointment_line WHERE appointment_id=a.id) lines,
    (SELECT id FROM sale WHERE appointment_id=a.id AND void_at IS NULL) sale_id
    FROM calendar_entry c JOIN barber b ON b.id=c.barber_id LEFT JOIN appointment a ON a.id=c.id LEFT JOIN client cl ON cl.id=a.client_id
    WHERE c.business_id=$1 AND c.starts_at<$3 AND c.ends_at>$2 AND ($4::uuid IS NULL OR c.barber_id=$4)
    AND ($5::text IS NULL OR a.status=$5) ORDER BY c.starts_at`,
    [actor.business_id,dateAt(from),dateAt(to),barberId ?? actor.barber_id ?? null,status ?? null]);
}
export async function blockTime(actor:Actor,barberId:string,from:Date,to:Date,reason:string) {
  sameBarber(actor,barberId);
  if (+from>=+to) throw new BusinessError('La hora final debe ser posterior a la inicial.');
  return transaction(async tx => {
    await lockSchedule(tx,actor.business_id);
    await activeBarber(actor.business_id,barberId,tx);
    const block = await one<{id:string}>(`INSERT INTO calendar_entry(business_id,barber_id,kind,starts_at,ends_at,occupied_until,reason)
      VALUES ($1,$2,'block',$3,$4,$4,$5) RETURNING id`,[actor.business_id,barberId,from,to,reason],tx);
    await audit(tx,actor,'schedule.block',block!.id);
  });
}
export async function removeBlock(actor:Actor,id:string) {
  return transaction(async tx => {
    await lockSchedule(tx,actor.business_id);
    const item = await one<{barber_id:string}>("SELECT barber_id FROM calendar_entry WHERE id=$1 AND business_id=$2 AND kind='block'",[id,actor.business_id],tx);
    if (!item) throw new BusinessError('Bloqueo no encontrado.',404);
    sameBarber(actor,item.barber_id);
    await rows('DELETE FROM calendar_entry WHERE id=$1',[id],tx);
    await audit(tx,actor,'schedule.unblock',id);
  });
}
