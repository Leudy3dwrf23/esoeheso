'use client';
import { useSyncExternalStore, useEffect } from 'react';

function subscribe(callback:()=>void) {
  window.addEventListener('online',callback);
  window.addEventListener('offline',callback);
  return () => {
    window.removeEventListener('online',callback);
    window.removeEventListener('offline',callback);
  };
}
export function Pwa() {
  const connected = useSyncExternalStore(subscribe,()=>navigator.onLine,()=>true);
  useEffect(()=>{
    if (process.env.NODE_ENV==='production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(()=>undefined);
    }
  },[]);
  return !connected ? <div className="offline-banner" role="status">Sin conexión. Las reservas y operaciones requieren conexión al servidor.</div> : null;
}
