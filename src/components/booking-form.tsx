'use client';

import { useState, type FormEvent } from 'react';
import { CalendarDays, Check, Clock3 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Barber, Promotion, Service } from '@/lib/catalog';
import { addDays, day, localTime, money } from '@/lib/domain';
import { api } from '@/lib/client-api';
import { Button, Feedback } from './ui';

type Props={catalog:Service[];team:Barber[];selected?:string;offers?:Promotion[];promotion?:string;maxDays:number;admin?:boolean;today:string};
export function BookingForm({catalog,team,selected,offers=[],promotion,maxDays,admin,today}:Props) {
  const [main,setMain]=useState<string[]>(catalog.some(s=>s.id===selected&&!s.addon)?[selected!]:[]);
  const [addons,setAddons]=useState<string[]>([]);
  const [barber,setBarber]=useState('');
  const [date,setDate]=useState(today);
  const [promo,setPromo]=useState(promotion ?? '');
  const [slots,setSlots]=useState<string[]|null>(null);
  const [slot,setSlot]=useState('');
  const [profile,setProfile]=useState({name:'',phone:'',source:'phone'});
  const [review,setReview]=useState(false);
  const [estimate,setEstimate]=useState<{total:number;discount:number;minutes:number}>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [saved,setSaved]=useState<{token:string;code:string}>();
  const router=useRouter();
  const path=admin?'/api/admin/':'/api/public/';
  const ids=[...main,...addons];
  const selectedLines=catalog.filter(s=>ids.includes(s.id));
  const eligible=team.filter(t=>selectedLines.every(s=>s.barbers.includes(t.id)));
  const chosen=eligible.find(t=>t.id===barber) ?? (eligible.length===1?eligible[0]:undefined);
  const additionOptions=catalog.filter(a=>a.addon && catalog.some(s=>main.includes(s.id)&&s.addons.includes(a.id)));
  const subtotal=selectedLines.reduce((a,s)=>a+s.price,0);
  const minutes=selectedLines.reduce((a,s)=>a+s.minutes,0);
  const offer=offers.find(item=>item.id===promo && item.starts_on<=date && item.ends_on>=date
    && (!item.weekdays.length || item.weekdays.includes(new Date(date+'T12:00:00Z').getUTCDay()))
    && item.services.every(id=>ids.includes(id)));
  const discount=offer?.kind==='percent'?Math.floor(subtotal*offer.amount/100):
    offer?.kind==='package'?Math.max(0,subtotal-offer.amount):Math.min(subtotal,offer?.amount??0);
  function resetTime() { setSlots(null);setSlot('');setReview(false);setError(''); }
  function toggleMain(id:string) {
    const updated=main.includes(id)?main.filter(item=>item!==id):[...main,id];
    setMain(updated);
    setAddons(addons.filter(a=>catalog.some(s=>updated.includes(s.id)&&s.addons.includes(a))));
    resetTime();
  }
  async function findSlots() {
    if(!chosen || !ids.length) return;
    setBusy(true);resetTime();
    try { setSlots((await api<{slots:string[]}>(path+'slots',{barberId:chosen.id,date,serviceIds:ids,source:profile.source})).slots); }
    catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  async function check(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    if (!chosen || !slot || !main.length) {setError('Elige un servicio, un barbero y una hora.');return;}
    if (promo && !offer) {setError('La promoción elegida no aplica a los servicios o a la fecha.');return;}
    setBusy(true);
    try {
      setEstimate(await api(path+'quote',{...profile,barberId:chosen.id,startsAt:slot,serviceIds:ids,promotionId:promo||undefined}));
      setReview(true);
    } catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  async function confirm() {
    if(!chosen || !slot) return;
    setBusy(true);setError('');
    try {
      const result=await api<{token:string;code:string}>(path+'reserve',{...profile,barberId:chosen.id,startsAt:slot,serviceIds:ids,promotionId:promo||undefined,expectedTotal:estimate?.total,expectedMinutes:estimate?.minutes});
      if(admin){setSaved(result);router.refresh();}else router.push('/cita/'+result.token);
    } catch(e){setReview(false);setError((e as Error).message);}
    finally{setBusy(false);}
  }
  if(saved) return <div className="panel-form"><Feedback message={'Cita registrada · '+saved.code}/><Link className="text-link" href={'/cita/'+saved.token} target="_blank">Abrir comprobante privado</Link><Button className="outline" onClick={()=>{setSaved(undefined);resetTime();setProfile({name:'',phone:'',source:'phone'});}}>Registrar otra cita</Button></div>;
  if(!catalog.some(s=>!s.addon)||!team.length) return <p className="feedback">La agenda en línea estará disponible al configurar servicios y barberos.</p>;
  return <form onSubmit={check} className="panel-form">
    {admin&&<label>Origen<select value={profile.source} disabled={busy} onChange={e=>{setProfile({...profile,source:e.target.value});resetTime();}}><option value="phone">Por teléfono</option><option value="walk_in">Cliente sin cita</option></select></label>}
    <fieldset disabled={busy}>
      <legend>Servicios</legend>
      <div className="choice-list">{catalog.filter(s=>!s.addon).map(s=><label className="choice" key={s.id}>
        <input type="checkbox" checked={main.includes(s.id)} disabled={!main.includes(s.id)&&(!s.barbers.some(id=>team.some(t=>t.id===id))||s.incompatible.some(id=>main.includes(id)))} onChange={()=>toggleMain(s.id)}/>
        <span><strong>{s.name}</strong><small>{s.minutes} min</small></span><strong>{money(s.price)}</strong>
      </label>)}</div>
    </fieldset>
    {additionOptions.length>0&&<fieldset disabled={busy}><legend>Adicionales</legend><div className="choice-list">{additionOptions.map(a=><label className="choice" key={a.id}>
      <input type="checkbox" checked={addons.includes(a.id)} onChange={()=>{setAddons(addons.includes(a.id)?addons.filter(id=>id!==a.id):[...addons,a.id]);resetTime();}}/>
      <span>{a.name} <small>{a.minutes} min</small></span><strong>{money(a.price)}</strong>
    </label>)}</div></fieldset>}
    <fieldset disabled={busy}><legend>Fecha y hora</legend><div className="field-grid">
      <label>Barbero<select value={chosen?.id??''} onChange={e=>{setBarber(e.target.value);resetTime();}} required>
        <option value="">Selecciona</option>{eligible.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}
      </select></label>
      <label>Fecha<input type="date" min={today} max={addDays(today,maxDays)} value={date} required onChange={e=>{setDate(e.target.value);resetTime();}}/></label>
    </div>{!eligible.length&&<p className="muted">Ningún barbero realiza esta combinación.</p>}
    <Button className="outline" disabled={!chosen||!main.length||!date||busy} onClick={findSlots}><CalendarDays size={17}/> {busy?'Consultando…':'Consultar horarios'}</Button>
    {slots && (!slots.length?<p className="muted">No hay espacios para esta combinación en la fecha seleccionada.</p>:<div className="chips slots">
      {slots.map(time=><button type="button" aria-pressed={slot===time} key={time} onClick={()=>{setSlot(time);setReview(false);}}>{localTime(time)}</button>)}
    </div>)}</fieldset>
    {!!offers.length&&<label>Promoción<select value={promo} disabled={busy} onChange={e=>{setPromo(e.target.value);setReview(false);}}>
      <option value="">Sin promoción</option>{offers.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
    </select></label>}
    <fieldset disabled={busy}><legend>Datos de la cita</legend><div className="field-grid">
      <label>Nombre<input autoComplete="name" value={profile.name} required minLength={2} maxLength={160} onChange={e=>{setProfile({...profile,name:e.target.value});setReview(false);}}/></label>
      <label>Teléfono<input type="tel" autoComplete="tel" placeholder="809 000 0000" value={profile.phone} required minLength={8} maxLength={30} onChange={e=>{setProfile({...profile,phone:e.target.value});setReview(false);}}/></label>
    </div></fieldset>
    <div className="booking-total"><span><Clock3 size={18}/> {review&&estimate?estimate.minutes:minutes} min</span><strong>{money(review&&estimate?estimate.total:subtotal-discount)}</strong></div>
    {review&&<div className="review"><h3>Revisa tu cita</h3><p>{profile.name} · {profile.phone}</p><p>{chosen?.name} · {date} · {localTime(slot)}</p><p>{selectedLines.map(s=>s.name).join(', ')}</p>{offer&&<p>{offer.title} · {money(estimate?.discount??discount)} de descuento</p>}</div>}
    <Feedback error={error}/>
    {review?<Button className="wide" disabled={busy} onClick={confirm}><Check size={18}/> {busy?'Guardando…':'Confirmar cita'}</Button>:<Button type="submit" className="wide" disabled={busy||!slot}>{busy?'Consultando…':'Revisar reservación'}</Button>}
  </form>;
}

export function RescheduleForm({token,id,maxDays,today=day()}:{token?:string;id?:string;maxDays:number;today?:string}) {
  const [date,setDate]=useState(today);
  const [slots,setSlots]=useState<string[]>();
  const [slot,setSlot]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const router=useRouter();
  async function run(operation:'slots'|'move'|'cancel') {
    if (operation==='cancel' && !window.confirm('¿Confirmas que deseas cancelar la cita?')) return;
    setBusy(true);setError('');setMessage('');
    try {
      const result=await api<{slots?:string[]}>(token?'/api/public/manage':'/api/admin/appointment',{token,id,operation,date,startsAt:slot||undefined});
      if (operation==='slots') {setSlots(result.slots??[]);setSlot('');}
      else {setMessage(operation==='move'?'La cita fue reprogramada.':'La cita fue cancelada.');setSlots(undefined);setSlot('');router.refresh();}
    } catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  return <div className="panel-form">
    <label>Nueva fecha<input type="date" value={date} min={today} max={addDays(today,maxDays)} disabled={busy} onChange={e=>{setDate(e.target.value);setSlots(undefined);setSlot('');}}/></label>
    <Button className="outline" disabled={!date||busy} onClick={()=>run('slots')}>Consultar horarios</Button>
    {slots&&(!slots.length?<p className="muted">No hay horarios disponibles.</p>:<div className="chips slots">{slots.map(item=><button type="button" key={item} aria-pressed={slot===item} onClick={()=>setSlot(item)} disabled={busy}>{localTime(item)}</button>)}</div>)}
    <div className="actions">{slot&&<Button disabled={busy} onClick={()=>run('move')}>Guardar nuevo horario</Button>}{token&&<Button className="danger outline" disabled={busy} onClick={()=>run('cancel')}>Cancelar cita</Button>}</div>
    <Feedback error={error} message={message}/>
  </div>;
}
