import { loadEnvFile } from 'node:process';
import { hash } from 'bcryptjs';
import { copyFile,mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { z } from 'zod';
import { makeDataSource, one, rows } from '../src/lib/db';

async function demoImage(name:string) {
  const folder=resolve(process.env.UPLOAD_DIR??'./data/uploads','public');
  await mkdir(folder,{recursive:true});
  const filename=randomUUID()+'.webp';
  await copyFile(resolve('public/demo',name+'.webp'),resolve(folder,filename));
  return '/media/'+filename;
}

async function main() {
  try { loadEnvFile('.env'); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const url = z.string().min(1).parse(process.env.DATABASE_URL);
  const db = await makeDataSource(url).initialize();
  try {
    const task = process.argv[2];
    if (task === 'migrate') {
      const migration = db.createQueryRunner();
      await migration.connect();
      try {
        await migration.query('SELECT pg_advisory_lock(1760000000)');
        // The outer session owns the lock across concurrent container startups.
        console.log((await db.runMigrations()).map(item => item.name).join(', ') || 'Migraciones al día.');
      } finally {
        await migration.query('SELECT pg_advisory_unlock(1760000000)');
        await migration.release();
      }
    } else if (task === 'admin') {
      const email = z.email().parse(process.env.ADMIN_EMAIL).toLowerCase();
      const password = z.string().min(12).max(72).refine(value=>Buffer.byteLength(value)<=72).parse(process.env.ADMIN_PASSWORD);
      const name = z.string().trim().min(2).max(100).parse(process.env.ADMIN_NAME ?? 'Propietario');
      const added = await one(`INSERT INTO account(business_id,email,name,password_hash,role)
        SELECT id,$1,$2,$3,'owner' FROM business ORDER BY id LIMIT 1 ON CONFLICT(email) DO NOTHING RETURNING id`,
        [email,name,await hash(password,12)],db.manager);
      if (!added) throw new Error('La cuenta ya existe o no se ejecutó la migración.');
      console.log('Cuenta del propietario creada.');
    } else if (task === 'seed') {
      if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') throw new Error('El seed es para desarrollo.');
      await db.transaction(async tx => {
        const business = await one<{id:number;demo:boolean}>('SELECT id,demo FROM business ORDER BY id LIMIT 1 FOR UPDATE',[],tx);
        if (!business || business.demo || await one('SELECT id FROM service WHERE business_id=$1 LIMIT 1',[business.id],tx)) throw new Error('Usa una base recién migrada para los datos de ejemplo.');
        const {id} = business;
        await rows(`UPDATE business SET demo=true, description='Cortes, barba y cuidado personal en Santiago de los Caballeros.',
          policy='Datos de demostración. Puedes gestionar una cita de ejemplo desde su enlace privado.',
          faq='[{"question":"¿Necesito una cuenta para reservar?","answer":"No. Solo necesitas tu nombre y teléfono."}]' WHERE id=$1`,[id],tx);
        const barber = await one<{id:string}>("INSERT INTO barber(business_id,name,specialty) VALUES ($1,'Barbero de ejemplo','Cortes y barba') RETURNING id",[id],tx);
        await rows(`INSERT INTO hours(business_id,weekday,open_min,close_min)
          SELECT $1, wd, schedule.start, schedule.finish FROM generate_series(1,6) wd
          CROSS JOIN (VALUES (540,780),(840,1140)) schedule(start,finish)`,[id],tx);
        const list = await rows<{id:string;addon:boolean}>(`INSERT INTO service(business_id,name,description,category,price,minutes,position,addon) VALUES
          ($1,'Corte clásico','Corte a tijera o máquina con acabado a tu gusto.','Cabello',70000,35,1,false),
          ($1,'Degradado','Transición precisa y contornos definidos.','Cabello',90000,45,2,false),
          ($1,'Perfilado de barba','Definición de contornos y acabado limpio.','Barba',45000,25,3,false),
          ($1,'Lavado','Lavado y preparación del cabello.','Adicional',20000,10,4,true) RETURNING id,addon`,[id],tx);
        await rows('INSERT INTO barber_service SELECT $1,unnest($2::uuid[])',[barber?.id,list.map(s=>s.id)],tx);
        await rows('INSERT INTO service_addon SELECT unnest($1::uuid[]),$2',[list.filter(s=>!s.addon).map(s=>s.id),list.find(s=>s.addon)?.id],tx);
        const [pomada,aceite,fade,beard,texture]=await Promise.all(['pomada','aceite','degradado','barba','textura'].map(demoImage));
        await rows(`INSERT INTO product(business_id,name,description,category,cost,price,stock,minimum,image) VALUES
          ($1,'Pomada mate','Fijación y acabado mate. Producto ilustrativo.','Cabello',35000,75000,12,3,$2),
          ($1,'Aceite para barba','Cuidado diario. Producto ilustrativo.','Barba',27000,65000,8,2,$3)`,[id,pomada,aceite],tx);
        await rows(`INSERT INTO gallery(business_id,title,category,image,position) VALUES
          ($1,'Degradado bajo','Cortes',$2,1),($1,'Perfilado','Barba',$3,2),($1,'Corte texturizado','Cortes',$4,3)`,[id,fade,beard,texture],tx);
      });
      console.log('Datos de ejemplo cargados.');
    } else throw new Error('Usa migrate, admin o seed.');
  } finally { await db.destroy(); }
}
main().catch(error => { console.error(error instanceof z.ZodError ? 'Revisa las variables de entorno requeridas.' : error.message); process.exitCode = 1; });
