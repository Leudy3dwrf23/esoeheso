'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Clock3 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Barber, Promotion, Service } from '@/lib/catalog';
import { addDays, BusinessError, day, localTime, longDate, money, phoneNumber } from '@/lib/domain';
import { api } from '@/lib/client-api';
import { Button, Feedback } from './ui';
import './booking-form.css';

export type InitialSchedule = {
  barberId: string;
  date: string;
  slots: string[];
  selectedSlot?: string;
  notice?: string;
};

type Props = {
  catalog: Service[];
  team: Barber[];
  selected?: string;
  offers?: Promotion[];
  promotion?: string;
  maxDays: number;
  admin?: boolean;
  today: string;
  initialSchedule?: InitialSchedule;
  defaultDate?: string;
  defaultBarber?: string;
};

type Estimate = { total: number; minutes: number; discount: number };
type SavedBooking = { token: string; code: string };
const steps = ['Servicios', 'Horario', 'Datos', 'Revisión'] as const;

export function BookingForm({catalog, team, selected, offers = [], promotion, maxDays, admin, today, initialSchedule, defaultDate, defaultBarber}: Props) {
  const initialService = catalog.find(service => service.id === selected && !service.addon);
  const [serviceIds, setServiceIds] = useState<string[]>(initialService ? [initialService.id] : []);
  const [barber, setBarber] = useState(initialSchedule?.barberId ?? defaultBarber ?? '');
  const [date, setDate] = useState(initialSchedule?.date ?? defaultDate ?? today);
  const [slots, setSlots] = useState<string[] | null>(initialSchedule?.slots ?? null);
  const [slot, setSlot] = useState(initialSchedule?.selectedSlot ?? '');
  const [promo, setPromo] = useState(promotion ?? '');
  const [profile, setProfile] = useState({name:'', phone:'', source:'phone'});
  const [step, setStep] = useState(initialSchedule?.selectedSlot ? 2 : initialSchedule ? 1 : 0);
  const [estimate, setEstimate] = useState<Estimate>();
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(initialSchedule?.notice ?? '');
  const [phoneError, setPhoneError] = useState('');
  const [saved, setSaved] = useState<SavedBooking>();
  const requestNumber = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const phoneField = useRef<HTMLInputElement>(null);
  const previousStep = useRef(step);
  const router = useRouter();

  useEffect(() => {
    if (previousStep.current !== step) heading.current?.focus();
    previousStep.current = step;
  }, [step]);

  const path = admin ? '/api/admin/' : '/api/public/';
  const lastDate = addDays(today, maxDays);
  const lines = catalog.filter(service => serviceIds.includes(service.id));
  const primary = lines.filter(service => !service.addon);
  const eligible = team.filter(member => lines.every(service => service.barbers.includes(member.id)));
  const chosen = eligible.find(member => member.id === barber) ?? (eligible.length === 1 ? eligible[0] : undefined);
  const additions = catalog.filter(service => service.addon && primary.some(item => item.addons.includes(service.id)));
  const offer = offers.find(item => item.id === promo && item.starts_on <= date && item.ends_on >= date
    && (!item.weekdays.length || item.weekdays.includes(new Date(date+'T12:00:00Z').getUTCDay()))
    && item.services.every(id => serviceIds.includes(id)));
  const subtotal = lines.reduce((sum, item) => sum + item.price, 0);
  const minutes = lines.reduce((sum, item) => sum + item.minutes, 0);
  const discount = offer?.kind === 'percent' ? Math.floor(subtotal * offer.amount / 100)
    : offer?.kind === 'package' ? Math.max(0, subtotal - offer.amount) : Math.min(subtotal, offer?.amount ?? 0);
  const total = step === 3 && estimate ? estimate.total : subtotal - discount;

  function compatible(service: Service) {
    return serviceIds.length < 12 && !service.incompatible.some(id => serviceIds.includes(id))
      && eligible.some(member => service.barbers.includes(member.id));
  }

  function toggleService(service: Service) {
    const next = serviceIds.includes(service.id)
      ? serviceIds.filter(id => id !== service.id)
      : [...serviceIds, service.id];
    const parents = catalog.filter(item => !item.addon && next.includes(item.id));
    setServiceIds(next.filter(id => parents.some(item => item.id === id || item.addons.includes(id))));
    setSlot('');
    setSlots(null);
    setEstimate(undefined);
    setError('');
  }

  async function loadHours(barberId: string | undefined, nextDate: string, keepSlot = '', message = '') {
    const number = ++requestNumber.current;
    setSlot('');
    setSlots(null);
    setError(message);
    if (!barberId || !nextDate || nextDate < today || nextDate > lastDate) {
      setLoadingSlots(false);
      return;
    }
    setLoadingSlots(true);
    try {
      const result = await api<{slots: string[]}>(path+'slots', {
        barberId, date: nextDate, serviceIds, source: profile.source,
      });
      if (number !== requestNumber.current) return;
      setSlots(result.slots);
      if (keepSlot && result.slots.includes(keepSlot)) setSlot(keepSlot);
      else if (keepSlot && !message) setError('Ese horario ya no está disponible. Elige otra hora.');
    } catch (e) {
      if (number === requestNumber.current) setError((e as Error).message);
    } finally {
      if (number === requestNumber.current) setLoadingSlots(false);
    }
  }

  function back() {
    setError('');
    setStep(step - 1);
    if (step === 2) void loadHours(chosen?.id, date, slot);
    if (step === 1) {
      requestNumber.current++;
      setLoadingSlots(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || saved) return;
    setError('');
    if (step === 0) {
      if (!primary.length || !eligible.length) return;
      setStep(1);
      await loadHours(chosen?.id, date, slot);
      return;
    }
    if (!chosen || !slot) return;
    if (step === 1) {
      if (promo && !offer) {
        setError('La promoción no aplica a esta fecha o combinación de servicios.');
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      try {
        phoneNumber(profile.phone);
      } catch (error) {
        setPhoneError((error as Error).message);
        phoneField.current?.focus();
        return;
      }
    }
    const data = {...profile, barberId: chosen.id, startsAt: slot, serviceIds, promotionId: promo || undefined};
    setSaving(true);
    try {
      if (step === 2) {
        const quote = await api<Estimate>(path+'quote', data);
        setEstimate(quote);
        setStep(3);
      } else if (estimate) {
        const result = await api<SavedBooking>(path+'reserve', {...data, expectedTotal: estimate.total, expectedMinutes: estimate.minutes});
        setSaved(result);
        if (admin) router.refresh();
        else router.push('/cita/'+result.token);
      }
    } catch (e) {
      if (e instanceof BusinessError && e.status === 409) {
        setStep(1);
        setEstimate(undefined);
        await loadHours(chosen.id, date, slot, e.message);
      } else {
        setError((e as Error).message);
        if (step === 3) setStep(2);
      }
    } finally {
      setSaving(false);
    }
  }

  if (saved) return <div className="panel-form">
    <Feedback message={'Cita registrada · '+saved.code}/>
    <Link className="text-link" href={'/cita/'+saved.token} target={admin ? '_blank' : undefined}>Abrir comprobante privado</Link>
    {admin && <Button className="outline" onClick={() => {
      setSaved(undefined); setProfile({name:'', phone:'', source:'phone'}); setSlot(''); setSlots(null);
      setStep(0); setError(''); setEstimate(undefined); setPromo('');
    }}>Registrar otra cita</Button>}
  </div>;

  if (!team.length || !catalog.some(service => !service.addon && service.barbers.some(id => team.some(b => b.id === id)))) {
    return <p className="feedback">La agenda en línea estará disponible al configurar servicios y barberos.</p>;
  }

  function choice(service: Service) {
    const checked = serviceIds.includes(service.id);
    return <label key={service.id} className="booking-choice">
      <input type="checkbox" checked={checked} disabled={!checked && !compatible(service)} onChange={() => toggleService(service)}/>
      <span><strong>{service.name}</strong><small>{service.minutes} min</small></span>
      <span className="choice-price">{money(service.price)}</span>
    </label>;
  }

  return <form className="booking-flow panel-form" onSubmit={submit}>
    <ol className="booking-progress" aria-label="Pasos de la reservación">
      {steps.map((label, i) => <li key={label} data-complete={i < step} aria-current={i === step ? 'step' : undefined}>{label}</li>)}
    </ol>
    <h2 className="booking-heading" ref={heading} tabIndex={-1}>
      {(admin ? ['Servicios de la cita', 'Horario de la cita', 'Datos del cliente', 'Revisar cita'] : ['Elige tus servicios', 'Elige tu horario', 'Tus datos', 'Revisa tu cita'])[step]}
    </h2>
    {step === 0 && <>
      {admin && <label>Origen<select value={profile.source} onChange={e => {
        setProfile({...profile, source:e.target.value}); setSlot(''); setSlots(null);
      }}><option value="phone">Por teléfono</option><option value="walk_in">Cliente sin cita</option></select></label>}
      <fieldset className="booking-options"><legend className="sr-only">Servicios</legend>
        {catalog.filter(service => !service.addon).map(choice)}
      </fieldset>
      {additions.length > 0 && <fieldset className="booking-options"><legend>Adicionales</legend>{additions.map(choice)}</fieldset>}
    </>}
    {step === 1 && <>
      <div className="field-grid">
        {eligible.length === 1 ? <div className="booking-barber"><small>Barbero</small><strong>{chosen?.name}</strong></div>
          : <label>Barbero<select value={chosen?.id ?? ''} onChange={e => {
            setBarber(e.target.value); void loadHours(e.target.value, date);
          }} required><option value="">Selecciona un barbero</option>{eligible.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>}
        <label>Fecha<input type="date" min={today} max={lastDate} value={date} onChange={e => {
          setDate(e.target.value); void loadHours(chosen?.id, e.target.value);
        }} required/></label>
      </div>
      {loadingSlots && <p className="muted" role="status">Consultando horarios…</p>}
      {slots && (slots.length ? <fieldset><legend>Horas disponibles</legend><div className="slots chips booking-slots">
        {slots.map(time => <button type="button" key={time} aria-pressed={slot === time} onClick={() => { setSlot(time); setError(''); }}>{localTime(time)}</button>)}
      </div></fieldset> : <p className="muted" role="status">La agenda está llena o cerrada ese día. Prueba con otra fecha.</p>)}
      {!loadingSlots && slots === null && error && chosen && <Button className="outline" onClick={() => loadHours(chosen.id, date)}>Volver a consultar horarios</Button>}
      {offers.length > 0 && <label>Promoción<select value={promo} onChange={e => { setPromo(e.target.value); setError(''); }}>
        <option value="">Sin promoción</option>{offers.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select></label>}
    </>}
    {step >= 2 && <div className="booking-itinerary">
      <strong>{longDate(slot)} · {localTime(slot)}</strong>
      <span>{lines.map(item => item.name).join(', ')} · {chosen?.name}</span>
    </div>}
    {step === 2 && <fieldset className="booking-contact" disabled={saving}><legend className="sr-only">Datos de contacto</legend>
      {admin && initialSchedule && <label>Origen<select value={profile.source} onChange={e => setProfile({...profile,source:e.target.value})}>
        <option value="phone">Por teléfono</option><option value="walk_in">Cliente sin cita</option>
      </select></label>}
      <label>Nombre<input name="name" autoComplete="name" value={profile.name} required minLength={2} maxLength={160} onChange={e => setProfile({...profile, name:e.target.value})}/></label>
      <div>
        <label>Teléfono<input ref={phoneField} name="phone" type="tel" autoComplete="tel" placeholder="809 000 0000" value={profile.phone} required maxLength={30}
          aria-invalid={phoneError ? true : undefined} aria-describedby={phoneError ? 'booking-phone-error booking-phone-help' : 'booking-phone-help'}
          onChange={e => {setProfile({...profile,phone:e.target.value}); setPhoneError('');}}/></label>
        {phoneError && <p id="booking-phone-error" className="booking-field-error" role="alert">{phoneError}</p>}
        <small id="booking-phone-help" className="muted">{admin ? 'Puedes usar un número dominicano o incluir el código internacional.' : 'La barbería puede usar este número para contactarte sobre la cita.'}</small>
      </div>
    </fieldset>}
    {step === 3 && <dl className="booking-review">
      <div><dt>Cliente</dt><dd>{profile.name}</dd></div>
      <div><dt>Teléfono</dt><dd>{profile.phone}</dd></div>
      {offer && <div><dt>{offer.title}</dt><dd>−{money(estimate?.discount ?? discount)}</dd></div>}
    </dl>}
    <Feedback error={error}/>
    <div className="booking-footer">
      {lines.length > 0 && <div className="booking-amount" aria-live="polite"><span><Clock3 size={15} aria-hidden="true"/> {step === 3 && estimate ? estimate.minutes : minutes} min</span><strong>{money(total)}</strong></div>}
      <div className="booking-buttons">
        {step > 0 && <Button className="outline" disabled={saving} onClick={back}>Volver</Button>}
        <Button type="submit" disabled={saving || (step === 0 && (!primary.length || !eligible.length)) || (step === 1 && (!slot || loadingSlots))}>
          {step === 3 && <Check size={18} aria-hidden="true"/>}
          {['Ver horarios', 'Agregar datos', saving ? 'Consultando…' : 'Revisar reservación', saving ? 'Guardando…' : 'Confirmar cita'][step]}
        </Button>
      </div>
    </div>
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
