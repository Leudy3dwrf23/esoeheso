import { test } from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {makeDataSource,db,one,rows,transaction} from '../src/lib/db';
import {availability,agenda,blockTime,changeStatus,quote,receipt,reserve,reschedule} from '../src/lib/booking';
import {adjustStock,cashHistory,closeCash,expense,openCash,recordSale,requestOrder,voidSale} from '../src/lib/commerce';
import {finance,notifications} from '../src/lib/admin-queries';
import {promotions} from '../src/lib/catalog';
import {addDays,dateAt,day} from '../src/lib/domain';
import type {Actor} from '../src/lib/security';

const url=process.env.TEST_DATABASE_URL;
test('PostgreSQL: agenda, permisos, ventas, inventario y caja', {skip:!url && 'Define TEST_DATABASE_URL para PostgreSQL de pruebas.'}, async t=>{
  assert.match(new URL(url!).pathname, /(?:_test|_tests)$/,'Usa una base desechable cuyo nombre termine en _test o _tests.');
  process.env.DATABASE_URL=url;
  const disposable=await makeDataSource(url!).initialize();
  try{await disposable.runMigrations();}finally{await disposable.destroy();}
  const source=await db();
  t.after(()=>source.destroy());
  const [businessId,owner,worker,first,second,cut,product]=await transaction(async tx=>{
    const biz=(await one<{id:number}>(`INSERT INTO business(name,address,maps_url,preparation,min_notice,max_days,auto_confirm)
      VALUES ('Prueba de integración','Santiago','https://example.test',10,0,30,false) RETURNING id`,[],tx))!.id;
    const ids=[randomUUID(),randomUUID(),randomUUID(),randomUUID(),randomUUID(),randomUUID()];
    const [ownerId,workerId,first,second,cut,product]=ids;
    for(const id of [first,second]) await rows("INSERT INTO barber(id,business_id,name) VALUES ($1,$2,'Barbero de prueba')",[id,biz],tx);
    const owner:Actor={id:ownerId,business_id:biz,barber_id:null,role:'owner',name:'Prueba'};
    const worker:Actor={id:workerId,business_id:biz,barber_id:second,role:'barber',name:'Prueba'};
    for(const item of [owner,worker]) await rows(`INSERT INTO account(id,business_id,barber_id,email,name,password_hash,role)
      VALUES ($1,$2,$3,$4,'Prueba','unused-in-test',$5)`,[item.id,biz,item.barber_id,item.id+'@example.test',item.role],tx);
    await rows('INSERT INTO hours(business_id,weekday,open_min,close_min) SELECT $1,wd,540,1020 FROM generate_series(0,6) wd',[biz],tx);
    await rows("INSERT INTO service(id,business_id,name,price,minutes) VALUES ($1,$2,'Corte de prueba',70000,30)",[cut,biz],tx);
    for(const id of [first,second]) await rows('INSERT INTO barber_service VALUES ($1,$2)',[id,cut],tx);
    await rows("INSERT INTO product(id,business_id,name,cost,price,stock,minimum) VALUES ($1,$2,'Producto de prueba',10000,30000,2,1)",[product,biz],tx);
    return [biz,owner,worker,first,second,cut,product] as const;
  });

  const date=addDays(day(),1);
  const data={name:'Cliente de prueba',phone:'(809) 555-0100',barberId:first,serviceIds:[cut],startsAt:dateAt(date,540).toISOString()};
  let token='';
  let appointment='';
  await t.test('una sola cita gana una reserva simultánea, y el token se guarda resumido',async()=>{
    const results=await Promise.allSettled([reserve(businessId,data),reserve(businessId,data)]);
    assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
    const good=results.find(x=>x.status==='fulfilled')!;
    token=good.value.token;
    const saved=await receipt(token);
    assert.equal(saved?.status,'pending');
    appointment=saved!.id;
    assert.notEqual((await one<{token_digest:string}>('SELECT token_digest FROM appointment WHERE id=$1',[appointment]))?.token_digest,token);
    assert.equal(await receipt('x'.repeat(43)),undefined);
    assert.equal((await availability(businessId,{...data,date})).slots[0],dateAt(date,585).toISOString());
    await assert.rejects(()=>rows(`INSERT INTO calendar_entry(business_id,barber_id,kind,starts_at,ends_at,occupied_until)
      VALUES ($1,$2,'block',$3,$4,$4)`,[businessId,first,dateAt(date,565),dateAt(date,580)]),{code:'23P01'});
  });
  await t.test('permisos, bloqueos, reprogramación y snapshots',async()=>{
    assert.deepEqual(await agenda(worker,date,addDays(date,1)),[]);
    await assert.rejects(()=>agenda(worker,date,addDays(date,1),first),{status:403});
    await assert.rejects(()=>changeStatus({id:appointment,actor:worker},'confirmed'),{status:403});
    await assert.rejects(()=>blockTime(worker,first,dateAt(date,600),dateAt(date,690),'Bloqueo'),{status:403});
    await blockTime(owner,first,dateAt(date,600),dateAt(date,690),'Almuerzo');
    const move=await reschedule({token},date);
    assert.ok(move.slots.includes(dateAt(date,540).toISOString()));
    assert.ok(!move.slots.includes(dateAt(date,585).toISOString()));
    await rows('UPDATE service SET price=88000,minutes=60 WHERE id=$1',[cut]);
    await reschedule({token},date,dateAt(date,690).toISOString());
    assert.equal((await receipt(token))?.total,70000);
    assert.equal(+(await receipt(token))!.ends_at-+(await receipt(token))!.starts_at,30*60_000);
    const elsewhere=await reserve(businessId,{...data,phone:'+1 809 555 0100',barberId:second});
    assert.equal((await one<{count:number}>('SELECT count(*)::int FROM client WHERE business_id=$1',[businessId]))?.count,1);
    await changeStatus({token:elsewhere.token},'cancelled');
    assert.equal((await receipt(elsewhere.token))?.status,'cancelled');
    for(const next of ['confirmed','arrived','in_progress','completed'] as const) await changeStatus({id:appointment,actor:owner},next);
    assert.ok((await notifications(owner)).some(n=>n.message.includes('reprogramada')));
    assert.ok(!(await notifications(worker)).some(n=>n.message.includes('reprogramada')));
  });
  await t.test('una oferta publicada se consulta y se aplica al revisar la cita',async()=>{
    const promo=(await one<{id:string}>(`INSERT INTO promotion(business_id,title,description,kind,amount,starts_on,ends_on)
      VALUES ($1,'Oferta de prueba','Descuento ilustrativo','percent',10,$2,$3) RETURNING id`,[businessId,day(),addDays(date,1)]))!;
    assert.equal((await promotions(businessId))[0].starts_on,day());
    const input={...data,startsAt:dateAt(date,780).toISOString(),promotionId:promo.id};
    const expected=await quote(businessId,input);
    assert.equal(expected.total,79200);
    assert.equal(expected.discount,8800);
    await assert.rejects(()=>reserve(businessId,{...input,expectedTotal:70000}),{status:409});
    const result=await reserve(businessId,{...input,expectedTotal:expected.total});
    assert.equal(result.total,expected.total);
    await changeStatus({token:result.token},'cancelled');
  });
  await t.test('el cobro concurrente registra una venta, revierte stock y cuadra caja',async()=>{
    await openCash(owner,10000);
    const input={requestKey:randomUUID(),appointmentId:appointment,products:[{id:product,quantity:1}],services:[],discount:0,payments:[
      {method:'cash' as const,amount:60000},{method:'transfer' as const,amount:40000}]};
    const attempts=await Promise.allSettled([recordSale(owner,input),recordSale(owner,{...input,requestKey:randomUUID()})]);
    assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);
    const success=attempts.find(x=>x.status==='fulfilled')!.value;
    if(attempts[0].status==='fulfilled') assert.equal((await recordSale(owner,input)).id,success.id);
    assert.equal(Number((await cashHistory(businessId))[0].expected),70000);
    await assert.rejects(()=>adjustStock(owner,product,-2,'Ajuste inválido'),{status:409});
    assert.equal((await one<{stock:number}>('SELECT stock FROM product WHERE id=$1',[product]))?.stock,1);
    assert.ok((await notifications(owner)).some(n=>n.message.includes('Inventario bajo')));
    await voidSale(owner,success.id,'Devolución total de prueba');
    assert.equal((await one<{stock:number}>('SELECT stock FROM product WHERE id=$1',[product]))?.stock,2);
    await expense(owner,2000,'Insumos','Gasto de prueba','cash');
    const pickup=await requestOrder(businessId,{name:data.name,phone:data.phone,items:[{id:product,quantity:2}]});
    assert.equal(pickup.total,60000);
    const order=(await one<{id:string}>('SELECT id FROM pickup_order WHERE code=$1',[pickup.code]))!;
    await recordSale(owner,{requestKey:randomUUID(),orderId:order.id,products:[],services:[],discount:0,payments:[{method:'card',amount:60000}]});
    assert.equal((await one<{stock:number}>('SELECT stock FROM product WHERE id=$1',[product]))?.stock,0);
    await closeCash(owner,8000);
    const cash=(await cashHistory(businessId))[0];
    assert.equal(Number(cash.expected),8000);
    assert.equal(cash.counted,8000);
    const report=await finance(businessId,day(),addDays(day(),1));
    assert.equal(Number(report.current.revenue),160000);
    assert.equal(Number(report.current.refunds),100000);
    assert.equal(Number(report.current.expenses),2000);
    assert.equal(Number(report.current.cost),20000);
  });
});
