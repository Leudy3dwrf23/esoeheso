import { one, rows, type Sql } from './db';
import { BusinessError, day, dateAt } from './domain';

export type Business = {
  id:number; name:string; slogan:string; description:string; address:string; maps_url:string; phone:string;
  whatsapp:string; instagram:string; logo:string|null; hero:string|null; accent:string; dark:string;
  policy:string; faq:{question:string; answer:string}[]; auto_confirm:boolean; preparation:number;
  min_notice:number; max_days:number; loyalty_visits:number; loyalty_reward:string; demo:boolean;
};
export type Service = {
  id:string; name:string; description:string; category:string; price:number; minutes:number; image:string|null;
  active:boolean; position:number; addon:boolean; addons:string[]; incompatible:string[]; barbers:string[];
};
export type Barber = {id:string; name:string; specialty:string; image:string|null; active:boolean};
export type Hours = {id:string; barber_id:string|null; weekday:number; open_min:number; close_min:number; name?:string};
export type Product = {
  id:string; name:string; description:string; category:string; price:number; stock:number; image:string|null;
  cost:number; minimum:number; active:boolean;
};
export type Promotion = {
  id:string; title:string; description:string; kind:'percent'|'fixed'|'package'|'loyalty'; amount:number;
  starts_on:string; ends_on:string; weekdays:number[]; featured:boolean; active:boolean; services:string[];
};
export type Gallery = {id:string; title:string; category:string; image:string; position:number};

export async function business(id?: number, tx?: Sql) {
  const info = await one<Business>('SELECT * FROM business WHERE ($1::int IS NULL OR id=$1) ORDER BY id LIMIT 1',[id ?? null],tx);
  if (!info) throw new BusinessError('El negocio todavía no está configurado.',503);
  return info;
}
export function services(id:number, all=false, tx?:Sql) {
  return rows<Service>(`SELECT s.*,
    ARRAY(SELECT addon_id FROM service_addon WHERE service_id=s.id) AS addons,
    ARRAY(SELECT CASE WHEN service_id=s.id THEN other_id ELSE service_id END FROM service_incompatibility WHERE s.id IN (service_id,other_id)) AS incompatible,
    ARRAY(SELECT barber_id FROM barber_service WHERE service_id=s.id) AS barbers
    FROM service s WHERE business_id=$1 AND ($2 OR active) ORDER BY position,name`,[id,all],tx);
}
export function barbers(id:number, all=false) {
  return rows<Barber>('SELECT * FROM barber WHERE business_id=$1 AND ($2 OR active) ORDER BY name',[id,all]);
}
export function hours(id:number, all=false) {
  return rows<Hours>(`SELECT h.*, b.name FROM hours h LEFT JOIN barber b ON b.id=h.barber_id
    WHERE h.business_id=$1 AND ($2 OR h.barber_id IS NULL) ORDER BY h.weekday,h.open_min`,[id,all]);
}
export function products(id:number, all=false) {
  return rows<Product>(`SELECT id,name,description,category,price,stock,image,
    CASE WHEN $2 THEN cost ELSE 0 END cost, CASE WHEN $2 THEN minimum ELSE 0 END minimum,active
    FROM product WHERE business_id=$1 AND ($2 OR active) ORDER BY name`,[id,all]);
}
export function promotions(id:number, all=false) {
  return rows<Promotion>(`SELECT p.id,p.title,p.description,p.kind,p.amount,p.weekdays,p.featured,p.active,
    p.starts_on::text AS starts_on,p.ends_on::text AS ends_on,
    ARRAY(SELECT service_id FROM promotion_service WHERE promotion_id=p.id) AS services
    FROM promotion p WHERE business_id=$1 AND ($2 OR (active AND ends_on >= $3::date))
    ORDER BY p.featured DESC,p.starts_on,p.title`,[id,all,day()]);
}
export function gallery(id:number) {
  return rows<Gallery>('SELECT * FROM gallery WHERE business_id=$1 ORDER BY position,title',[id]);
}
export function openNow(schedule:Hours[], now = new Date()) {
  const midnight = dateAt(day(now));
  const wd = new Date(day(now)+'T12:00:00Z').getUTCDay();
  const minute = (now.getTime()-midnight.getTime())/60_000;
  return schedule.some(h => h.weekday === wd && h.open_min <= minute && minute < h.close_min);
}
export async function notify(tx:Sql, businessId:number, message:string, href:string, barberId?:string) {
  await rows('INSERT INTO notification(business_id,barber_id,message,href) VALUES ($1,$2,$3,$4)',[businessId,barberId ?? null,message,href],tx);
}
