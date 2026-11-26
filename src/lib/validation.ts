import { z } from 'zod';
import { BusinessError, dateAt, day } from './domain';

export const uuid = z.uuid();
export const dateOnly = z.iso.date().refine(value => day(dateAt(value)) === value);
export const instant = z.iso.datetime({ offset: true });
export const shortText = z.string().trim().min(1).max(160);
export const description = z.string().trim().max(5000);
export const cents = z.number().int().min(0).max(10_000_000);
export const quantity = z.number().int().min(1).max(999);
export const selections = z.array(uuid).min(1).max(12).refine(ids => new Set(ids).size === ids.length, 'Hay servicios repetidos.');
export const person = z.object({name: shortText.min(2), phone: z.string().trim().min(8).max(30)});
export const slotQuery = z.object({barberId: uuid, date: dateOnly, serviceIds: selections});
export const bookingInput = person.extend({barberId: uuid, startsAt: instant, serviceIds: selections, promotionId: uuid.optional(),
  expectedTotal:z.number().int().min(0).max(120_000_000).optional(),expectedMinutes:z.number().int().min(5).max(8640).optional()});
export const tokenText = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const httpsUrl = z.url().refine(value => new URL(value).protocol === 'https:');
export const imagePath = z.string().regex(/^\/media\/[a-f0-9-]{36}\.webp$/).nullable();

export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new BusinessError('Revisa los datos ingresados. ' + (issue?.message ?? ''));
  }
  return result.data;
}
