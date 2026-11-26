import Image from 'next/image';
import Link from 'next/link';
import { CalendarDays, Instagram, MapPin, Phone, Scissors } from 'lucide-react';
import type { Business } from '@/lib/catalog';

export function Mark({name='Yeiker Barber Shop',logo}:{name?:string;logo?:string|null}) {
  return <Link href="/" className="brand" aria-label={name}>
    {logo ? <Image src={logo} alt="" width={40} height={40} unoptimized/> : <span className="brand-icon"><Scissors size={21}/></span>}
    {name==='Yeiker Barber Shop' ? <span>YEIKER <small>BARBER SHOP</small></span> : <span>{name}</span>}
  </Link>;
}
export function PublicHeader({info}:{info?:Business}) {
  return <header className="site-header"><div className="wrap nav-row">
    <Mark name={info?.name} logo={info?.logo}/>
    <nav aria-label="Navegación principal"><Link href="/#servicios">Servicios</Link><Link href="/#galeria">Galería</Link><Link href="/#productos">Productos</Link><Link href="/#ubicacion">Ubicación</Link></nav>
    <Link className="button" href="/reservar"><CalendarDays size={17}/> Reservar cita</Link>
  </div></header>;
}
export function PublicFooter({info}:{info:Business}) {
  return <footer className="site-footer"><div className="wrap footer-grid">
    <div><Mark name={info.name} logo={info.logo}/><p>{info.address}</p></div>
    <div className="footer-links">
      <a href={info.maps_url} target="_blank" rel="noreferrer"><MapPin size={17}/> Cómo llegar</a>
      {info.phone && <a href={'tel:+'+info.phone}><Phone size={17}/> +{info.phone}</a>}
      {info.instagram && <a href={info.instagram} target="_blank" rel="noreferrer"><Instagram size={17}/> Instagram</a>}
      <Link href="/admin">Acceso al panel</Link>
    </div>
  </div></footer>;
}
