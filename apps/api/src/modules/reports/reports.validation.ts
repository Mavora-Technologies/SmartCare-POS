import { z } from 'zod';

export const reportQuerySchema = z.object({
  type: z.string().optional(),
  branchId: z.string().optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const runReportSchema = z.object({
  reportKey: z.string().min(2).max(100),
  templateId: z.number().int().positive().nullable().optional(),
  branchId: z.union([z.number().int().positive(), z.string(), z.null()]).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  exportFormat: z.enum(['CSV', 'JSON']).optional().default('CSV'),
});

export const createTemplateSchema = z.object({
  name: z.string().trim().min(3).max(160),
  description: z.string().trim().max(300).optional().nullable(),
  baseReportKey: z.string().min(2).max(100),
  defaultBranchId: z.union([z.number().int().positive(), z.string(), z.null()]).optional(),
  defaultFormat: z.enum(['CSV', 'JSON']).optional().default('CSV'),
});

export const createScheduleSchema = z.object({
  label: z.string().trim().min(3).max(160),
  reportKey: z.string().min(2).max(100),
  templateId: z.number().int().positive().nullable().optional(),
  branchId: z.union([z.number().int().positive(), z.string(), z.null()]).optional(),
  frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']),
  exportFormat: z.enum(['CSV', 'JSON']).optional().default('CSV'),
  recipientEmails: z.string().trim().min(5).max(1000),
});

export type ReportQueryInput = z.infer<typeof reportQuerySchema>;