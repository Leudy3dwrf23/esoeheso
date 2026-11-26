import { currentUser } from '@/lib/security';
import { getImage } from '@/lib/media';
import { one } from '@/lib/db';
export async function GET(_request:Request,{params}:{params:Promise<{file:string}>}) {
  const actor=await currentUser();
  if(!actor || actor.role!=='owner') return new Response(null,{status:404});
  const {file}=await params;
  if(!await one('SELECT id FROM client WHERE business_id=$1 AND image=$2',[actor.business_id,'/api/client-image/'+file])) return new Response(null,{status:404});
  const image=await getImage(file,true);
  return image ? new Response(new Uint8Array(image),{headers:{'Content-Type':'image/webp','Cache-Control':'private, no-store'}}) : new Response(null,{status:404});
}
