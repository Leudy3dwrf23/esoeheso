import { z } from 'zod';
import { business } from '@/lib/catalog';
import { availability, changeStatus, quote, reserve, reschedule } from '@/lib/booking';
import { BusinessError, day } from '@/lib/domain';
import { endpoint, readJson } from '@/lib/http';
import { limit, sameOrigin } from '@/lib/security';
import { bookingInput, dateOnly, instant, parse, slotQuery, tokenText } from '@/lib/validation';
import { orderInput, requestOrder } from '@/lib/commerce';

export async function POST(request:Request,{params}:{params:Promise<{action:string}>}) {
  return endpoint(async()=>{
    sameOrigin(request);
    const {action} = await params;
    if (!['slots','reserve','manage','order','quote'].includes(action)) throw new BusinessError('Acción no encontrada.',404);
    await limit(request,'public:'+action,action==='slots'?90:30,60);
    const data = await readJson(request);
    const info = await business();
    if (action==='slots') {
      const {slots} = await availability(info.id,parse(slotQuery,data));
      return {slots};
    }
    if (action==='reserve') {
      await limit(request,'reserve',10,3600);
      return reserve(info.id,parse(bookingInput,data));
    }
    if (action==='quote') return quote(info.id,parse(bookingInput,data));
    if (action==='manage') {
      const value=parse(z.object({token:tokenText, operation:z.enum(['slots','move','cancel']), date:dateOnly.optional(),startsAt:instant.optional()}),data);
      if (value.operation==='cancel') return changeStatus({token:value.token},'cancelled');
      if (value.operation==='slots' && value.date) return reschedule({token:value.token},value.date);
      if (value.operation==='move' && value.startsAt) return reschedule({token:value.token},day(new Date(value.startsAt)),value.startsAt);
    }
    if (action==='order') {
      await limit(request,'order',10,3600);
      return requestOrder(info.id,parse(orderInput,data));
    }
    throw new BusinessError('Acción no encontrada.',404);
  });
}
