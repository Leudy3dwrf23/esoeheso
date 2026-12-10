'use client';
import Image from 'next/image';
import { useRef, useState } from 'react';
import { Expand, X } from 'lucide-react';
import type { Gallery as Item } from '@/lib/catalog';

export function Gallery({items}:{items:Item[]}) {
  const [category,setCategory]=useState('');
  const [active,setActive]=useState<Item>();
  const modal=useRef<HTMLDialogElement>(null);
  const categories=[...new Set(items.map(i=>i.category))];
  if (!items.length) return <p className="muted">Todavía no hay fotos publicadas.</p>;
  return <>
    <div className="chips" role="group" aria-label="Categorías de fotos">
      <button aria-pressed={!category} onClick={()=>setCategory('')}>Todas</button>
      {categories.map(name=><button key={name} aria-pressed={category===name} onClick={()=>setCategory(name)}>{name}</button>)}
    </div>
    <div className="gallery-grid">{items.filter(i=>!category || i.category===category).map(item=><button key={item.id} type="button" className="gallery-item" onClick={()=>{setActive(item);modal.current?.showModal();}}>
      <Image src={item.image} alt="" fill sizes="(max-width:520px) 50vw, 33vw" unoptimized/><span>{item.title}<Expand size={17} aria-hidden="true"/></span>
    </button>)}</div>
    <dialog ref={modal} aria-label={active?.title ?? 'Foto de la galería'} onClick={e=>{if(e.target===modal.current) modal.current?.close();}} className="lightbox">
      <button type="button" className="icon-button" aria-label="Cerrar foto" onClick={()=>modal.current?.close()}><X aria-hidden="true"/></button>
      {active && <Image src={active.image} alt={active.title} width={1000} height={800} unoptimized/>}
    </dialog>
  </>;
}
