import { BrandLogo } from '@/components/common/BrandLogo';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh overflow-x-hidden bg-[#F8FAFC] lg:grid lg:grid-cols-2">
      {/* Left Brand Panel (Desktop) */}
      <div className="hidden lg:flex lg:flex-col lg:justify-between bg-[#001D35] p-12 text-white">
        <BrandLogo href="/" theme="dark" size="lg" />

        <div className="max-w-md space-y-6">
          <div className="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-[#14B88F]">
            Private Knowledge Intelligence
          </div>
          <h1 className="text-3xl font-bold leading-tight tracking-tight">
            Save once. Understand fast. Find by meaning anytime.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Archivora transforms LinkedIn posts, screenshots, and attached reports into structured
            knowledge organized across domains and topics.
          </p>
          <ul className="space-y-3 pt-2 text-sm text-slate-200">
            <li className="flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-[#00A67E]" aria-hidden="true" />
              Live processing visibility from extraction to semantic indexing
            </li>
            <li className="flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-[#00A67E]" aria-hidden="true" />
              Domain &amp; topic repository with manual classification control
            </li>
            <li className="flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-[#00A67E]" aria-hidden="true" />
              Hybrid keyword + semantic retrieval across your private library
            </li>
          </ul>
        </div>

        <p className="text-xs text-slate-400">
          Your saved knowledge remains private to your account.
        </p>
      </div>

      {/* Right Auth Form Container */}
      <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-8 sm:px-8 sm:py-10">
        <div className="mb-6 sm:mb-8 lg:hidden">
          <BrandLogo href="/" size="lg" />
        </div>
        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>
  );
}
