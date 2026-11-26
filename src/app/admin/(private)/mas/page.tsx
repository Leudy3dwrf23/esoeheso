import Link from 'next/link';
import { Bell, Boxes, ChartNoAxesColumnIncreasing, ExternalLink, Scissors, Settings, Tag } from 'lucide-react';
import { Logout } from '@/components/admin-forms';
import { pageActor } from '@/lib/page-auth';
export const metadata={title:'Más'};
export default async function Page(){
  const user=await pageActor();
  const items=[{text:'Notificaciones',href:'/admin/notificaciones',Icon:Bell},{text:'Sitio público',href:'/',Icon:ExternalLink},
    ...(user.role==='owner'?[{text:'Servicios y barberos',href:'/admin/configuracion#servicios',Icon:Scissors},
    {text:'Inventario',href:'/admin/inventario',Icon:Boxes},{text:'Promociones',href:'/admin/promociones',Icon:Tag},
    {text:'Finanzas',href:'/admin/finanzas',Icon:ChartNoAxesColumnIncreasing},{text:'Configuración',href:'/admin/configuracion',Icon:Settings}]:[])];
  return <><h1>Más</h1><div className="admin-card menu-grid">{items.map(({text,href,Icon})=><Link key={href} href={href}><Icon size={20}/>{text}</Link>)}</div><Logout/></>;
}
