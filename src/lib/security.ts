import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { compare } from 'bcryptjs';
import { one, rows, type Sql } from './db';
import { BusinessError } from './domain';

export type Actor = { id: string; business_id: number; barber_id: string | null; name: string; role: 'owner' | 'barber' };
const COOKIE = 'yeiker_session';
export const secret = () => randomBytes(32).toString('base64url');
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const code = (prefix: string) => prefix + '-' + randomBytes(6).toString('hex').toUpperCase();

export async function currentUser(): Promise<Actor | undefined> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return;
  return one<Actor>(`SELECT a.id,a.business_id,a.barber_id,a.name,a.role FROM session s JOIN account a ON a.id=s.account_id
    WHERE s.digest=$1 AND s.expires_at>now() AND a.active`, [digest(value)]);
}
export async function requireUser(owner = false) {
  const actor = await currentUser();
  if (!actor) throw new BusinessError('Inicia sesión para continuar.',401);
  if (owner && actor.role !== 'owner') throw new BusinessError('Esta función está reservada al propietario.',403);
  return actor;
}
export function sameBarber(actor: Actor, id: string) {
  if (actor.role !== 'owner' && actor.barber_id !== id) throw new BusinessError('No tienes acceso a esta agenda.',403);
}
export async function login(email: string, password: string) {
  const user = await one<{id:string; password_hash:string}>('SELECT id,password_hash FROM account WHERE email=$1 AND active',[email.toLowerCase()]);
  const matched = await compare(password, user?.password_hash ?? '$2b$12$vjX8pRQ.j.LqIfNQxLImc.WJcxP7XdqtVNdhsrC6GIDGYBodcXXhC');
  if (!matched || !user) throw new BusinessError('Correo o contraseña incorrectos.',401);
  const jar = await cookies();
  const old = jar.get(COOKIE)?.value;
  const value = secret();
  await rows("INSERT INTO session(digest,account_id,expires_at) VALUES ($1,$2,now()+interval '12 hours')",[digest(value),user.id]);
  if (old) await rows('DELETE FROM session WHERE digest=$1',[digest(old)]);
  await rows('DELETE FROM session WHERE expires_at <= now()');
  jar.set(COOKIE,value,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:43_200});
}
export async function logout() {
  const jar = await cookies();
  const value = jar.get(COOKIE)?.value;
  if (value) await rows('DELETE FROM session WHERE digest=$1',[digest(value)]);
  jar.delete(COOKIE);
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const expected = process.env.APP_ORIGIN ?? (process.env.NODE_ENV !== 'production' ? new URL(request.url).origin : '');
  if (!origin || !expected || origin !== expected || request.headers.get('sec-fetch-site') === 'cross-site') {
    throw new BusinessError('Origen de la solicitud inválido.',403);
  }
}
export async function limit(request: Request, action: string, max: number, seconds: number, account = '') {
  const address = process.env.TRUST_PROXY === 'true'
    ? request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || request.headers.get('x-real-ip') || 'local'
    : 'local';
  const bucket = digest(action + ':' + (account || address));
  const result = await one<{hits:number}>(`INSERT INTO rate_limit(bucket,hits,expires_at) VALUES ($1,1,now()+$2*interval '1 second')
    ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN rate_limit.expires_at <= now() THEN 1 ELSE rate_limit.hits+1 END,
    expires_at=CASE WHEN rate_limit.expires_at <= now() THEN excluded.expires_at ELSE rate_limit.expires_at END RETURNING hits`,[bucket,seconds]);
  if (Math.random() < 0.02) await rows('DELETE FROM rate_limit WHERE expires_at <= now()');
  if (result && result.hits > max) throw new BusinessError('Demasiados intentos. Espera e inténtalo de nuevo.',429);
}
export function audit(tx: Sql, actor: Actor, event: string, entity: string) {
  return rows('INSERT INTO audit(business_id,account_id,event,entity) VALUES ($1,$2,$3,$4)',[actor.business_id,actor.id,event,entity],tx);
}
