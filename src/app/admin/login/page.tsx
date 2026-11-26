import { redirect } from 'next/navigation';
import { Login } from '@/components/admin-forms';
import { Mark } from '@/components/public-shell';
import { currentUser } from '@/lib/security';
import { business } from '@/lib/catalog';
export const metadata={title:'Iniciar sesión'};
export default async function Page() {
  if(await currentUser()) redirect('/admin');
  const info=await business().catch(()=>null);
  return <main className="login-page" id="contenido"><div className="receipt">
    <Mark name={info?.name} logo={info?.logo}/><p className="eyebrow">ÁREA PRIVADA</p><h1>Iniciar sesión</h1><Login/>
  </div></main>;
}
