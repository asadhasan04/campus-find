'use client';

import React from 'react';
import { ChevronLeft } from 'lucide-react';
import type { CategoryDTO, ItemStatus, ItemType, LocationDTO } from '@campus-find/types';
import { itemStatusMeta } from '@campus-find/design-system';

export interface CatalogueFilters {
  q?: string;
  type?: ItemType;
  categoryId?: string;
  locationId?: string;
  status?: ItemStatus;
  inCustodyOnly?: boolean;
  dateFrom?: string;
  dateTo?: string;
  sort: 'newest' | 'relevance';
}

export interface SidebarFilterProps {
  categories: CategoryDTO[];
  locations: LocationDTO[];
  filters: CatalogueFilters;
  onChange: (next: Partial<CatalogueFilters>) => void;
  onReset: () => void;
}

const PUBLIC_FILTER_STATUSES: ItemStatus[] = [
  'REPORTED_LOST',
  'REPORTED_FOUND',
  'AWAITING_DEPOSIT',
  'IN_COLLEGE_CUSTODY',
  'CLAIM_PENDING',
  'RETURNED',
];

export function SidebarFilter({
  categories,
  locations,
  filters,
  onChange,
  onReset,
}: SidebarFilterProps) {
  return (
    <aside aria-label="Catalogue filters" className="w-full shrink-0 space-y-6 lg:w-60">
      {/* Category Tree */}
      <section>
        <h2 className="mb-2.5 text-sm font-semibold text-[#1F2937]">Category</h2>
        <div className="space-y-1 text-sm">
          <button
            type="button"
            onClick={() => onChange({ categoryId: undefined })}
            className={`flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left cursor-pointer ${
              !filters.categoryId
                ? 'bg-[#F3F4F6] font-medium text-[#1F2937]'
                : 'text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#1F2937]'
            }`}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            All categories
          </button>
          {categories.map((cat) => {
            const active = filters.categoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onChange({ categoryId: active ? undefined : cat.id })}
                className={`block w-full rounded-md px-3 py-1.5 text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#F3F4F6] font-medium text-[#1F2937]'
                    : 'text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#1F2937]'
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>
      </section>

      {/* Item Type */}
      <section className="border-t border-[#E5E7EB] pt-5">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#1F2937]">Report Type</h2>
          {filters.type ? (
            <button
              type="button"
              onClick={() => onChange({ type: undefined })}
              className="text-xs text-[#6B7280] hover:text-[#2563EB] cursor-pointer"
            >
              Clear
            </button>
          ) : null}
        </div>
        <div className="space-y-2 text-sm">
          {(['LOST', 'FOUND'] as const).map((t) => (
            <label key={t} className="flex items-center gap-2.5 text-[#1F2937] cursor-pointer">
              <input
                type="radio"
                name="item-type"
                checked={filters.type === t}
                onChange={() => onChange({ type: t })}
                className="h-4 w-4 accent-[#2563EB]"
              />
              <span>{t === 'LOST' ? 'Lost items' : 'Found items'}</span>
            </label>
          ))}
        </div>
      </section>

      {/* Custody Verification Filter */}
      <section className="border-t border-[#E5E7EB] pt-5">
        <label className="flex items-start gap-2.5 text-sm text-[#1F2937] cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(filters.inCustodyOnly)}
            onChange={(e) =>
              onChange({ inCustodyOnly: e.target.checked ? true : undefined })
            }
            className="mt-0.5 h-4 w-4 rounded accent-[#2563EB]"
          />
          <span>
            <span className="font-medium">In College Custody only</span>
            <span className="block text-xs text-[#6B7280]">
              Physically verified at office
            </span>
          </span>
        </label>
      </section>

      {/* Campus Location */}
      <section className="border-t border-[#E5E7EB] pt-5">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#1F2937]">Campus Location</h2>
          {filters.locationId ? (
            <button
              type="button"
              onClick={() => onChange({ locationId: undefined })}
              className="text-xs text-[#6B7280] hover:text-[#2563EB] cursor-pointer"
            >
              Clear
            </button>
          ) : null}
        </div>
        <div className="max-h-56 space-y-2 overflow-y-auto pr-1 text-sm">
          {locations.map((loc) => (
            <label key={loc.id} className="flex items-center gap-2.5 text-[#1F2937] cursor-pointer">
              <input
                type="checkbox"
                checked={filters.locationId === loc.id}
                onChange={(e) =>
                  onChange({ locationId: e.target.checked ? loc.id : undefined })
                }
                className="h-4 w-4 rounded accent-[#2563EB]"
              />
              <span className="truncate">{loc.name}</span>
            </label>
          ))}
        </div>
      </section>

      {/* Date Range */}
      <section className="border-t border-[#E5E7EB] pt-5">
        <h2 className="mb-2.5 text-sm font-semibold text-[#1F2937]">Date Range</h2>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            aria-label="From date"
            value={filters.dateFrom || ''}
            onChange={(e) => onChange({ dateFrom: e.target.value || undefined })}
            className="h-9 rounded-md border border-[#E5E7EB] px-2 text-xs text-[#1F2937]"
          />
          <input
            type="date"
            aria-label="To date"
            value={filters.dateTo || ''}
            onChange={(e) => onChange({ dateTo: e.target.value || undefined })}
            className="h-9 rounded-md border border-[#E5E7EB] px-2 text-xs text-[#1F2937]"
          />
        </div>
      </section>

      {/* Status */}
      <section className="border-t border-[#E5E7EB] pt-5">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#1F2937]">Status</h2>
          {filters.status ? (
            <button
              type="button"
              onClick={() => onChange({ status: undefined })}
              className="text-xs text-[#6B7280] hover:text-[#2563EB] cursor-pointer"
            >
              Clear
            </button>
          ) : null}
        </div>
        <div className="space-y-2 text-sm">
          {PUBLIC_FILTER_STATUSES.map((st) => (
            <label key={st} className="flex items-center gap-2.5 text-[#1F2937] cursor-pointer">
              <input
                type="checkbox"
                checked={filters.status === st}
                onChange={(e) =>
                  onChange({ status: e.target.checked ? st : undefined })
                }
                className="h-4 w-4 rounded accent-[#2563EB]"
              />
              <span>{itemStatusMeta[st].label}</span>
            </label>
          ))}
        </div>
      </section>

      <button
        type="button"
        onClick={onReset}
        className="w-full rounded-md border border-[#E5E7EB] bg-white py-2 text-xs font-medium text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#1F2937] cursor-pointer"
      >
        Reset all filters
      </button>
    </aside>
  );
}
