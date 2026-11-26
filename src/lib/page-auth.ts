import { notFound,redirect } from 'next/navigation';
import { currentUser } from './security';
export async function pageActor(owner=false) {
  const actor=await currentUser();
  if(!actor) redirect('/admin/login');
  if(owner&&actor.role!=='owner') notFound();
  return actor;
}
