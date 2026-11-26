import {z} from 'zod';
import { hash } from 'bcryptjs';
import { rows,one,transaction,type Sql } from './db';
import { BusinessError,phoneNumber } from './domain';
import { lockSchedule } from './booking';
import { audit,type Actor } from './security';
import { cents,dateOnly,description,httpsUrl,imagePath,parse,shortText,uuid } from './validation';

const optionalText=z.string().trim().max(160);
const optionalUrl=z.union([z.literal(''),httpsUrl]);
const color=z.string().regex(/^#[0-9a-fA-F]{6}$/);
const ids=z.array(uuid).max(100).refine(items=>new Set(items).size===items.length);
const dayIndex=z.number().int().min(0).max(6);
const editorImage=imagePath.default(null);
const config=z.object({
  name:shortText,slogan:optionalText,description,phone:z.string().max(30),whatsapp:z.string().max(30),instagram:optionalUrl,
  address:shortText,mapsUrl:httpsUrl,logo:editorImage,hero:editorImage,accent:color,dark:color,policy:description,
  faq:z.array(z.object({question:shortText,answer:description.min(1)})).max(20),autoConfirm:z.boolean(),
  preparation:z.number().int().min(0).max(60), minNotice:z.number().int().min(0).max(10080),
  maxDays:z.number().int().min(1).max(365),loyaltyVisits:z.number().int().min(0).max(1000),loyaltyReward:optionalText,demo:z.boolean(),
});
const serviceInput=z.object({id:uuid.optional(),name:shortText,description,category:optionalText,price:cents,
  minutes:z.number().int().min(5).max(720),position:z.number().int().min(0).max(999),image:editorImage,
  active:z.boolean(),addon:z.boolean(),barbers:ids,addons:ids,incompatible:ids,
});
const barber=z.object({id:uuid.optional(),name:shortText,specialty:optionalText,image:editorImage,active:z.boolean()});
const product=z.object({id:uuid.optional(),name:shortText,description,category:optionalText,cost:cents,price:cents,
  minimum:z.number().int().min(0).max(10000),image:editorImage,active:z.boolean(),
});
const galleryInput=z.object({id:uuid.optional(),title:shortText,category:shortText,image:imagePath.unwrap(),position:z.number().int().min(0).max(999)});
const promotion=z.object({id:uuid.optional(),title:shortText,description,kind:z.enum(['percent','fixed','package','loyalty']),amount:cents,
  startsOn:dateOnly,endsOn:dateOnly,weekdays:z.array(dayIndex).max(7),featured:z.boolean(),active:z.boolean(),services:ids,
}).refine(o=>o.startsOn<=o.endsOn && (o.kind!=='percent'||o.amount>=1&&o.amount<=100) && (o.kind!=='package'||o.services.length>0));
const hours=z.object({id:uuid.optional(),barberId:uuid.nullable(),weekday:dayIndex,openMin:z.number().int().min(0).max(1439),
  closeMin:z.number().int().min(1).max(1440),
}).refine(h=>h.openMin<h.closeMin);
const privateImage=z.string().regex(/^\/api\/client-image\/[a-f0-9-]{36}\.webp$/).nullable();

type Entity='service'|'barber'|'product'|'gallery'|'promotion'|'hours'|'client';
async function save(tx:Sql,table:Entity,businessId:number,id:string|undefined,columns:Record<string,unknown>) {
  const pairs=Object.entries(columns);
  const values=pairs.map(([,value])=>value);
  const sets=pairs.map(([k],i)=>k+'=$'+(i+2));
  const keys=pairs.map(([k])=>k).join(',');
  const args=pairs.map((_,i)=>'$'+(i+2)).join(',');
  const result=id
    ? await one<{id:string}>(`UPDATE ${table} SET ${sets} WHERE business_id=$1 AND id=$${values.length+2} RETURNING id`,[businessId,...values,id],tx)
    : await one<{id:string}>(`INSERT INTO ${table}(business_id,${keys}) VALUES ($1,${args}) RETURNING id`,[businessId,...values],tx);
  if(!result) throw new BusinessError('El registro no existe.',404);
  return result.id;
}
async function verifyIds(tx:Sql,table:'barber'|'service',businessId:number,ids:string[],where='') {
  if(!ids.length) return;
  const allowed=await rows<{id:string}>(`SELECT id FROM ${table} WHERE business_id=$1 AND id=ANY($2::uuid[]) ${where}`,[businessId,ids],tx);
  if(allowed.length!==new Set(ids).size) throw new BusinessError('Alguna opción pertenece a otro catálogo o no es compatible.');
}
export async function editConfig(actor:Actor,action:string,data:unknown) {
  const businessId=actor.business_id;
  return transaction(async tx=>{
    let id:string;
    switch(action) {
      case 'business': {
        await lockSchedule(tx,businessId);
        const v=parse(config,data);
        await rows(`UPDATE business SET name=$2,slogan=$3,description=$4,phone=$5,whatsapp=$6,instagram=$7,address=$8,maps_url=$9,
          logo=$10,hero=$11,accent=$12,dark=$13,policy=$14,faq=$15,auto_confirm=$16,preparation=$17,min_notice=$18,
          max_days=$19,loyalty_visits=$20,loyalty_reward=$21,demo=$22 WHERE id=$1`,
          [businessId,v.name,v.slogan,v.description,v.phone?phoneNumber(v.phone):'',v.whatsapp?phoneNumber(v.whatsapp):'',v.instagram,v.address,v.mapsUrl,
            v.logo,v.hero,v.accent,v.dark,v.policy,JSON.stringify(v.faq),v.autoConfirm,v.preparation,v.minNotice,v.maxDays,v.loyaltyVisits,v.loyaltyReward,v.demo],tx);
        id=String(businessId);
        break;
      }
      case 'service': {
        await lockSchedule(tx,businessId);
        const v=parse(serviceInput,data);
        if(v.addon&&v.addons.length || v.id&&(v.addons.includes(v.id)||v.incompatible.includes(v.id))) throw new BusinessError('Revisa los servicios relacionados.');
        await verifyIds(tx,'barber',businessId,v.barbers);
        await verifyIds(tx,'service',businessId,v.addons,'AND addon');
        await verifyIds(tx,'service',businessId,v.incompatible,'AND NOT addon');
        id=await save(tx,'service',businessId,v.id,{name:v.name,description:v.description,category:v.category,price:v.price,minutes:v.minutes,position:v.position,image:v.image,active:v.active,addon:v.addon});
        await rows('DELETE FROM barber_service WHERE service_id=$1',[id],tx);
        await rows('INSERT INTO barber_service SELECT unnest($2::uuid[]),$1',[id,v.barbers],tx);
        await rows('DELETE FROM service_addon WHERE service_id=$1 OR (addon_id=$1 AND NOT $2)',[id,v.addon],tx);
        await rows('INSERT INTO service_addon SELECT $1,unnest($2::uuid[])',[id,v.addons],tx);
        await rows('DELETE FROM service_incompatibility WHERE service_id=$1 OR other_id=$1',[id],tx);
        await rows('INSERT INTO service_incompatibility SELECT $1,unnest($2::uuid[])',[id,v.incompatible],tx);
        break;
      }
      case 'barber': {
        await lockSchedule(tx,businessId);
        const v=parse(barber,data);
        id=await save(tx,'barber',businessId,v.id,{name:v.name,specialty:v.specialty,image:v.image,active:v.active});
        break;
      }
      case 'barber-login': {
        const v=parse(z.object({barberId:uuid,email:z.email().max(200),password:z.string().min(12).max(72).refine(s=>Buffer.byteLength(s)<=72)}),data);
        const item=await one<{name:string}>('SELECT name FROM barber WHERE business_id=$1 AND id=$2',[businessId,v.barberId],tx);
        if(!item) throw new BusinessError('Barbero no encontrado.',404);
        const account=await one<{id:string}>(`INSERT INTO account(business_id,barber_id,email,name,password_hash,role) VALUES ($1,$2,$3,$4,$5,'barber')
          RETURNING id`,[businessId,v.barberId,v.email.toLowerCase(),item.name,await hash(v.password,12)],tx);
        id=account!.id;
        break;
      }
      case 'barber-access': {
        const v=parse(z.object({id:uuid,active:z.boolean()}),data);
        const account=await one<{id:string}>(`UPDATE account SET active=$3 WHERE business_id=$1 AND id=$2 AND role='barber' RETURNING id`,[businessId,v.id,v.active],tx);
        if(!account) throw new BusinessError('Cuenta no encontrada.',404);
        id=account.id;
        if(!v.active) await rows('DELETE FROM session WHERE account_id=$1',[id],tx);
        break;
      }
      case 'hours': {
        await lockSchedule(tx,businessId);
        const v=parse(hours,data);
        if(v.barberId) await verifyIds(tx,'barber',businessId,[v.barberId]);
        id=await save(tx,'hours',businessId,v.id,{barber_id:v.barberId,weekday:v.weekday,open_min:v.openMin,close_min:v.closeMin});
        break;
      }
      case 'product': {
        const v=parse(product,data);
        id=await save(tx,'product',businessId,v.id,{name:v.name,description:v.description,category:v.category,cost:v.cost,price:v.price,minimum:v.minimum,image:v.image,active:v.active});
        break;
      }
      case 'gallery': {
        const v=parse(galleryInput,data);
        id=await save(tx,'gallery',businessId,v.id,{title:v.title,category:v.category,image:v.image,position:v.position});
        break;
      }
      case 'promotion': {
        await lockSchedule(tx,businessId);
        const v=parse(promotion,data);
        await verifyIds(tx,'service',businessId,v.services);
        id=await save(tx,'promotion',businessId,v.id,{title:v.title,description:v.description,kind:v.kind,amount:v.amount,
          starts_on:v.startsOn,ends_on:v.endsOn,weekdays:[...new Set(v.weekdays)],featured:v.featured,active:v.active});
        await rows('DELETE FROM promotion_service WHERE promotion_id=$1',[id],tx);
        await rows('INSERT INTO promotion_service SELECT $1,unnest($2::uuid[])',[id,v.services],tx);
        break;
      }
      case 'client': {
        const v=parse(z.object({id:uuid.optional(),name:shortText,phone:z.string().min(8).max(30),notes:description,image:privateImage}),data);
        id=await save(tx,'client',businessId,v.id,{name:v.name,phone:phoneNumber(v.phone),notes:v.notes,image:v.image});
        break;
      }
      case 'delete-gallery': case 'delete-hours': {
        const v=parse(z.object({id:uuid}),data);
        const table=action==='delete-gallery'?'gallery':'hours';
        if(table==='hours') await lockSchedule(tx,businessId);
        const item=await one(`DELETE FROM ${table} WHERE id=$1 AND business_id=$2 RETURNING id`,[v.id,businessId],tx);
        if(!item) throw new BusinessError('El registro ya no existe.',404);
        id=v.id;
        break;
      }
      default: throw new BusinessError('Acción no encontrada.',404);
    }
    await audit(tx,actor,action+'.save',id);
    return {id};
  });
}
