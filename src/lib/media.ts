import { randomUUID } from 'node:crypto';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { BusinessError } from './domain';

const maximum=5*1024*1024;
const imageName=/^[a-f0-9-]{36}\.webp$/;
const base=()=>resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR ?? './data/uploads');
export async function storeImage(request:Request,privateImage:boolean) {
  const type=request.headers.get('content-type')?.split(';')[0];
  if(!type || !['image/jpeg','image/png','image/webp'].includes(type)) throw new BusinessError('Sube una imagen JPEG, PNG o WebP.',415);
  if(Number(request.headers.get('content-length'))>maximum) throw new BusinessError('La imagen supera los 5 MB.',413);
  const reader=request.body?.getReader();
  if(!reader) throw new BusinessError('Selecciona una imagen.');
  const chunks:Uint8Array[]=[];
  let size=0;
  try {
    for(;;) {
      const part=await reader.read();
      if(part.done) break;
      size+=part.value.length;
      if(size>maximum) {await reader.cancel();throw new BusinessError('La imagen supera los 5 MB.',413);}
      chunks.push(part.value);
    }
  } finally {reader.releaseLock();}
  let output:Buffer;
  try {
    const buffer=Buffer.concat(chunks);
    const input=sharp(buffer,{limitInputPixels:25_000_000,failOn:'warning'});
    const meta=await input.metadata();
    if(!meta.format || !['jpeg','png','webp'].includes(meta.format) || type!=='image/'+meta.format || (meta.pages??1)>1) {
      throw new Error('Invalid image');
    }
    output=await input.rotate().resize({width:1800,height:1400,fit:'inside',withoutEnlargement:true}).webp({quality:82}).toBuffer();
  } catch {throw new BusinessError('La imagen está dañada o tiene un formato o tamaño no admitido.',415);}
  const path=resolve(base(),privateImage?'private':'public');
  const name=randomUUID()+'.webp';
  await mkdir(path,{recursive:true});
  await writeFile(resolve(path,name),output,{flag:'wx'});
  return (privateImage?'/api/client-image/':'/media/')+name;
}
export async function getImage(name:string,privateImage:boolean) {
  if(!imageName.test(name)) return;
  try{return await readFile(/*turbopackIgnore: true*/ resolve(base(),privateImage?'private':'public',name));}
  catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT') throw error;}
}
