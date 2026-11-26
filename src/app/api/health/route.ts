import { db } from '@/lib/db';
export async function GET() {
  try {
    await (await db()).query('SELECT id FROM business LIMIT 1');
    return Response.json({status:'ok'},{headers:{'Cache-Control':'no-store'}});
  } catch {
    return Response.json({status:'unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});
  }
}
