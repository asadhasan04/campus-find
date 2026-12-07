'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  LayoutGrid,
  List,
  PlusCircle,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { CategoryDTO, LocationDTO, PublicItemDTO } from '@campus-find/types';
import { DEFAULT_CATEGORIES, DEFAULT_LOCATIONS } from '@campus-find/shared';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import {
  SidebarFilter,
  type CatalogueFilters,
} from '@/components/layout/SidebarFilter';
import { Button } from '@/components/ui/Button';
import {
  CardGridSkeleton,
  EmptyState,
  ErrorState,
  Pagination,
} from '@/components/ui/DataStates';
import { ItemCard } from '@/components/ui/ItemCard';
import { API_URL } from '@/lib/api';

const INITIAL_FILTERS: CatalogueFilters = {
  sort: 'newest',
};

export default function CataloguePage() {
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [locations, setLocations] = useState<LocationDTO[]>([]);
  const [items, setItems] = useState<PublicItemDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<CatalogueFilters>(INITIAL_FILTERS);

  useEffect(() => {
    async function loadTaxonomy() {
      try {
        const [catRes, locRes] = await Promise.all([
          fetch(`${API_URL}/taxonomy/categories`),
          fetch(`${API_URL}/taxonomy/locations`),
        ]);
        if (catRes.ok && locRes.ok) {
          const catJson = (await catRes.json()) as { data: CategoryDTO[] };
          const locJson = (await locRes.json()) as { data: LocationDTO[] };
          setCategories(catJson.data);
          setLocations(locJson.data);
          return;
        }
      } catch {
        // Fallback to standard campus taxonomy structure when backend/DB is not yet running
      }
      setCategories(
        DEFAULT_CATEGORIES.map((c, idx) => ({
          id: `default-cat-${idx}`,
          name: c.name,
          slug: c.slug,
          description: null,
          isHighValue: c.isHighValue,
        }))
      );
      setLocations(
        DEFAULT_LOCATIONS.map((l, idx) => ({
          id: `default-loc-${idx}`,
          name: l.name,
          slug: l.slug,
          building: l.building,
          zone: l.zone,
        }))
      );
    }
    void loadTaxonomy();
  }, []);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (filters.q) params.set('q', filters.q);
      if (filters.type) params.set('type', filters.type);
      if (filters.categoryId && !filters.categoryId.startsWith('default-')) {
        params.set('categoryId', filters.categoryId);
      }
      if (filters.locationId && !filters.locationId.startsWith('default-')) {
        params.set('locationId', filters.locationId);
      }
      if (filters.status) params.set('status', filters.status);
      if (filters.inCustodyOnly) params.set('inCustodyOnly', 'true');
      if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
      if (filters.dateTo) params.set('dateTo', filters.dateTo);
      params.set('sort', filters.sort);
      params.set('page', String(page));
      params.set('limit', '18');

      const res = await fetch(`${API_URL}/items?${params.toString()}`, {
        credentials: 'include',
      });

      if (res.status === 404) {
        // Items route will be activated in Phase 2
        setItems([]);
        setTotal(0);
        setTotalPages(1);
        return;
      }

      if (!res.ok) {
        throw new Error('Unable to load campus items right now.');
      }

      const json = (await res.json()) as {
        data: PublicItemDTO[];
        meta?: { total: number; totalPages: number };
      };
      setItems(json.data ?? []);
      setTotal(json.meta?.total ?? json.data?.length ?? 0);
      setTotalPages(json.meta?.totalPages ?? 1);
    } catch {
      setError(
        'Cannot reach the CAMPUS FIND API server. Start the backend API to browse live reports.'
      );
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const updateFilters = useCallback((patch: Partial<CatalogueFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(INITIAL_FILTERS);
    setPage(1);
  }, []);

  const activeCategoryName = useMemo(
    () => categories.find((c) => c.id === filters.categoryId)?.name,
    [categories, filters.categoryId]
  );

  const activeLocationName = useMemo(
    () => locations.find((l) => l.id === filters.locationId)?.name,
    [locations, filters.locationId]
  );

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; clear: () => void }> = [];
    if (filters.q) {
      chips.push({
        key: 'q',
        label: `Search: "${filters.q}"`,
        clear: () => updateFilters({ q: undefined }),
      });
    }
    if (filters.type) {
      chips.push({
        key: 'type',
        label: filters.type === 'LOST' ? 'Lost items' : 'Found items',
        clear: () => updateFilters({ type: undefined }),
      });
    }
    if (activeCategoryName) {
      chips.push({
        key: 'cat',
        label: activeCategoryName,
        clear: () => updateFilters({ categoryId: undefined }),
      });
    }
    if (activeLocationName) {
      chips.push({
        key: 'loc',
        label: activeLocationName,
        clear: () => updateFilters({ locationId: undefined }),
      });
    }
    if (filters.inCustodyOnly) {
      chips.push({
        key: 'custody',
        label: 'In College Custody',
        clear: () => updateFilters({ inCustodyOnly: undefined }),
      });
    }
    if (filters.status) {
      chips.push({
        key: 'status',
        label: filters.status.replace(/_/g, ' '),
        clear: () => updateFilters({ status: undefined }),
      });
    }
    return chips;
  }, [filters, activeCategoryName, activeLocationName, updateFilters]);

  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar
        categories={categories}
        activeCategoryId={filters.categoryId}
        onSelectCategory={(categoryId) => updateFilters({ categoryId })}
        searchQuery={filters.q || ''}
        onSearchSubmit={(q) => updateFilters({ q: q || undefined })}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Top Result Summary & Quick Report Bar */}
        <div className="mb-6 flex flex-col gap-3 border-b border-[#E5E7EB] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-base font-semibold text-[#1F2937]">
              Found {total} {total === 1 ? 'item' : 'items'}
              {activeCategoryName ? ` in ${activeCategoryName}` : ' across campus'}
            </h1>
            {filters.categoryId ? (
              <button
                type="button"
                onClick={() => updateFilters({ categoryId: undefined })}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 py-1 text-xs font-medium text-[#1F2937] hover:bg-[#F3F4F6] cursor-pointer"
              >
                <Search className="h-3.5 w-3.5 text-[#6B7280]" />
                Search across all categories
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <Link href="/report/lost">
              <Button variant="outline" size="sm">
                <PlusCircle className="h-3.5 w-3.5 text-[#DC2626]" />
                Report Lost
              </Button>
            </Link>
            <Link href="/report/found">
              <Button variant="primary" size="sm">
                <PlusCircle className="h-3.5 w-3.5" />
                Report Found
              </Button>
            </Link>
          </div>
        </div>

        {/* Two-Column KazanExpress-Inspired Catalogue Layout */}
        <div className="flex flex-col gap-8 lg:flex-row">
          {/* Desktop Sidebar */}
          <div className="hidden lg:block">
            <SidebarFilter
              categories={categories}
              locations={locations}
              filters={filters}
              onChange={updateFilters}
              onReset={resetFilters}
            />
          </div>

          {/* Mobile Filter Trigger */}
          <div className="flex items-center justify-between lg:hidden">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setMobileFiltersOpen((v) => !v)}
            >
              <SlidersHorizontal className="h-4 w-4" />
              {mobileFiltersOpen ? 'Hide filters' : 'Filters'}
            </Button>
          </div>

          {mobileFiltersOpen ? (
            <div className="rounded-lg border border-[#E5E7EB] bg-white p-4 lg:hidden">
              <SidebarFilter
                categories={categories}
                locations={locations}
                filters={filters}
                onChange={updateFilters}
                onReset={resetFilters}
              />
            </div>
          ) : null}

          {/* Main Catalogue Area */}
          <section aria-label="Item catalogue" className="min-w-0 flex-1">
            {/* Active Filters + Sort / View Controls */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {activeChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.clear}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#F3F4F6] px-2.5 py-1 text-xs font-medium text-[#1F2937] hover:bg-[#E5E7EB] cursor-pointer"
                  >
                    {chip.label}
                    <X className="h-3.5 w-3.5 text-[#6B7280]" />
                  </button>
                ))}
                {activeChips.length > 0 ? (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#6B7280] hover:text-[#1F2937] cursor-pointer"
                  >
                    Clear filters
                  </button>
                ) : null}
              </div>

              <div className="ml-auto flex items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-[#6B7280]">
                  <span>Sort:</span>
                  <select
                    value={filters.sort}
                    onChange={(e) =>
                      updateFilters({ sort: e.target.value as 'newest' | 'relevance' })
                    }
                    className="h-8 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#1F2937]"
                  >
                    <option value="newest">Newest first</option>
                    <option value="relevance">Relevance</option>
                  </select>
                </label>

                <div className="hidden items-center gap-1 sm:flex">
                  <span className="mr-1 text-xs text-[#6B7280]">Type:</span>
                  <button
                    type="button"
                    aria-label="Grid view"
                    onClick={() => setViewMode('grid')}
                    className={`rounded-md border p-1.5 cursor-pointer ${
                      viewMode === 'grid'
                        ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#2563EB]'
                        : 'border-[#E5E7EB] bg-white text-[#6B7280]'
                    }`}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="List view"
                    onClick={() => setViewMode('list')}
                    className={`rounded-md border p-1.5 cursor-pointer ${
                      viewMode === 'list'
                        ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#2563EB]'
                        : 'border-[#E5E7EB] bg-white text-[#6B7280]'
                    }`}
                  >
                    <List className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {loading ? (
              <CardGridSkeleton count={6} />
            ) : error ? (
              <ErrorState message={error} onRetry={() => void loadItems()} />
            ) : items.length === 0 ? (
              <EmptyState
                title="No matching items found"
                description="No lost or found reports match the selected filters yet. Report an item or adjust your filters."
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button variant="outline" size="sm" onClick={resetFilters}>
                      Clear filters
                    </Button>
                    <Link href="/register">
                      <Button variant="primary" size="sm">
                        Create college account
                      </Button>
                    </Link>
                  </div>
                }
              />
            ) : (
              <>
                <div
                  className={
                    viewMode === 'grid'
                      ? 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'
                      : 'grid grid-cols-1 gap-3'
                  }
                >
                  {items.map((item) => (
                    <ItemCard key={item.id} item={item} />
                  ))}
                </div>
                <Pagination
                  page={page}
                  totalPages={totalPages}
                  onPageChange={setPage}
                />
              </>
            )}
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
