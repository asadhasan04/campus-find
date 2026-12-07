export type RoleName =
  | 'STUDENT'
  | 'FACULTY'
  | 'STAFF'
  | 'MODERATOR'
  | 'SUPER_ADMIN';

export type Designation = 'STUDENT' | 'FACULTY' | 'STAFF';

export type ItemType = 'LOST' | 'FOUND';

export type ItemStatus =
  | 'REPORTED_LOST'
  | 'REPORTED_FOUND'
  | 'AWAITING_DEPOSIT'
  | 'IN_COLLEGE_CUSTODY'
  | 'CLAIM_PENDING'
  | 'CLAIM_UNDER_REVIEW'
  | 'VERIFIED'
  | 'RETURNED'
  | 'DISPUTED'
  | 'REJECTED'
  | 'ARCHIVED';

export type ClaimStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'DISPUTED';

export type CustodyStatus =
  | 'AWAITING_DEPOSIT'
  | 'IN_CUSTODY'
  | 'RELEASE_AUTHORIZED'
  | 'RETURNED'
  | 'ARCHIVED';

export type ContactPreference =
  | 'IN_APP_ONLY'
  | 'OFFICE_HANDOVER'
  | 'COLLEGE_EMAIL';

export type FoundCustodySituation =
  | 'WITH_FINDER'
  | 'DEPOSITED_AT_OFFICE'
  | 'WILL_DEPOSIT_SOON';

export type MisconductCategory =
  | 'REWARD_DEMAND'
  | 'HARASSMENT'
  | 'THREATS'
  | 'REFUSAL_TO_RETURN'
  | 'FAKE_REPORT'
  | 'SUSPICIOUS_BEHAVIOUR'
  | 'OTHER';

export type MisconductStatus =
  | 'OPEN'
  | 'INVESTIGATING'
  | 'ESCALATED'
  | 'RESOLVED'
  | 'DISMISSED';

export type NotificationType =
  | 'POSSIBLE_MATCH'
  | 'CLAIM_SUBMITTED'
  | 'CLAIM_APPROVED'
  | 'CLAIM_REJECTED'
  | 'CLAIM_DISPUTED'
  | 'CLAIM_UPDATED'
  | 'CUSTODY_CONFIRMED'
  | 'HANDOVER_REMINDER'
  | 'MISCONDUCT_UPDATE'
  | 'ADMIN_ANNOUNCEMENT';

export interface AuthUserDTO {
  id: string;
  fullName: string;
  email: string;
  department: string;
  course: string | null;
  yearOfStudy: string | null;
  designation: Designation;
  role: RoleName;
  emailVerified: boolean;
  mfaEnabled: boolean;
  isRestricted: boolean;
  createdAt: string;
}

export interface CategoryDTO {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isHighValue: boolean;
}

export interface LocationDTO {
  id: string;
  name: string;
  slug: string;
  building: string | null;
  zone: string | null;
}

export type ItemImageVisibility = 'PUBLIC' | 'PRIVATE_EVIDENCE';

export interface ItemImageDTO {
  id: string;
  visibility: ItemImageVisibility;
  url: string | null;
  thumbnailUrl: string | null;
  sortOrder: number;
}

/**
 * Public item card / detail payload.
 * Never includes reporter personal phone numbers, hidden identifying details,
 * full serial numbers, or exact vault/bin storage references.
 */
export interface PublicItemDTO {
  id: string;
  reportCode: string;
  type: ItemType;
  title: string;
  description: string;
  status: ItemStatus;
  inCollegeCustody: boolean;
  isHighValue: boolean;
  category: CategoryDTO;
  location: LocationDTO;
  occurredAt: string;
  reportedAt: string;
  contactPreference: ContactPreference;
  images: ItemImageDTO[];
  reporterSummary: {
    id: string;
    displayName: string;
    department: string;
  };
}

export interface MatchBreakdown {
  nameScore: number;
  categoryScore: number;
  locationScore: number;
  dateScore: number;
  descriptionScore: number;
}

export interface MatchResultDTO {
  id: string;
  lostItemId: string;
  foundItemId: string;
  score: number;
  breakdown: MatchBreakdown;
  disclaimer: string;
  candidateItem: PublicItemDTO;
  createdAt: string;
}

export interface ClaimDTO {
  id: string;
  claimCode: string;
  itemId: string;
  claimantId: string;
  status: ClaimStatus;
  identifyingDescription: string;
  ownershipDetails: string | null;
  collectionAuthCode: string | null;
  reviewNotes: string | null;
  createdAt: string;
  updatedAt: string;
  item?: PublicItemDTO;
}

export interface CustodyRecordDTO {
  id: string;
  custodyCode: string;
  itemId: string;
  status: CustodyStatus;
  receivedAt: string | null;
  releasedAt: string | null;
  twoPersonRequired: boolean;
  storageReference?: string | null;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  meta: PaginationMeta;
}

export const PRIVILEGED_ROLES: readonly RoleName[] = [
  'STAFF',
  'MODERATOR',
  'SUPER_ADMIN',
] as const;

export const ALLOWED_ITEM_STATUS_TRANSITIONS: Record<ItemStatus, readonly ItemStatus[]> = {
  REPORTED_LOST: ['CLAIM_PENDING', 'VERIFIED', 'RETURNED', 'REJECTED', 'ARCHIVED'],
  REPORTED_FOUND: ['AWAITING_DEPOSIT', 'IN_COLLEGE_CUSTODY', 'CLAIM_PENDING', 'REJECTED', 'ARCHIVED'],
  AWAITING_DEPOSIT: ['IN_COLLEGE_CUSTODY', 'CLAIM_PENDING', 'REJECTED', 'ARCHIVED'],
  IN_COLLEGE_CUSTODY: ['CLAIM_PENDING', 'CLAIM_UNDER_REVIEW', 'VERIFIED', 'DISPUTED', 'ARCHIVED'],
  CLAIM_PENDING: ['CLAIM_UNDER_REVIEW', 'VERIFIED', 'DISPUTED', 'REJECTED', 'IN_COLLEGE_CUSTODY'],
  CLAIM_UNDER_REVIEW: ['VERIFIED', 'DISPUTED', 'REJECTED', 'IN_COLLEGE_CUSTODY'],
  VERIFIED: ['RETURNED', 'DISPUTED'],
  RETURNED: ['ARCHIVED'],
  DISPUTED: ['CLAIM_UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'IN_COLLEGE_CUSTODY'],
  REJECTED: ['ARCHIVED'],
  ARCHIVED: [],
};

export const ALLOWED_CLAIM_STATUS_TRANSITIONS: Record<ClaimStatus, readonly ClaimStatus[]> = {
  PENDING: ['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'DISPUTED'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED', 'DISPUTED'],
  APPROVED: ['DISPUTED'],
  REJECTED: [],
  DISPUTED: ['UNDER_REVIEW', 'APPROVED', 'REJECTED'],
};

export const ALLOWED_CUSTODY_STATUS_TRANSITIONS: Record<CustodyStatus, readonly CustodyStatus[]> = {
  AWAITING_DEPOSIT: ['IN_CUSTODY', 'ARCHIVED'],
  IN_CUSTODY: ['RELEASE_AUTHORIZED', 'ARCHIVED'],
  RELEASE_AUTHORIZED: ['RETURNED', 'IN_CUSTODY'],
  RETURNED: ['ARCHIVED'],
  ARCHIVED: [],
};
