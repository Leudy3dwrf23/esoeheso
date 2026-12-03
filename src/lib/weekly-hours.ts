import type { Hours } from './catalog';
import { WEEKDAYS } from './domain';

/** Group consecutive days with exactly the same opening intervals, starting on Monday. */
export function weeklyHours(schedule:Hours[]) {
  const groups:{first:number; last:number; periods:Hours[]}[]=[];
  for(const weekday of [1,2,3,4,5,6,0]) {
    const periods=schedule.filter(h=>h.weekday===weekday).sort((a,b)=>a.open_min-b.open_min);
    const previous=groups.at(-1);
    const matches=previous && periods.length===previous.periods.length && periods.every((p,i)=>
      p.open_min===previous.periods[i].open_min && p.close_min===previous.periods[i].close_min);
    if(matches) previous.last=weekday;
    else groups.push({first:weekday,last:weekday,periods});
  }
  return groups.map(({first,last,periods})=>({
    label:first===last ? WEEKDAYS[first] : WEEKDAYS[first]+' a '+WEEKDAYS[last].toLocaleLowerCase('es-DO'),
    periods,
  }));
}
