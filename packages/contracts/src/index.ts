import { z } from 'zod';

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address.').max(254);
export const passwordSchema = z.string().min(12, 'Use at least 12 characters.').max(128, 'Use at most 128 characters.');
export const timezoneSchema = z.string().max(80).refine((value) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, 'Choose a valid timezone.');

export const registerSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name.').max(80),
  email: emailSchema,
  password: passwordSchema,
  timezone: timezoneSchema,
}).strict();
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.').max(128),
}).strict();
export const emailRequestSchema = z.object({ email: emailSchema }).strict();
export const tokenSchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/, 'This link is invalid.') }).strict();
export const resetPasswordSchema = tokenSchema.extend({ password: passwordSchema });
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
}).strict().refine((value) => value.currentPassword !== value.newPassword, {
  message: 'Choose a different new password.',
  path: ['newPassword'],
});
export const profileSchema = z.object({ name: registerSchema.shape.name, timezone: timezoneSchema }).strict();
export const reauthenticateSchema = z.object({ password: z.string().min(1).max(128) }).strict();
export const userSchema = z.object({
  id: z.string(),
  email: emailSchema,
  name: z.string(),
  timezone: z.string(),
  emailVerified: z.boolean(),
  createdAt: z.string().datetime(),
});
export const sessionSchema = z.object({ user: userSchema, csrfToken: z.string() });
export const messageSchema = z.object({ message: z.string() });
export const activitySchema = z.array(z.object({ id: z.string(), action: z.string(), createdAt: z.string().datetime() }));

export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
export const MAX_DOCUMENTS_PER_USER = 500;
export const MAX_STORAGE_BYTES_PER_USER = 1024 * 1024 * 1024;
export const documentMimeTypes = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const documentCategories = [
  'IDENTITY', 'INSURANCE', 'BILL_INVOICE', 'BANK_STATEMENT', 'PROPERTY', 'RENTAL',
  'VEHICLE', 'MEDICAL', 'EDUCATION', 'WARRANTY', 'TRAVEL', 'OTHER',
] as const;
export const documentCategorySchema = z.enum(documentCategories);
export type DocumentCategory = z.infer<typeof documentCategorySchema>;
export type DocumentMimeType = (typeof documentMimeTypes)[number];
export const documentCategoryLabels: Record<DocumentCategory, string> = {
  IDENTITY: 'Identity',
  INSURANCE: 'Insurance',
  BILL_INVOICE: 'Bills & invoices',
  BANK_STATEMENT: 'Bank statements',
  PROPERTY: 'Property',
  RENTAL: 'Rental',
  VEHICLE: 'Vehicle',
  MEDICAL: 'Medical',
  EDUCATION: 'Education',
  WARRANTY: 'Warranty',
  TRAVEL: 'Travel',
  OTHER: 'Other',
};
export const documentNameSchema = z.string().trim().min(1, 'Enter a name.').max(160, 'Use at most 160 characters.');
export const documentIdSchema = z.string().uuid();
export const documentSchema = z.object({
  id: documentIdSchema,
  name: z.string(),
  mimeType: z.enum(documentMimeTypes),
  sizeBytes: z.number().int().nonnegative(),
  category: documentCategorySchema,
  createdAt: z.string().datetime(),
});
export const documentListSchema = z.array(documentSchema);
export const updateDocumentSchema = z.object({
  name: documentNameSchema.optional(),
  category: documentCategorySchema.optional(),
}).strict().refine((value) => value.name !== undefined || value.category !== undefined, { message: 'Nothing to update.' });
export type DocumentSummary = z.infer<typeof documentSchema>;
export type UpdateDocumentInput = z.infer<typeof updateDocumentSchema>;

export const exportSchema = z.object({
  schemaVersion: z.literal(2),
  exportedAt: z.string().datetime(),
  profile: userSchema,
  activity: activitySchema,
  documents: documentListSchema,
});
export const errorSchema = z.object({
  statusCode: z.number(),
  code: z.string(),
  message: z.string(),
  requestId: z.string(),
});
export type UserProfile = z.infer<typeof userSchema>;
export type Session = z.infer<typeof sessionSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
export type Activity = z.infer<typeof activitySchema>;
