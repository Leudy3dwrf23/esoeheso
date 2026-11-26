import { pageActor } from '@/lib/page-auth';
import { notifications } from '@/lib/admin-queries';
import { AdminNotifications } from '@/components/admin-notifications';
export const metadata={title:'Notificaciones'};
export default async function Page(){
  const items=await notifications(await pageActor());
  return <><h1>Notificaciones</h1><AdminNotifications initial={items}/></>;
}
