import Link from 'next/link';
import { Calendar, MapPin, PackageCheck, Tag } from 'lucide-react';
import type { PublicItemDTO } from '@campus-find/types';
import { ItemStatusBadge, ItemTypeBadge } from './StatusBadge';

export function ItemCard({ item }: { item: PublicItemDTO }) {
  const primaryImage = item.images[0]?.thumbnailUrl || item.images[0]?.url;
  const formattedDate = new Date(item.reportedAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <article className="group flex flex-col rounded-lg border border-[#E5E7EB] bg-white transition-colors hover:border-[#D1D5DB]">
      <Link href={`/items/${item.id}`} className="block">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-lg bg-[#F3F4F6]">
          {primaryImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={primaryImage}
              alt={item.title}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center text-[#9CA3AF]">
              <Tag className="h-7 w-7 stroke-[1.5]" />
              <span className="mt-1.5 text-xs font-medium">No photo provided</span>
            </div>
          )}
          <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
            <ItemTypeBadge type={item.type} />
          </div>
          {item.inCollegeCustody ? (
            <div className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-medium text-[#2563EB]">
              <PackageCheck className="h-3 w-3" />
              Office Custody
            </div>
          ) : null}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-3.5">
        <p className="text-xs font-medium text-[#6B7280]">{item.category.name}</p>
        <Link href={`/items/${item.id}`} className="mt-1">
          <h3 className="line-clamp-2 text-sm font-semibold text-[#1F2937] group-hover:text-[#2563EB]">
            {item.title}
          </h3>
        </Link>

        <div className="mt-2.5 flex flex-col gap-1 text-xs text-[#6B7280]">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{item.location.name}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            <span>{formattedDate}</span>
          </span>
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
          <ItemStatusBadge status={item.status} />
          <Link
            href={`/items/${item.id}`}
            className="text-xs font-semibold text-[#2563EB] hover:underline"
          >
            View Details
          </Link>
        </div>
      </div>
    </article>
  );
}
