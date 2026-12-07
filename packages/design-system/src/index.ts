import type { ClaimStatus, ItemStatus, ItemType } from '@campus-find/types';

export const colors = {
  primary: '#2563EB',
  primaryHover: '#1D4ED8',
  primarySoft: '#EFF6FF',
  primaryBorder: '#BFDBFE',

  textPrimary: '#1F2937',
  textSecondary: '#6B7280',
  textMuted: '#9CA3AF',

  bgPage: '#FFFFFF',
  bgSecondary: '#F3F4F6',
  bgHover: '#F9FAFB',
  border: '#E5E7EB',
  borderStrong: '#D1D5DB',

  success: '#16A34A',
  successSoft: '#F0FDF4',
  successBorder: '#BBF7D0',

  warning: '#D97706',
  warningSoft: '#FFFBEB',
  warningBorder: '#FDE68A',

  error: '#DC2626',
  errorSoft: '#FEF2F2',
  errorBorder: '#FECACA',
} as const;

export const typography = {
  fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  sizes: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 20,
    '2xl': 24,
    '3xl': 30,
  },
  weights: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },
} as const;

export const radius = {
  sm: 6,
  md: 8,
  lg: 10,
  full: 9999,
} as const;

export const spacing = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
} as const;

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'error';

export interface StatusMeta {
  label: string;
  tone: BadgeTone;
}

export const itemTypeMeta: Record<ItemType, StatusMeta> = {
  LOST: { label: 'Lost', tone: 'error' },
  FOUND: { label: 'Found', tone: 'primary' },
};

export const itemStatusMeta: Record<ItemStatus, StatusMeta> = {
  REPORTED_LOST: { label: 'Reported Lost', tone: 'error' },
  REPORTED_FOUND: { label: 'Reported Found', tone: 'neutral' },
  AWAITING_DEPOSIT: { label: 'Awaiting Office Deposit', tone: 'warning' },
  IN_COLLEGE_CUSTODY: { label: 'In College Custody', tone: 'primary' },
  CLAIM_PENDING: { label: 'Claim Pending', tone: 'warning' },
  CLAIM_UNDER_REVIEW: { label: 'Claim Under Review', tone: 'warning' },
  VERIFIED: { label: 'Ownership Verified', tone: 'success' },
  RETURNED: { label: 'Returned', tone: 'success' },
  DISPUTED: { label: 'Disputed', tone: 'error' },
  REJECTED: { label: 'Rejected', tone: 'error' },
  ARCHIVED: { label: 'Archived', tone: 'neutral' },
};

export const claimStatusMeta: Record<ClaimStatus, StatusMeta> = {
  PENDING: { label: 'Pending Review', tone: 'warning' },
  UNDER_REVIEW: { label: 'Under Review', tone: 'primary' },
  APPROVED: { label: 'Approved', tone: 'success' },
  REJECTED: { label: 'Rejected', tone: 'error' },
  DISPUTED: { label: 'Disputed', tone: 'error' },
};

export const badgeToneClasses: Record<
  BadgeTone,
  { bg: string; text: string; border: string }
> = {
  neutral: { bg: colors.bgSecondary, text: colors.textPrimary, border: colors.border },
  primary: { bg: colors.primarySoft, text: colors.primary, border: colors.primaryBorder },
  success: { bg: colors.successSoft, text: colors.success, border: colors.successBorder },
  warning: { bg: colors.warningSoft, text: colors.warning, border: colors.warningBorder },
  error: { bg: colors.errorSoft, text: colors.error, border: colors.errorBorder },
};
