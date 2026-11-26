'use client';
import { useState,type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client-api';
import { methods,money } from '@/lib/domain';
import { Button,Feedback } from './ui';

type Item={id:string;name:string;price:number;stock?:number};
type Source={id:string;label:string;total:number;kind:'appointment'|'order'};
type Saved={id:string;code:string;total:number};
const entries=Object.entries(methods);
export function Pos({catalog,products,clients,source}:{catalog:Item[];products:Item[];clients:{id:string;name:string;phone:string}[];source?:Source}){
  const [picked,setPicked]=useState<Record<string,number>>({});
  const [method,setMethod]=useState('cash');
  const [discount,setDiscount]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [receipt,setReceipt]=useState<Saved>();
  const [key,setKey]=useState('');
  const router=useRouter();
  const subtotal=(source?.total??0)+[...catalog,...products].reduce((a,i)=>a+i.price*(picked[i.id]??0),0);
  const deduction=Math.round((Number(discount)||0)*100);
  const total=subtotal-deduction;
  function encode(list:Item[]) {
    return list.filter(i=>picked[i.id]>0).map(i=>({id:i.id,quantity:picked[i.id]}));
  }
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    setBusy(true);setError('');
    const data=new FormData(event.currentTarget);
    const requestKey=key||crypto.randomUUID();
    setKey(requestKey);
    try {
      if(total<0) throw new Error('El descuento supera el subtotal.');
      const payments=method==='mixed'?entries.map(([method])=>({method,amount:Math.round(Number(data.get(method))*100)})).filter(p=>p.amount>0):[{method,amount:total}];
      if(!payments.length||payments.reduce((a,p)=>a+p.amount,0)!==total) throw new Error('El total de los pagos combinados debe coincidir con el importe.');
      const saved=await api<Saved>('/api/admin/sale',{requestKey,clientId:data.get('clientId')||undefined,
        appointmentId:source?.kind==='appointment'?source.id:undefined,orderId:source?.kind==='order'?source.id:undefined,
        products:encode(products),services:encode(catalog),discount:deduction,payments});
      setReceipt(saved);
      if(source) router.replace('/admin/ventas/'+saved.id);
      else router.refresh();
    } catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  if(receipt) return <div className="panel-form"><Feedback message={'Venta registrada · '+receipt.code+' · '+money(receipt.total)}/>
    <Link className="button outline" href={'/admin/ventas/'+receipt.id}>Abrir comprobante</Link>
    {source?<Link className="text-link" href="/admin/ventas#nueva">Nueva venta</Link>:<Button className="outline" onClick={()=>{setReceipt(undefined);setDiscount('');setPicked({});setMethod('cash');setKey('');}}>Registrar otra venta</Button>}
  </div>;
  function items(list:Item[],title:string){
    return <fieldset disabled={busy}><legend>{title}</legend>{list.length?<div className="pos-items">{list.map(item=><label key={item.id}>
      <span><strong>{item.name}</strong><small>{money(item.price)}{item.stock!==undefined?' · '+item.stock+' disponibles':''}</small></span>
      <input type="number" min="0" max={Math.min(item.stock??999,999)} value={picked[item.id]??0} onChange={e=>setPicked({...picked,[item.id]:Number(e.target.value)})} aria-label={'Cantidad de '+item.name}/>
    </label>)}</div>:<p className="muted">No hay opciones disponibles.</p>}</fieldset>;
  }
  const hasLines=!!source||Object.values(picked).some(q=>q>0);
  return <form onSubmit={submit} className="panel-form">
    {source&&<p className="feedback">{source.label} · {money(source.total)}</p>}
    {items(catalog,'Servicios')}{items(products,'Productos')}
    <div className="field-grid">
      {!source&&<label>Cliente (opcional)<select name="clientId" disabled={busy}><option value="">Venta sin cliente</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name} · +{c.phone}</option>)}</select></label>}
      <label>Descuento adicional (RD$)<input type="number" step="0.01" min="0" max={subtotal/100} value={discount} onChange={e=>setDiscount(e.target.value)} disabled={busy}/></label>
      <label>Método de pago<select value={method} onChange={e=>setMethod(e.target.value)} disabled={busy}>
        {entries.map(([value,label])=><option key={value} value={value}>{label}</option>)}<option value="mixed">Pago combinado</option>
      </select></label>
    </div>
    {method==='mixed'&&<fieldset className="field-grid" disabled={busy}><legend>Montos por método</legend>{entries.map(([value,label])=><label key={value}>{label} (RD$)<input name={value} type="number" step="0.01" min="0" defaultValue="0" required/></label>)}</fieldset>}
    <div className="booking-total"><span>Total a cobrar</span><strong>{money(total)}</strong></div>
    <Feedback error={error}/><Button type="submit" disabled={busy||!hasLines||total<0}>{busy?'Guardando…':'Registrar cobro'}</Button>
  </form>;
}
