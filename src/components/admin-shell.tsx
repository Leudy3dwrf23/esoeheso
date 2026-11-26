'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell,Boxes,CalendarDays,ChartNoAxesColumnIncreasing,House,Menu,ReceiptText,Settings,Tag,Users } from 'lucide-react';
import { Logout } from './admin-forms';
import { Mark } from './public-shell';

const nav=[
  {title:'Inicio',url:'/admin',Icon:House,mobile:true},
  {title:'Agenda',url:'/admin/agenda',Icon:CalendarDays,mobile:true},
  {title:'Clientes',url:'/admin/clientes',Icon:Users,mobile:true,owner:true},
  {title:'Ventas',url:'/admin/ventas',Icon:ReceiptText,mobile:true,owner:true},
  {title:'Más',url:'/admin/mas',Icon:Menu,mobile:true},
  {title:'Inventario',url:'/admin/inventario',Icon:Boxes,owner:true},
  {title:'Promociones',url:'/admin/promociones',Icon:Tag,owner:true},
  {title:'Finanzas',url:'/admin/finanzas',Icon:ChartNoAxesColumnIncreasing,owner:true},
  {title:'Configuración',url:'/admin/configuracion',Icon:Settings,owner:true},
];
export function AdminShell({name,brand,logo,owner,children}:{name:string;brand:string;logo:string|null;owner:boolean;children:React.ReactNode}){
  const path=usePathname();
  const items=nav.filter(item=>!item.owner||owner);
  function links(mobile:boolean){return items.filter(i=>mobile?i.mobile:i.title!=='Más').map(({title,url,Icon})=>{
    const active=url==='/admin'?path===url:path.startsWith(url);
    return <Link href={url} key={url} aria-current={active?'page':undefined}><Icon size={20}/><span>{title}</span></Link>;
  });}
  return <div className="admin-shell">
    <aside className="admin-sidebar"><Mark name={brand} logo={logo}/><nav aria-label="Panel">{links(false)}</nav><div className="side-user"><span>{name}</span><Logout/></div></aside>
    <div className="admin-body"><header className="admin-top"><Link className="admin-mobile-title" href="/admin">{brand}</Link><div className="top-actions">
      <Link href="/admin/notificaciones" className="icon-button" aria-label="Notificaciones"><Bell size={21}/></Link><span>{name}</span>
    </div></header><main id="contenido" className="admin-content">{children}</main></div>
    <nav className="bottom-nav" aria-label="Panel móvil">{links(true)}</nav>
  </div>;
}
