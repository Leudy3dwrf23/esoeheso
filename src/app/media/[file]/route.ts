import { getImage } from '@/lib/media';
export async function GET(_request:Request,{params}:{params:Promise<{file:string}>}) {
  const {file}=await params;
  const image=await getImage(file,false);
  return image ? new Response(new Uint8Array(image),{headers:{'Content-Type':'image/webp','Cache-Control':'public, max-age=86400'}}) : new Response(null,{status:404});
}
