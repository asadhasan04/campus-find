import Link from 'next/link';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-[#E5E7EB] bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-xs text-[#6B7280] sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <p className="font-semibold text-[#1F2937]">CAMPUS FIND</p>
          <p className="mt-0.5">
            One Campus. One Platform. Every Lost Item Has a Chance to Be Found.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <Link href="/claims" className="hover:text-[#1F2937]">
            My Claims
          </Link>
          <Link href="/misconduct" className="hover:text-[#1F2937]">
            Report Misconduct
          </Link>
          <Link href="/login" className="hover:text-[#1F2937]">
            Sign in
          </Link>
          <Link href="/register" className="hover:text-[#1F2937]">
            College Registration
          </Link>
          <span>No-Forced-Reward Policy Enforced</span>
        </div>
      </div>
    </footer>
  );
}
