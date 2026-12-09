import Link from 'next/link';
import { BrandLogo } from '@/components/common/BrandLogo';
import { Button } from '@/components/ui/Button';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mb-6 flex justify-center">
          <BrandLogo href="/" size="md" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#00A67E]">404</p>
        <h1 className="mt-1 text-2xl font-bold text-[#001D35]">Page not found</h1>
        <p className="mt-2 text-sm text-slate-600">
          The page or knowledge item you requested could not be found.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Link href="/dashboard">
            <Button variant="primary">Go to Dashboard</Button>
          </Link>
          <Link href="/repository">
            <Button variant="outline">Browse Repository</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
