import {
  ALLOWED_CLAIM_STATUS_TRANSITIONS,
  ALLOWED_CUSTODY_STATUS_TRANSITIONS,
  ALLOWED_ITEM_STATUS_TRANSITIONS,
  type ClaimStatus,
  type CustodyStatus,
  type ItemStatus,
  type MatchBreakdown,
} from '@campus-find/types';

export function canTransitionItemStatus(from: ItemStatus, to: ItemStatus): boolean {
  return ALLOWED_ITEM_STATUS_TRANSITIONS[from].includes(to);
}

export function canTransitionClaimStatus(from: ClaimStatus, to: ClaimStatus): boolean {
  return ALLOWED_CLAIM_STATUS_TRANSITIONS[from].includes(to);
}

export function canTransitionCustodyStatus(from: CustodyStatus, to: CustodyStatus): boolean {
  return ALLOWED_CUSTODY_STATUS_TRANSITIONS[from].includes(to);
}

export const MATCH_DISCLAIMER =
  'This may be your item. Please verify its identifying details before submitting a claim.';

export const NO_FORCED_REWARD_POLICY =
  'CAMPUS FIND strictly prohibits demanding money, rewards, or personal favours for returning found property. Coercion, threats, or refusal to return belongings violates college policy and will be escalated to moderators and college administration.';

export const DEFAULT_MATCH_WEIGHTS = {
  name: 0.3,
  category: 0.2,
  location: 0.25,
  date: 0.15,
  description: 0.1,
} as const;

export const DEFAULT_MATCH_THRESHOLD = 0.45;

export const DEFAULT_CATEGORIES = [
  { name: 'Electronics', slug: 'electronics', isHighValue: true },
  { name: 'Mobile Phones', slug: 'mobile-phones', isHighValue: true },
  { name: 'Wallets and Money', slug: 'wallets-and-money', isHighValue: true },
  { name: 'ID Cards', slug: 'id-cards', isHighValue: false },
  { name: 'Books and Notebooks', slug: 'books-and-notebooks', isHighValue: false },
  { name: 'Bags', slug: 'bags', isHighValue: false },
  { name: 'Clothing', slug: 'clothing', isHighValue: false },
  { name: 'Accessories', slug: 'accessories', isHighValue: false },
  { name: 'Keys', slug: 'keys', isHighValue: false },
  { name: 'Stationery', slug: 'stationery', isHighValue: false },
  { name: 'Other', slug: 'other', isHighValue: false },
] as const;

export const DEFAULT_LOCATIONS = [
  { name: 'Central Library', slug: 'library', building: 'Academic Block A', zone: 'Central Campus' },
  { name: 'Main Canteen', slug: 'canteen', building: 'Student Center', zone: 'Central Campus' },
  { name: 'Lecture Classrooms', slug: 'classroom', building: 'Academic Block B', zone: 'North Wing' },
  { name: 'Computer & Science Labs', slug: 'laboratory', building: 'Tech Block', zone: 'North Wing' },
  { name: 'Student Parking Area', slug: 'parking-area', building: 'Gate 2', zone: 'West Perimeter' },
  { name: 'Main Auditorium', slug: 'auditorium', building: 'Cultural Hall', zone: 'Central Campus' },
  { name: 'Sports Ground & Complex', slug: 'sports-ground', building: 'Athletics Field', zone: 'South Wing' },
  { name: 'Department Office', slug: 'department-office', building: 'Admin Block', zone: 'Central Campus' },
  { name: 'Student Hostel', slug: 'hostel', building: 'Residential Halls', zone: 'East Wing' },
  { name: 'Other Campus Location', slug: 'other', building: null, zone: 'Campus' },
] as const;

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'in', 'on', 'at', 'near', 'with', 'for', 'of', 'to', 'my', 'i', 'was', 'is',
]);

export function tokenizeText(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

export function jaccardSimilarity(a: string, b: string): number {
  const setA = new Set(tokenizeText(a));
  const setB = new Set(tokenizeText(b));
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export interface MatchCandidateInput {
  title: string;
  description: string;
  categoryId: string;
  locationId: string;
  locationZone?: string | null;
  occurredAt: Date;
}

export interface MatchWeights {
  name: number;
  category: number;
  location: number;
  date: number;
  description: number;
}

/**
 * Computes a rule-based similarity score between a lost item and found item.
 * Weighted signals are configurable and never constitute proof of ownership.
 */
export function computeItemMatchScore(
  lost: MatchCandidateInput,
  found: MatchCandidateInput,
  weights: MatchWeights = DEFAULT_MATCH_WEIGHTS
): { score: number; breakdown: MatchBreakdown } {
  const nameRaw = jaccardSimilarity(lost.title, found.title);
  const categoryRaw = lost.categoryId === found.categoryId ? 1 : 0;

  let locationRaw = 0;
  if (lost.locationId === found.locationId) {
    locationRaw = 1;
  } else if (lost.locationZone && found.locationZone && lost.locationZone === found.locationZone) {
    locationRaw = 0.5;
  }

  const diffDays =
    Math.abs(lost.occurredAt.getTime() - found.occurredAt.getTime()) / (1000 * 60 * 60 * 24);
  const dateRaw = diffDays <= 1 ? 1 : diffDays <= 3 ? 0.75 : diffDays <= 7 ? 0.5 : diffDays <= 14 ? 0.25 : 0;

  const descriptionRaw = jaccardSimilarity(lost.description, found.description);

  const breakdown: MatchBreakdown = {
    nameScore: Number((nameRaw * weights.name).toFixed(4)),
    categoryScore: Number((categoryRaw * weights.category).toFixed(4)),
    locationScore: Number((locationRaw * weights.location).toFixed(4)),
    dateScore: Number((dateRaw * weights.date).toFixed(4)),
    descriptionScore: Number((descriptionRaw * weights.description).toFixed(4)),
  };

  const score = Number(
    (
      breakdown.nameScore +
      breakdown.categoryScore +
      breakdown.locationScore +
      breakdown.dateScore +
      breakdown.descriptionScore
    ).toFixed(4)
  );

  return { score, breakdown };
}

export const COLLEGE_EMAIL_DOMAIN = 'rnsit.ac.in';
export const DEFAULT_ALLOWED_EMAIL_DOMAINS = [COLLEGE_EMAIL_DOMAIN] as const;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isAllowedCollegeEmail(
  email: string,
  allowedDomains: readonly string[] = DEFAULT_ALLOWED_EMAIL_DOMAINS
): boolean {
  const normalized = normalizeEmail(email);
  const parts = normalized.split('@');
  if (parts.length !== 2 || !parts[0]) return false;
  const domain = parts[1];
  return allowedDomains.some((allowed) => domain === allowed.trim().toLowerCase());
}
