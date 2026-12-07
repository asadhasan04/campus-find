import Link from 'next/link';
import { Button } from '@/components/ui/Button';

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-white px-4 text-center">
      <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
        404 — Page Not Found
      </p>
      <h1 className="mt-2 text-2xl font-semibold text-[#1F2937]">
        This campus page could not be found
      </h1>
      <p className="mt-2 max-w-md text-sm text-[#6B7280]">
        The link may have expired or the item report may have been archived.
      </p>
      <div className="mt-6">
        <Link href="/">
          <Button variant="primary">Back to Catalogue</Button>
        </Link>
      </div>
    </main>
  );
}
