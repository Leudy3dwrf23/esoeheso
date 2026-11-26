import { BusinessError } from './domain';

export async function readJson(request:Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new BusinessError('Envía los datos en formato JSON.',415);
  const reader = request.body?.getReader();
  if (!reader) throw new BusinessError('Faltan datos.');
  const decoder = new TextDecoder();
  let length = 0;
  let content = '';
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.length;
      if (length > 96_000) throw new BusinessError('Solicitud demasiado grande.',413);
      content += decoder.decode(part.value,{stream:true});
    }
    return JSON.parse(content+decoder.decode());
  } catch (error) {
    await reader.cancel().catch(()=>undefined);
    if (error instanceof BusinessError) throw error;
    throw new BusinessError('No se pudo leer la solicitud.');
  } finally { reader.releaseLock(); }
}
export async function endpoint(handler:()=>Promise<unknown>) {
  try {
    return Response.json(await handler() ?? {ok:true},{headers:{'Cache-Control':'private, no-store'}});
  } catch (error) {
    if (error instanceof BusinessError) return Response.json({error:error.message},{status:error.status});
    const pg = (error as {code?:string}).code;
    if (pg === '23P01') return Response.json({error:'El horario se superpone con una cita, bloqueo o jornada existente.'},{status:409});
    if (pg === '23505') return Response.json({error:'Ya existe un registro para esta operación.'},{status:409});
    if (pg === '23503' || pg === '23514' || pg === '22003') return Response.json({error:'Los datos no cumplen las reglas de esta operación.'},{status:400});
    console.error('Error de aplicación', error instanceof Error ? error.name : typeof error, pg);
    return Response.json({error:'El sistema no pudo completar la operación. Vuelve a intentarlo.'},{status:503});
  }
}
