import {z} from 'zod';
import {availability, blockTime, changeStatus, quote, removeBlock, reserve, reschedule} from '@/lib/booking';
import {BusinessError,day,statuses} from '@/lib/domain';
import {endpoint,readJson} from '@/lib/http';
import {limit,login,logout,requireUser,sameBarber,sameOrigin} from '@/lib/security';
import {bookingInput,cents,dateOnly,description,instant,parse,shortText,slotQuery,uuid} from '@/lib/validation';
import {adjustStock,closeCash,expense,openCash,orderState,recordSale,saleInput,voidSale} from '@/lib/commerce';
import {editConfig} from '@/lib/admin-config';
import {rows} from '@/lib/db';

const payment=z.enum(['cash','transfer','card']);
const source=z.enum(['phone','walk_in']).default('phone');
export async function POST(request:Request,{params}:{params:Promise<{action:string}>}){
  return endpoint(async()=>{
    sameOrigin(request);
    const {action}=await params;
    const data=await readJson(request);
    if(action==='login') {
      await limit(request,'login',20,900);
      const v=parse(z.object({email:z.email().max(200),password:z.string().min(1).max(72).refine(value=>Buffer.byteLength(value)<=72)}),data);
      await limit(request,'login-email',8,900,v.email.toLowerCase());
      return login(v.email,v.password);
    }
    if(action==='logout') return logout();
    const actor=await requireUser(!['slots','quote','reserve','appointment','block','unblock','notification-read'].includes(action));
    await limit(request,'admin',180,60,actor.id);
    switch(action) {
      case 'slots': {
        const input=parse(slotQuery.extend({source}),data);
        sameBarber(actor,input.barberId);
        const {slots}=await availability(actor.business_id,input,undefined,{manual:true,walkIn:input.source==='walk_in'});
        return {slots};
      }
      case 'reserve': {
        const input=parse(bookingInput.extend({source}),data);
        return reserve(actor.business_id,input,actor,input.source);
      }
      case 'quote': {
        const input=parse(bookingInput.extend({source}),data);
        return quote(actor.business_id,input,actor,input.source==='walk_in');
      }
      case 'appointment':{
        const v=parse(z.object({id:uuid,operation:z.enum(['status','slots','move']),status:z.enum(Object.keys(statuses) as [keyof typeof statuses,...(keyof typeof statuses)[]]).optional(),date:dateOnly.optional(),startsAt:instant.optional()}),data);
        const selector={id:v.id,actor};
        if(v.operation==='status'&&v.status) return changeStatus(selector,v.status);
        if(v.operation==='slots'&&v.date) return reschedule(selector,v.date);
        if(v.operation==='move'&&v.startsAt) return reschedule(selector,day(new Date(v.startsAt)),v.startsAt);
        throw new BusinessError('Faltan datos de la cita.');
      }
      case 'block': {
        const v=parse(z.object({barberId:uuid,from:instant,to:instant,reason:shortText}),data);
        return blockTime(actor,v.barberId,new Date(v.from),new Date(v.to),v.reason);
      }
      case 'unblock': return removeBlock(actor,parse(z.object({id:uuid}),data).id);
      case 'stock': {
        const v=parse(z.object({id:uuid,quantity:z.number().int().min(-10000).max(10000).refine(n=>n!==0),reason:shortText}),data);
        return adjustStock(actor,v.id,v.quantity,v.reason);
      }
      case 'sale': return recordSale(actor,parse(saleInput,data));
      case 'void-sale': {
        const v=parse(z.object({id:uuid,reason:shortText.min(4)}),data);
        return voidSale(actor,v.id,v.reason);
      }
      case 'cash-open': return openCash(actor,parse(z.object({amount:cents}),data).amount);
      case 'cash-close': return closeCash(actor,parse(z.object({amount:cents}),data).amount);
      case 'expense': {
        const v=parse(z.object({amount:cents.min(1),category:shortText,description:description.min(1),method:payment}),data);
        return expense(actor,v.amount,v.category,v.description,v.method);
      }
      case 'order-state': {
        const v=parse(z.object({id:uuid,status:z.enum(['ready','cancelled'])}),data);
        return orderState(actor,v.id,v.status);
      }
      case 'notification-read': {
        const v=parse(z.object({id:uuid.optional()}),data);
        await rows(`INSERT INTO notification_read(notification_id,account_id) SELECT id,$1 FROM notification
          WHERE business_id=$2 AND ($3::uuid IS NULL OR barber_id=$3) AND ($4::uuid IS NULL OR id=$4) ON CONFLICT DO NOTHING`,
          [actor.id,actor.business_id,actor.role==='owner'?null:actor.barber_id,v.id??null]);
        return;
      }
      default:return editConfig(actor,action,data);
    }
  });
}
