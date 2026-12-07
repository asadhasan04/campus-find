'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell,
  ClipboardList,
  Compass,
  LayoutGrid,
  LogOut,
  PlusCircle,
  Search,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { CategoryDTO } from '@campus-find/types';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';

export interface NavbarProps {
  categories?: CategoryDTO[];
  activeCategoryId?: string;
  onSelectCategory?: (categoryId: string | undefined) => void;
  searchQuery?: string;
  onSearchSubmit?: (query: string) => void;
}

export function Navbar({
  categories = [],
  activeCategoryId,
  onSelectCategory,
  searchQuery = '',
  onSearchSubmit,
}: NavbarProps) {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [term, setTerm] = useState(searchQuery);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (onSearchSubmit) {
      onSearchSubmit(term.trim());
    } else {
      router.push(term.trim() ? `/?q=${encodeURIComponent(term.trim())}` : '/');
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E7EB] bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
        {/* Brand */}
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#2563EB] text-white">
            <Compass className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <span className="block text-base font-bold tracking-tight text-[#1F2937]">
              CAMPUS FIND
            </span>
            <span className="hidden text-[10px] font-medium text-[#6B7280] sm:block">
              College Lost &amp; Found
            </span>
          </div>
        </Link>

        {/* Catalogue Pill (KazanExpress-inspired structural anchor) */}
        <Link
          href="/"
          className="hidden h-10 shrink-0 items-center gap-2 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 text-sm font-medium text-[#2563EB] hover:bg-[#DBEAFE] md:inline-flex"
        >
          <LayoutGrid className="h-4 w-4" />
          Catalogue
        </Link>

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="flex flex-1 items-center">
          <div className="flex h-10 w-full items-center overflow-hidden rounded-md border border-[#E5E7EB] bg-white focus-within:border-[#2563EB]">
            <input
              type="search"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Search lost or found items, brands, locations..."
              aria-label="Search lost or found items"
              className="h-full flex-1 bg-transparent px-3.5 text-sm text-[#1F2937] placeholder:text-[#9CA3AF] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Search"
              className="flex h-full w-11 items-center justify-center border-l border-[#E5E7EB] bg-[#F3F4F6] text-[#1F2937] hover:bg-[#E5E7EB] cursor-pointer"
            >
              <Search className="h-4 w-4" />
            </button>
          </div>
        </form>

        {/* Right Actions */}
        <nav aria-label="User actions" className="flex shrink-0 items-center gap-2">
          {user ? (
            <>
              <Link href="/report/lost" className="hidden lg:block">
                <Button variant="outline" size="sm">
                  <PlusCircle className="h-3.5 w-3.5 text-[#DC2626]" />
                  Report Lost
                </Button>
              </Link>
              <Link href="/report/found" className="hidden lg:block">
                <Button variant="primary" size="sm">
                  <PlusCircle className="h-3.5 w-3.5" />
                  Report Found
                </Button>
              </Link>
              <Link
                href="/dashboard"
                aria-label="Dashboard and My Reports"
                title="Dashboard"
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#E5E7EB] px-3 text-sm font-medium text-[#1F2937] hover:bg-[#F3F4F6]"
              >
                <ClipboardList className="h-4 w-4 text-[#6B7280]" />
                <span className="hidden sm:inline">Dashboard</span>
              </Link>
              <Link
                href="/claims"
                aria-label="My Claims"
                title="My Claims"
                className="hidden h-10 items-center rounded-md border border-[#E5E7EB] px-3 text-sm font-medium text-[#1F2937] hover:bg-[#F3F4F6] xl:inline-flex"
              >
                Claims
              </Link>
              {(user.role === 'STAFF' || user.role === 'SUPER_ADMIN') && (
                <Link
                  href="/staff/custody"
                  aria-label="Office Custody Desk"
                  title="Office Custody Desk"
                  className="hidden h-10 items-center rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3 text-sm font-medium text-[#2563EB] hover:bg-[#DBEAFE] xl:inline-flex"
                >
                  Custody Desk
                </Link>
              )}
              <Link
                href="/notifications"
                aria-label="Notifications"
                title="Notifications"
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#E5E7EB] text-[#1F2937] hover:bg-[#F3F4F6]"
              >
                <Bell className="h-4 w-4" />
              </Link>
              {(user.role === 'SUPER_ADMIN' ||
                user.role === 'MODERATOR' ||
                user.role === 'STAFF') && (
                <Link
                  href="/admin"
                  aria-label="Staff and Admin Portal"
                  title="Admin & Custody Portal"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#BFDBFE] bg-[#EFF6FF] text-[#2563EB] hover:bg-[#DBEAFE]"
                >
                  <ShieldCheck className="h-4 w-4" />
                </Link>
              )}
              <Link
                href="/profile"
                aria-label="Profile"
                title={user.fullName}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#E5E7EB] text-[#1F2937] hover:bg-[#F3F4F6]"
              >
                <User className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Log out"
                title="Log out"
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#E5E7EB] text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#DC2626] cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="outline" size="md">
                  Log in
                </Button>
              </Link>
              <Link href="/register" className="hidden sm:block">
                <Button variant="primary" size="md">
                  Register
                </Button>
              </Link>
            </>
          )}
        </nav>
      </div>

      {/* Secondary Horizontal Category Quick-Strip */}
      {categories.length > 0 ? (
        <div className="border-t border-[#E5E7EB] bg-white">
          <div className="mx-auto flex max-w-7xl items-center gap-6 overflow-x-auto px-4 py-2.5 text-sm sm:px-6">
            <button
              type="button"
              onClick={() => onSelectCategory?.(undefined)}
              className={`shrink-0 cursor-pointer whitespace-nowrap transition-colors ${
                !activeCategoryId
                  ? 'font-semibold text-[#2563EB]'
                  : 'text-[#6B7280] hover:text-[#1F2937]'
              }`}
            >
              All items
            </button>
            {categories.slice(0, 9).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory?.(cat.id)}
                className={`shrink-0 cursor-pointer whitespace-nowrap transition-colors ${
                  activeCategoryId === cat.id
                    ? 'font-semibold text-[#2563EB]'
                    : 'text-[#6B7280] hover:text-[#1F2937]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </header>
  );
}
