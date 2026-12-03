import {test} from 'node:test';
import assert from 'node:assert/strict';
import {firstAvailableDay,freeSlots,selectServices} from '../src/lib/availability';
import {weeklyHours} from '../src/lib/weekly-hours';
import {dateAt,day,phoneNumber} from '../src/lib/domain';
import type {Service} from '../src/lib/catalog';

const date='2026-11-25';
const window={id:'h',weekday:3,barber_id:null,open_min:540,close_min:660};
const base={date,windows:[window],occupied:[],minutes:30,prep:10,notice:30,maxDays:7,now:dateAt(date,540)};
test('los turnos respetan hora local, antelación, preparación y límites inclusivos',()=>{
  assert.deepEqual(freeSlots(base),[570,585,600,615].map(n=>dateAt(date,n).toISOString()));
  assert.equal(day(new Date('2026-11-26T02:59:59Z')),date);
  assert.equal(freeSlots({...base,date:'2026-12-03'}).length,0);
  assert.equal(freeSlots({...base,date:'2026-11-24'}).length,0);
});
test('las citas y bloqueos permiten intervalos adyacentes y conservan el descanso',()=>{
  const slots=freeSlots({...base,notice:0,minutes:20,prep:10,windows:[window,{...window,open_min:720,close_min:760}],
    occupied:[{start:+dateAt(date,570),end:+dateAt(date,615)}]});
  assert.deepEqual(slots,[540,615,630,720].map(n=>dateAt(date,n).toISOString()));
});
test('las combinaciones suman los adicionales y validan sus relaciones',()=>{
  const item:Service={id:'cut',name:'Corte',category:'',description:'',minutes:30,price:70000,image:null,
    active:true,position:0,addon:false,addons:['wash'],incompatible:['other'],barbers:['a']};
  const wash:Service={...item,id:'wash',addon:true,addons:[],incompatible:[],minutes:10,price:20000};
  const other:Service={...item,id:'other',addons:[],incompatible:['cut']};
  assert.equal(selectServices([item,wash],['cut','wash'],'a').subtotal,90000);
  assert.equal(selectServices([item,wash],['cut','wash'],'a').minutes,40);
  assert.throws(()=>selectServices([item,wash],['wash'],'a'));
  assert.throws(()=>selectServices([item,other],['cut','other'],'a'));
  assert.throws(()=>selectServices([item],['cut'],'b'));
});
test('formatos dominicanos equivalentes convergen en un mismo teléfono',()=>{
  assert.equal(phoneNumber('(809) 555-0100'),phoneNumber('+1 809 555 0100'));
  assert.equal(phoneNumber('+34 600 000 001'),'34600000001');
  assert.throws(()=>phoneNumber('809-ABCD-000'));
});
test('una visita sin cita puede comenzar en el minuto actual si cabe en la jornada',()=>{
  const now=dateAt(date,544);
  const occupied=[{start:+dateAt(date,540),end:+dateAt(date,543)}];
  const [first,second]=freeSlots({...base,now,occupied,manual:true,walkIn:true});
  assert.equal(first,dateAt(date,544).toISOString());
  assert.equal(second,dateAt(date,543).toISOString());
});

test('la portada ofrece las primeras tres horas distintas del equipo en el primer día disponible',()=>{
  const morning={...window,weekday:4};
  const next='2026-11-26';
  const result=firstAvailableDay([
    {barberId:'a',windows:[morning],occupied:[{start:+dateAt(next,540),end:+dateAt(next,585)}]},
    {barberId:'b',windows:[morning],occupied:[]},
  ],base,3);
  assert.deepEqual(result,[540,555,570].map(n=>({date:next,start:dateAt(next,n).toISOString(),barberId:'b'})));
  assert.deepEqual(firstAvailableDay([],base,3),[]);
});

test('el horario semanal agrupa días consecutivos y conserva las pausas entre turnos',()=>{
  const periods=[1,2,3,4,5].flatMap(weekday=>[
    {...window,weekday,open_min:840,close_min:1080},{...window,weekday,open_min:540,close_min:780},
  ]);
  const result=weeklyHours(periods);
  assert.deepEqual(result.map(row=>row.label),['Lunes a viernes','Sábado a domingo']);
  assert.deepEqual(result[0].periods.map(p=>[p.open_min,p.close_min]),[[540,780],[840,1080]]);
  assert.deepEqual(result[1].periods,[]);
});
