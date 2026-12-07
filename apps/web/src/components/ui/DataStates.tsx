import React from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox } from 'lucide-react';
import { Button } from './Button';

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-[#E5E7EB] bg-white px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#F3F4F6] text-[#6B7280]">
        <Inbox className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-[#1F2937]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[#6B7280]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-6 py-8 text-center"
    >
      <AlertTriangle className="mb-2 h-5 w-5 text-[#DC2626]" />
      <p className="text-sm font-medium text-[#1F2937]">{message}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse rounded-lg border border-[#E5E7EB] bg-white p-3"
        >
          <div className="aspect-[4/3] w-full rounded-md bg-[#F3F4F6]" />
          <div className="mt-3 h-3 w-20 rounded bg-[#F3F4F6]" />
          <div className="mt-2 h-4 w-3/4 rounded bg-[#F3F4F6]" />
          <div className="mt-3 h-5 w-24 rounded bg-[#F3F4F6]" />
        </div>
      ))}
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalPages <= 1) return null;

  return (
    <nav aria-label="Pagination" className="mt-6 flex items-center justify-between border-t border-[#E5E7EB] pt-4">
      <span className="text-xs text-[#6B7280]">
        Page {page} of {totalPages}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </nav>
  );
}

export function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
      <p className="text-xs font-medium text-[#6B7280]">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-[#1F2937]">{value}</p>
      {hint ? <p className="mt-1 text-xs text-[#6B7280]">{hint}</p> : null}
    </div>
  );
}

export function DataTable({
  headers,
  rows,
}: {
  headers: string[];
  rows: React.ReactNode[][];
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-white">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="border-b border-[#E5E7EB] bg-[#F3F4F6] text-xs font-semibold text-[#6B7280]">
          <tr>
            {headers.map((h) => (
              <th key={h} className="px-4 py-3">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E5E7EB]">
          {rows.map((cells, rIdx) => (
            <tr key={rIdx} className="hover:bg-[#F9FAFB]">
              {cells.map((cell, cIdx) => (
                <td key={cIdx} className="px-4 py-3 text-[#1F2937]">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
