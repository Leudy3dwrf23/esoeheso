export function newSlotHref(agendaUrl:string, barberId:string, serviceId:string, slot:string) {
  const url = new URL(agendaUrl, 'http://localhost');
  url.searchParams.set('accion', 'nueva');
  url.searchParams.set('profesional', barberId);
  url.searchParams.set('servicio', serviceId);
  url.searchParams.set('hora', slot);
  return url.pathname + url.search;
}
