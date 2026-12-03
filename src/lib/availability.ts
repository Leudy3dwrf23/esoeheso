import { addDays, BusinessError, dateAt, day } from './domain';
import type { Hours, Service } from './catalog';

export function selectServices(catalog: Service[], ids: string[], barberId: string) {
  const selected = ids.map(id => catalog.find(s => s.id === id && s.active && s.barbers.includes(barberId)));
  if (selected.some(s => !s)) throw new BusinessError('Algún servicio no está disponible con este barbero.');
  const lines = selected as Service[];
  const main = lines.filter(s => !s.addon);
  if (!main.length || lines.some(s => s.addon && !main.some(parent => parent.addons.includes(s.id)))) {
    throw new BusinessError('Selecciona un servicio principal compatible con los adicionales.');
  }
  if (lines.some(s => s.incompatible.some(id => ids.includes(id)))) throw new BusinessError('Los servicios seleccionados no son compatibles entre sí.');
  return {
    lines,
    minutes: lines.reduce((total,s) => total+s.minutes,0),
    subtotal: lines.reduce((total,s) => total+s.price,0),
  };
}
export type Interval = { start: number; end: number };
type SlotRules = { minutes:number; prep:number; notice:number; maxDays:number; now:Date };

export function firstAvailableDay(
  calendars:{barberId:string; windows:Hours[]; occupied:Interval[]}[],
  rules:SlotRules,
  days:number,
) {
  const today=day(rules.now);
  for(let offset=0;offset<days;offset++) {
    const date=addDays(today,offset);
    const weekday=new Date(date+'T12:00:00Z').getUTCDay();
    const byTime=new Map<string,string>();
    for(const calendar of calendars) {
      const windows=calendar.windows.filter(w=>w.weekday===weekday);
      const slots=freeSlots({...rules,date,windows,occupied:calendar.occupied});
      for(const start of slots.slice(0,3)) {
        if(!byTime.has(start)) byTime.set(start,calendar.barberId);
      }
    }
    if(byTime.size) {
      return [...byTime.keys()].sort().slice(0,3).map(start=>({date,start,barberId:byTime.get(start)!}));
    }
  }
  return [];
}

export function freeSlots(options: {
  date: string; windows: Hours[]; occupied: Interval[]; minutes: number; prep: number;
  notice: number; maxDays:number; now: Date; manual?:boolean; walkIn?:boolean;
}) {
  const { date, windows, occupied, minutes, prep, notice, maxDays, now, manual,walkIn } = options;
  if (date < day(now) || date > addDays(day(now), maxDays)) return [];
  const midnight = dateAt(date).getTime();
  const min = now.getTime() + (manual ? -15 : notice)*60_000;
  const duration = (minutes+prep)*60_000;
  const available = new Set<number>();
  const fits=(minute:number)=>occupied.every(item=>{
    const start=midnight+minute*60_000;
    return start>=item.end||start+duration<=item.start;
  });
  for (const window of windows) {
    for (let minute = window.open_min; minute+minutes+prep <= window.close_min; minute += 15) {
      const start = midnight+minute*60_000;
      if (start >= min && fits(minute)) available.add(start);
    }
    if(walkIn&&date===day(now)) {
      const current=Math.floor((+now-midnight)/60_000);
      for(let minute=Math.max(window.open_min,current-10);minute<=Math.min(current,window.close_min-minutes-prep);minute++){
        if(fits(minute)) available.add(midnight+minute*60_000);
      }
    }
  }
  return [...available].sort((a,b) => {
    if(walkIn&&a<=+now&&b<=+now) return b-a;
    return a-b;
  }).map(value => new Date(value).toISOString());
}
