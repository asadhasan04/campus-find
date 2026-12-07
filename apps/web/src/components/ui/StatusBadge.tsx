import {
  badgeToneClasses,
  claimStatusMeta,
  itemStatusMeta,
  itemTypeMeta,
  type BadgeTone,
} from '@campus-find/design-system';
import type { ClaimStatus, ItemStatus, ItemType } from '@campus-find/types';

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const palette = badgeToneClasses[tone];
  return (
    <span
      style={{
        backgroundColor: palette.bg,
        color: palette.text,
        borderColor: palette.border,
      }}
      className="inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap"
    >
      {label}
    </span>
  );
}

export function ItemStatusBadge({ status }: { status: ItemStatus }) {
  const meta = itemStatusMeta[status];
  return <Badge label={meta.label} tone={meta.tone} />;
}

export function ItemTypeBadge({ type }: { type: ItemType }) {
  const meta = itemTypeMeta[type];
  return <Badge label={meta.label} tone={meta.tone} />;
}

export function ClaimStatusBadge({ status }: { status: ClaimStatus }) {
  const meta = claimStatusMeta[status];
  return <Badge label={meta.label} tone={meta.tone} />;
}
