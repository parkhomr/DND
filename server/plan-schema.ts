import { z } from 'zod';
const id = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[\p{L}\p{N}_:., -]+$/u)
  .refine((v) => !['__proto__', 'constructor', 'prototype'].includes(v));
export const primitiveSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('check'),
      skill: z.enum([
        'observe',
        'persuade',
        'deceive',
        'intimidate',
        'stealth',
        'athletics',
        'craft',
        'survival',
      ]),
      target: id,
    })
    .strict(),
  z
    .object({
      type: z.literal('transfer'),
      from: id,
      to: id,
      resource: id,
      amount: z.number().int().positive().max(500),
    })
    .strict(),
  z
    .object({
      type: z.literal('condition'),
      target: id,
      condition: z.enum(['disguised', 'hidden', 'prepared', 'warded', 'forged']),
      operation: z.enum(['apply', 'remove']),
    })
    .strict(),
  z
    .object({
      type: z.literal('relationship'),
      target: id,
      approach: z.enum(['help', 'threaten', 'bargain', 'betray']),
    })
    .strict(),
  z
    .object({
      type: z.literal('object'),
      target: id,
      operation: z.enum(['inspect', 'unlock', 'open', 'disarm', 'destroy', 'repair', 'set_trap']),
    })
    .strict(),
  z
    .object({ type: z.literal('recruit'), target: id, operation: z.enum(['hire', 'dismiss']) })
    .strict(),
  z
    .object({
      type: z.literal('property'),
      target: id,
      operation: z.enum(['rent', 'buy', 'upgrade', 'found']),
    })
    .strict(),
  z
    .object({
      type: z.literal('faction'),
      target: id,
      operation: z.enum(['support', 'sabotage', 'negotiate', 'organize']),
    })
    .strict(),
  z
    .object({
      type: z.literal('adventure'),
      target: id,
      operation: z.enum(['discover', 'accept', 'resolve', 'abandon']),
    })
    .strict(),
  z.object({ type: z.literal('travel'), target: id }).strict(),
  z.object({ type: z.literal('fact'), text: z.string().min(1).max(240) }).strict(),
  z.object({ type: z.literal('combat'), target: id }).strict(),
]);
export const actionPlanSchema = z
  .object({
    title: z.string().min(1).max(120),
    steps: z
      .array(
        z
          .object({
            label: z.string().min(1).max(180),
            primitives: z.array(primitiveSchema).min(1).max(4),
          })
          .strict(),
      )
      .min(1)
      .max(6),
  })
  .strict();
const exportedPlanSchema = z.toJSONSchema(actionPlanSchema, { target: 'draft-7' });
const { $schema: _, ...schemaBody } = exportedPlanSchema;
// Enum literals are accepted by the strict Responses schema subset.
function responseSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(responseSchema);
  if (!value || typeof value !== 'object') return value;
  const record = value as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(record).map(([key, val]) =>
      key === 'const' ? ['enum', [val]] : [key, responseSchema(val)],
    ),
  );
}
export const planJSONSchema = responseSchema(schemaBody) as Record<string, unknown>;
