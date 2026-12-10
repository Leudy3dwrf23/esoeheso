'use client';
import { useRef,useState,type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client-api';
import { BusinessError,methods,money } from '@/lib/domain';
import { Button,Feedback } from './ui';

type Item={id:string;name:string;price:number;stock?:number};
type Source={id:string;label:string;total:number;kind:'appointment'|'order'};
type Saved={id:string;code:string;total:number};
const entries=Object.entries(methods);
const paymentChoices=[...entries,['mixed','Pago combinado']];
export function Pos({catalog,products,clients,source}:{catalog:Item[];products:Item[];clients:{id:string;name:string;phone:string}[];source?:Source}){
  const appointment=source?.kind==='appointment';
  const [picked,setPicked]=useState<Record<string,number>>({});
  const [method,setMethod]=useState(appointment?'':'cash');
  const [split,setSplit]=useState<Record<string,string>>({});
  const [discount,setDiscount]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [receipt,setReceipt]=useState<Saved>();
  const requestKey=useRef('');
  const submitting=useRef(false);
  const router=useRouter();
  const subtotal=(source?.total??0)+[...catalog,...products].reduce((a,i)=>a+i.price*(picked[i.id]??0),0);
  const deduction=Math.round((Number(discount)||0)*100);
  const total=subtotal-deduction;
  const mixedPayments=entries.map(([method])=>({method,amount:Math.round(Number(split[method]??0)*100)}));
  const remaining=total-mixedPayments.reduce((sum,payment)=>sum+payment.amount,0);
  function encode(list:Item[]) {
    return list.filter(i=>picked[i.id]>0).map(i=>({id:i.id,quantity:picked[i.id]}));
  }
  function chooseMethod(value:string) {
    setMethod(value);
    setError('');
  }
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if (submitting.current || receipt || !method) return;
    submitting.current=true;
    setBusy(true);setError('');
    const data=new FormData(event.currentTarget);
    try {
      if(total<0) throw new Error('El descuento supera el subtotal.');
      const payments=method==='mixed'?mixedPayments.filter(p=>p.amount>0):[{method,amount:total}];
      if(!payments.length||payments.reduce((a,p)=>a+p.amount,0)!==total) throw new Error(total===0?'Selecciona un método individual para registrar el cobro de '+money(0)+'.':'Ajusta los montos hasta que coincidan con el total a cobrar.');
      requestKey.current ||= crypto.randomUUID();
      const saved=await api<Saved>('/api/admin/sale',{requestKey:requestKey.current,clientId:data.get('clientId')||undefined,
        appointmentId:source?.kind==='appointment'?source.id:undefined,orderId:source?.kind==='order'?source.id:undefined,
        products:encode(products),services:encode(catalog),discount:deduction,payments});
      setReceipt(saved);
      if(source) router.replace('/admin/ventas/'+saved.id);
      else router.refresh();
    } catch(e){
      setError((e as Error).message);
      if (appointment && e instanceof BusinessError && e.status===409) router.refresh();
    }
    finally{submitting.current=false;setBusy(false);}
  }
  if(receipt) return <div className="panel-form"><Feedback message={'Venta registrada · '+receipt.code+' · '+money(receipt.total)}/>
    <Link className="button outline" href={'/admin/ventas/'+receipt.id}>Abrir comprobante</Link>
    {source?.kind==='order'&&<Link className="text-link" href="/admin/ventas#nueva">Nueva venta</Link>}
    {!source&&<Button className="outline" onClick={()=>{setReceipt(undefined);setDiscount('');setPicked({});setMethod('cash');setSplit({});requestKey.current='';}}>Registrar otra venta</Button>}
  </div>;
  function items(list:Item[],title:string){
    return <fieldset disabled={busy}><legend>{title}</legend>{list.length?<div className="pos-items">{list.map(item=><label key={item.id}>
      <span><strong>{item.name}</strong><small>{money(item.price)}{item.stock!==undefined?' · '+item.stock+' disponibles':''}</small></span>
      <input name={'quantity-'+item.id} type="number" inputMode="numeric" min="0" max={Math.min(item.stock??999,999)} value={picked[item.id]??0} onChange={e=>setPicked({...picked,[item.id]:Number(e.target.value)})} aria-label={'Cantidad de '+item.name}/>
    </label>)}</div>:<p className="muted">No hay opciones disponibles.</p>}</fieldset>;
  }
  const hasLines=!!source||Object.values(picked).some(q=>q>0);
  const discountField=<label>Descuento adicional (RD$)<input name="discount" type="number" inputMode="decimal" step="0.01" min="0" max={subtotal/100} value={discount} onChange={e=>setDiscount(e.target.value)} disabled={busy}/></label>;
  return <form onSubmit={submit} className={appointment?'panel-form checkout-form':'panel-form'}>
    {appointment ? <>
      <div className="checkout-total" aria-live="polite"><span>Total a cobrar</span><strong>{money(total)}</strong></div>
      <fieldset className="checkout-methods" disabled={busy}>
        <legend>Método de pago</legend>
        <div>
          {paymentChoices.map(([value,label])=><label key={value}>
            <input type="radio" name="paymentMethod" value={value} checked={method===value} onChange={()=>chooseMethod(value)} required/>
            {label}
          </label>)}
        </div>
      </fieldset>
    </> : <>
      {source&&<p className="feedback">{source.label} · {money(source.total)}</p>}
      {items(catalog,'Servicios')}{items(products,'Productos')}
      <div className="field-grid">
        {!source&&<label>Cliente (opcional)<select name="clientId" disabled={busy}><option value="">Venta sin cliente</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name} · +{c.phone}</option>)}</select></label>}
        {discountField}
        <label>Método de pago<select name="paymentMethod" value={method} onChange={e=>chooseMethod(e.target.value)} disabled={busy}>
          {paymentChoices.map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select></label>
      </div>
    </>}
    {method==='mixed'&&<fieldset className="checkout-split field-grid" disabled={busy}>
      <legend>Montos por método</legend>
      {entries.map(([value,label])=><label key={value}>{label} (RD$)<input name={value} type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00"
        value={split[value]??''} onChange={e=>{setSplit({...split,[value]:e.target.value});setError('');}}/></label>)}
      <p className="full-field muted" role="status">{remaining > 0 ? 'Faltan '+money(remaining)
        : remaining < 0 ? 'Sobran '+money(-remaining) : 'Los montos coinciden con el total.'}</p>
    </fieldset>}
    {appointment ? <details className="checkout-extras" onInvalidCapture={event=>{event.currentTarget.open=true;}}>
      <summary>Agregar productos, servicios o descuento</summary>
      <div>{items(products,'Productos')}{items(catalog,'Servicios')}{discountField}</div>
    </details> : <div className="booking-total"><span>Total a cobrar</span><strong>{money(total)}</strong></div>}
    <Feedback error={total<0?'Reduce el descuento para que no supere el subtotal.':error}/>
    <Button type="submit" disabled={busy||!hasLines||total<0}>{busy?'Registrando…':'Registrar cobro'}</Button>
  </form>;
}
