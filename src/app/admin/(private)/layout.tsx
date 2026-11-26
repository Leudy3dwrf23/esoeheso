import { redirect } from 'next/navigation';
import { AdminShell } from '@/components/admin-shell';
import { currentUser } from '@/lib/security';
import { business } from '@/lib/catalog';
import type { CSSProperties } from 'react';
export default async function Layout({children}:{children:React.ReactNode}){
  const user=await currentUser();
  if(!user) redirect('/admin/login');
  const info=await business(user.business_id);
  return <div className="admin-root" style={{'--gold':info.accent,'--ink':info.dark} as CSSProperties}>
    <AdminShell name={user.name} brand={info.name} logo={info.logo} owner={user.role==='owner'}>{children}</AdminShell>
  </div>;
}
