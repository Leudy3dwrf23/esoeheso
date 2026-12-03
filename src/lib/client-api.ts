import { BusinessError } from './domain';

export async function api<T>(path:string, data:unknown):Promise<T> {
  let response: Response;
  try {
    response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store'});
  } catch {
    throw new Error('No hay conexión con el servidor. Vuelve a intentarlo cuando se restablezca.');
  }
  const result = await response.json().catch(()=>null);
  if (!response.ok) throw new BusinessError(result?.error ?? 'El servidor no pudo completar la operación.',response.status);
  return result as T;
}
