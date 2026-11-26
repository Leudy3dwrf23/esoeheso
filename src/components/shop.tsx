'use client';
import Image from 'next/image';
import { MessageCircle, Minus, Plus, ShoppingBag } from 'lucide-react';
import { useState,type FormEvent } from 'react';
import { api } from '@/lib/client-api';
import type { Product } from '@/lib/catalog';
import { money,whatsapp } from '@/lib/domain';
import { Button,Feedback } from './ui';
export function Shop({catalog,phone}:{catalog:Product[];phone:string}) {
  const [cart,setCart]=useState<Record<string,number>>({});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [receipt,setReceipt]=useState<{code:string;total:number;items:{name:string;quantity:number}[]}>();
  const items=catalog.filter(p=>cart[p.id]>0);
  const total=items.reduce((acc,p)=>acc+p.price*cart[p.id],0);
  function update(id:string,stock:number,delta:number) {
    setReceipt(undefined);setCart(current=>({...current,[id]:Math.max(0,Math.min(999,stock,(current[id]??0)+delta))}));
  }
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();setError('');setBusy(true);
    const data=new FormData(e.currentTarget);
    try {
      setReceipt(await api('/api/public/order',{name:data.get('name'),phone:data.get('phone'),items:items.map(p=>({id:p.id,quantity:cart[p.id]}))}));
      setCart({});
    } catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  return <div className="shop-layout"><div className="product-grid">{catalog.map(p=><article className="product" key={p.id}>
    {p.image&&<Image src={p.image} alt={p.name} width={360} height={230} unoptimized/>}
    <div><p className="eyebrow">{p.category}</p><h3>{p.name}</h3><p>{p.description}</p><strong>{money(p.price)}</strong>
    <Button className="outline" disabled={!p.stock||busy||(cart[p.id]??0)>=p.stock} onClick={()=>update(p.id,p.stock,1)}><Plus size={17}/> {p.stock?'Añadir al carrito':'Agotado'}</Button></div>
  </article>)}{!catalog.length&&<p className="muted">No hay productos publicados.</p>}</div>
  <aside className="receipt"><h2><ShoppingBag size={22}/> Tu pedido</h2>
    {receipt?<><Feedback message={'Solicitud recibida · '+receipt.code}/><p>Total para pagar al recoger {money(receipt.total)}.</p>
      {phone&&<a className="button outline" href={whatsapp(phone,'Hola, solicité el pedido '+receipt.code+' para recoger. '+receipt.items.map(p=>p.quantity+' × '+p.name).join(', ')+' · '+money(receipt.total))} target="_blank" rel="noreferrer"><MessageCircle size={18}/> Compartir pedido</a>}
    </>:items.length?<form className="panel-form" onSubmit={submit}>
      {items.map(p=><div className="cart-line" key={p.id}><span>{p.name} <strong>× {cart[p.id]}</strong></span><button type="button" className="icon-button" aria-label={'Quitar una unidad de '+p.name} onClick={()=>update(p.id,p.stock,-1)} disabled={busy}><Minus size={17}/></button></div>)}
      <div className="booking-total"><span>Total</span><strong>{money(total)}</strong></div>
      <label>Nombre<input name="name" minLength={2} maxLength={160} required autoComplete="name"/></label>
      <label>Teléfono<input name="phone" type="tel" minLength={8} maxLength={30} required autoComplete="tel"/></label>
      <Feedback error={error}/><Button type="submit" disabled={busy}>{busy?'Solicitando…':'Solicitar para recoger'}</Button>
    </form>:<p className="muted">Agrega productos para solicitar un pedido.</p>}</aside></div>;
}
