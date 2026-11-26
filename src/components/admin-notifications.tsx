'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import { api } from '@/lib/client-api';
import { localTime,longDate } from '@/lib/domain';
import type { Notification } from '@/lib/admin-queries';
import { Button,Feedback } from './ui';
export function AdminNotifications({initial}:{initial:Notification[]}){
  const [items,setItems]=useState(initial);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    const timer=window.setInterval(async()=>{
      if(document.hidden||!navigator.onLine) return;
      const res=await fetch('/api/admin-notifications',{cache:'no-store'}).catch(()=>null);
      if(res?.ok) setItems(await res.json());
    },30_000);
    return ()=>clearInterval(timer);
  },[]);
  async function mark(id?:string){
    setBusy(true);setError('');
    try{await api('/api/admin/notification-read',{id});setItems(list=>list.map(n=>!id||id===n.id?{...n,unread:false}:n));}
    catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  return <div className="admin-card">
    <div className="actions"><span>{items.filter(n=>n.unread).length} sin leer</span><Button className="outline small" onClick={()=>mark()} disabled={busy||!items.some(n=>n.unread)}>Marcar todas como leídas</Button></div>
    <Feedback error={error}/>
    {!items.length&&<p className="muted">Aún no hay notificaciones.</p>}
    <div className="admin-list">{items.map(n=><article key={n.id}>
      <div><Link className="text-link" href={n.href}>{n.message}</Link><p>{longDate(n.created_at)} · {localTime(n.created_at)}{n.unread?' · Sin leer':''}</p></div>
      {n.unread&&<Button className="outline small" disabled={busy} onClick={()=>mark(n.id)}>Marcar como leída</Button>}
    </article>)}</div>
  </div>;
}
