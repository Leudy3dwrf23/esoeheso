import type { Metadata, Viewport } from 'next';
import { Pwa } from '@/components/pwa';
import './globals.css';

export const metadata:Metadata={
  title:{default:'Yeiker Barber Shop · Santiago de los Caballeros',template:'%s | Yeiker Barber Shop'},
  description:'Yeiker Barber Shop en Santiago de los Caballeros. Explora servicios de barbería y reserva tu cita.',
  manifest:'/manifest.webmanifest', appleWebApp:{capable:true,statusBarStyle:'black-translucent'},
  icons:{icon:'/icon-192.png',apple:'/icon-192.png'},
};
export const viewport:Viewport={themeColor:'#101010',viewportFit:'cover'};
export default function Layout({children}:{children:React.ReactNode}) {
  return <html lang="es-DO" data-scroll-behavior="smooth"><body><a className="skip" href="#contenido">Saltar al contenido</a><Pwa/>{children}</body></html>;
}
