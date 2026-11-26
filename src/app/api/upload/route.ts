import { endpoint } from '@/lib/http';
import { storeImage } from '@/lib/media';
import { limit,requireUser,sameOrigin } from '@/lib/security';
export async function POST(request:Request) {
  return endpoint(async()=>{
    sameOrigin(request);
    const actor=await requireUser(true);
    await limit(request,'upload',24,3600,actor.id);
    const image=await storeImage(request,new URL(request.url).searchParams.get('private')==='1');
    return {image};
  });
}
