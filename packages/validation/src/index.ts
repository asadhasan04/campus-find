import { z } from 'zod';

export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 128;
export const ALLOWED_STUDENT_EMAIL_DOMAIN = 'rnsit.ac.in';

const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, 'Password must be at least 6 characters long')
  .max(PASSWORD_MAX_LENGTH, 'Password cannot exceed 128 characters');

const normalizedEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address');

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required').max(120),
    email: normalizedEmailSchema.refine(
      (val) => val.split('@')[1] === ALLOWED_STUDENT_EMAIL_DOMAIN,
      {
        message: 'Only @rnsit.ac.in college email addresses are allowed (e.g., student@rnsit.ac.in)',
      }
    ),
    password: passwordSchema,
    confirmPassword: z.string(),
    department: z.string().trim().min(2, 'Department is required').max(100),
    course: z.string().trim().max(100).optional().nullable(),
    yearOfStudy: z.string().trim().max(30).optional().nullable(),
    designation: z.enum(['STUDENT', 'FACULTY', 'STAFF']),
    acceptedConductPolicy: z.literal(true, {
      errorMap: () => ({
        message: 'You must agree to the Campus Conduct & No-Forced-Reward Policy',
      }),
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({
  email: normalizedEmailSchema,
  password: z.string().min(1, 'Password is required'),
  mfaCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'MFA code must be 6 digits')
    .optional(),
});

export const verifyEmailSchema = z.object({
  email: normalizedEmailSchema,
  otp: z.string().trim().regex(/^\d{6}$/, 'Verification code must be 6 digits'),
});

export const resendVerificationSchema = z.object({
  email: normalizedEmailSchema,
});

export const forgotPasswordSchema = z.object({
  email: normalizedEmailSchema,
});

export const resetPasswordSchema = z
  .object({
    email: normalizedEmailSchema,
    token: z.string().trim().min(6, 'Reset code or token is required'),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  department: z.string().trim().min(2).max(100).optional(),
  course: z.string().trim().max(100).optional().nullable(),
  yearOfStudy: z.string().trim().max(30).optional().nullable(),
});

export const createLostItemSchema = z.object({
  title: z.string().trim().min(3, 'Item name must be at least 3 characters').max(140),
  categoryId: z.string().uuid('Select a valid category'),
  description: z.string().trim().min(10, 'Provide a helpful public description').max(2000),
  locationId: z.string().uuid('Select a campus location'),
  occurredAt: z.string().datetime({ message: 'Valid date and time required' }),
  hiddenIdentifyingDetails: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .nullable(),
  contactPreference: z.enum(['IN_APP_ONLY', 'OFFICE_HANDOVER', 'COLLEGE_EMAIL']),
  isHighValue: z.boolean().optional().default(false),
});

export const createFoundItemSchema = z.object({
  title: z.string().trim().min(3, 'Item name must be at least 3 characters').max(140),
  categoryId: z.string().uuid('Select a valid category'),
  description: z.string().trim().min(10, 'Provide a general public description').max(2000),
  locationId: z.string().uuid('Select a campus location'),
  occurredAt: z.string().datetime({ message: 'Valid date and time required' }),
  hiddenIdentifyingDetails: z.string().trim().max(1000).optional().nullable(),
  custodySituation: z.enum(['WITH_FINDER', 'DEPOSITED_AT_OFFICE', 'WILL_DEPOSIT_SOON']),
  isHighValue: z.boolean().optional().default(false),
  acceptedConductPolicy: z.literal(true, {
    errorMap: () => ({
      message: 'Confirm compliance with the Campus No-Forced-Reward Policy',
    }),
  }),
});

export const itemSearchQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  type: z.enum(['LOST', 'FOUND']).optional(),
  categoryId: z.string().uuid().optional(),
  locationId: z.string().uuid().optional(),
  status: z
    .enum([
      'REPORTED_LOST',
      'REPORTED_FOUND',
      'AWAITING_DEPOSIT',
      'IN_COLLEGE_CUSTODY',
      'CLAIM_PENDING',
      'CLAIM_UNDER_REVIEW',
      'VERIFIED',
      'RETURNED',
      'DISPUTED',
      'REJECTED',
      'ARCHIVED',
    ])
    .optional(),
  inCustodyOnly: z.coerce.boolean().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  sort: z.enum(['newest', 'relevance']).optional().default('newest'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(48).optional().default(18),
});

export const createClaimSchema = z.object({
  itemId: z.string().uuid('Valid item ID required'),
  identifyingDescription: z
    .string()
    .trim()
    .min(15, 'Describe unique identifying marks or characteristics (min 15 chars)')
    .max(2000),
  ownershipDetails: z.string().trim().max(1500).optional().nullable(),
  verificationAnswers: z.record(z.string().max(500)).optional(),
});

export const reviewClaimSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'DISPUTED']),
  reviewNotes: z.string().trim().min(5, 'Review notes are required').max(1500),
});

export const custodyIntakeSchema = z.object({
  itemId: z.string().uuid(),
  storageReference: z.string().trim().min(2, 'Storage reference required').max(120),
  twoPersonRequired: z.boolean().optional().default(false),
  intakeNotes: z.string().trim().max(1000).optional(),
});

export const custodyHandoverSchema = z.object({
  claimId: z.string().uuid(),
  collectionAuthCode: z.string().trim().min(6).max(32),
  recipientIdentityVerified: z.literal(true, {
    errorMap: () => ({ message: 'Physical ID verification must be confirmed' }),
  }),
  secondVerifierStaffId: z.string().uuid().optional(),
  handoverNotes: z.string().trim().max(1000).optional(),
});

export const createMisconductSchema = z.object({
  category: z.enum([
    'REWARD_DEMAND',
    'HARASSMENT',
    'THREATS',
    'REFUSAL_TO_RETURN',
    'FAKE_REPORT',
    'SUSPICIOUS_BEHAVIOUR',
    'OTHER',
  ]),
  description: z.string().trim().min(15, 'Provide details about the incident').max(2000),
  targetItemId: z.string().uuid().optional().nullable(),
  targetClaimId: z.string().uuid().optional().nullable(),
  accusedUserId: z.string().uuid().optional().nullable(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateLostItemInput = z.infer<typeof createLostItemSchema>;
export type CreateFoundItemInput = z.infer<typeof createFoundItemSchema>;
export type ItemSearchQuery = z.infer<typeof itemSearchQuerySchema>;
export type CreateClaimInput = z.infer<typeof createClaimSchema>;
export type ReviewClaimInput = z.infer<typeof reviewClaimSchema>;
