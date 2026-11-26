import 'reflect-metadata';
import { DataSource, type EntityManager } from 'typeorm';
import { Initial1760000000000 } from './migrations/initial';

export function makeDataSource(url: string) {
  return new DataSource({
    type: 'postgres', url, synchronize: false, migrations: [Initial1760000000000],
    poolSize: 10, extra: { connectionTimeoutMillis: 4000 },
  });
}

const state = globalThis as typeof globalThis & { yeikerDatabase?: Promise<DataSource> };

export async function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Falta DATABASE_URL.');
  state.yeikerDatabase ??= makeDataSource(url).initialize().catch(error => {
    delete state.yeikerDatabase;
    throw error;
  });
  return state.yeikerDatabase;
}

export type Sql = Pick<EntityManager, 'query'>;

export async function rows<T>(sql: string, args: unknown[] = [], manager?: Sql): Promise<T[]> {
  return (manager ?? (await db()).manager).query<T[]>(sql, args);
}

export async function one<T>(sql: string, args: unknown[] = [], manager?: Sql): Promise<T | undefined> {
  return (await rows<T>(sql, args, manager))[0];
}

export async function transaction<T>(run: (tx: EntityManager) => Promise<T>) {
  return (await db()).transaction(run);
}
