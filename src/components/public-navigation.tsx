'use client';

import Link from 'next/link';
import { Menu } from 'lucide-react';
import { useId, useRef } from 'react';

const sections = [
  { href: '/#servicios', label: 'Servicios' },
  { href: '/#galeria', label: 'Galería' },
  { href: '/tienda', label: 'Tienda' },
  { href: '/#ubicacion', label: 'Ubicación' },
  { href: '/admin', label: 'Panel del personal' },
];

export function PublicNavigation() {
  const id=useId();
  const menu=useRef<HTMLElement>(null);
  const links=sections.map(({href,label})=>(
    <Link key={href} href={href} onClick={()=>menu.current?.hidePopover()}>{label}</Link>
  ));
  return <>
    <nav aria-label="Navegación principal" className="desktop-navigation">{links}</nav>
    <button type="button" className="mobile-menu-button icon-button" aria-label="Menú de navegación" popoverTarget={id}>
      <Menu size={21} aria-hidden="true"/>
    </button>
    <nav id={id} ref={menu} popover="auto" className="mobile-navigation" aria-label="Navegación móvil">{links}</nav>
  </>;
}
