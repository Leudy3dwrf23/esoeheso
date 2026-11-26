export class BusinessError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}
export const ZONE = 'America/Santo_Domingo';
export const WEEKDAYS = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
export const statuses = {
  pending: 'Pendiente', confirmed: 'Confirmada', arrived: 'Cliente presente',
  in_progress: 'En servicio', completed: 'Completada', cancelled: 'Cancelada', no_show: 'No asistió',
} as const;
export type Status = keyof typeof statuses;
export const transitions: Record<Status, Status[]> = {
  pending: ['confirmed','arrived','cancelled','no_show'],
  confirmed: ['arrived','in_progress','cancelled','no_show'],
  arrived: ['in_progress','cancelled'],
  in_progress: ['completed'],
  completed: [], cancelled: [], no_show: [],
};
export const methods = { cash: 'Efectivo', transfer: 'Transferencia', card: 'Tarjeta' } as const;

export function money(cents: number | string) {
  return new Intl.NumberFormat('es-DO', {style:'currency',currency:'DOP'}).format(Number(cents)/100);
}
export function day(value = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year:'numeric', month:'2-digit', day:'2-digit' }).format(value);
}
export function localTime(value: Date | string) {
  return new Intl.DateTimeFormat('es-DO', { timeZone: ZONE, hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}
export function longDate(value: Date | string) {
  return new Intl.DateTimeFormat('es-DO', { timeZone: ZONE, weekday:'long', day:'numeric', month:'long' }).format(new Date(value));
}
export function dateAt(date: string, minute = 0) {
  return new Date(new Date(date + 'T00:00:00-04:00').getTime() + minute * 60_000);
}
export function addDays(date: string, n: number) {
  return day(dateAt(date, n * 1440));
}
export function phoneNumber(value: string) {
  if (!/^\+?[\d\s().-]+$/.test(value)) throw new BusinessError('Introduce un teléfono válido.');
  const digits = value.replace(/\D/g, '');
  if (digits.length === 10) return '1' + digits;
  if (digits.length >= 8 && digits.length <= 15 && (digits.length === 11 && digits[0] === '1' || value.startsWith('+'))) return digits;
  throw new BusinessError('Introduce un teléfono dominicano o incluye el código internacional con +.');
}
export function whatsapp(phone: string, message = '') {
  return phone ? 'https://wa.me/' + phone + (message ? '?text=' + encodeURIComponent(message) : '') : '';
}
