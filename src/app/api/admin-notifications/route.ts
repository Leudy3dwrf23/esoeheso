import { notifications } from '@/lib/admin-queries';
import { endpoint } from '@/lib/http';
import { requireUser } from '@/lib/security';
export async function GET() {return endpoint(async()=>notifications(await requireUser()));}
