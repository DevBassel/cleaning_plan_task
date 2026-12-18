import { z } from 'zod';
import { dateOrTimestampQuerySchema } from '../scans/scans.schemas.js';

export const MAX_OVERDUE_REPORT_DAYS = 366;

export const overdueReportQuerySchema = z
  .object({
    room_id: z.uuid({ error: 'room_id must be a valid UUID' }).optional(),
    staff_id: z.uuid({ error: 'staff_id must be a valid UUID' }).optional(),
    from: dateOrTimestampQuerySchema.optional(),
    to: dateOrTimestampQuerySchema.optional(),
  })
  .strict();

const proofFormatSchema = z
  .string({ error: 'format is required and must be csv or pdf' })
  .trim()
  .transform((value) => value.toLowerCase())
  .pipe(
    z.enum(['csv', 'pdf'], {
      error: 'format must be either csv or pdf',
    }),
  );

export const proofExportQuerySchema = z
  .object({
    room_id: z.uuid({ error: 'room_id must be a valid UUID' }).optional(),
    from: dateOrTimestampQuerySchema.optional(),
    to: dateOrTimestampQuerySchema.optional(),
    format: proofFormatSchema,
  })
  .strict();

export type OverdueReportQuery = z.infer<typeof overdueReportQuerySchema>;
export type ProofExportQuery = z.infer<typeof proofExportQuerySchema>;
