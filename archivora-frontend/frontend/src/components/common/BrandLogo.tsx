import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils/cn';

interface BrandLogoProps {
  href?: string;
  compact?: boolean;
  theme?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: 30,
  md: 36,
  lg: 44,
};

export function BrandLogo({
  href = '/dashboard',
  compact = false,
  theme = 'light',
  size = 'md',
  className,
}: BrandLogoProps) {
  const px = SIZE_MAP[size];

  const content = (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-xl overflow-hidden',
          theme === 'dark' ? 'ring-1 ring-white/20 shadow-sm' : 'ring-1 ring-slate-200/80 shadow-2xs',
        )}
      >
        <Image
          src="/images/archivora-logo.png"
          alt="Archivora logo"
          width={px}
          height={px}
          priority
          className="object-contain"
        />
      </span>
      {!compact && (
        <span className="flex flex-col leading-tight">
          <span
            className={cn(
              'text-base font-bold tracking-tight',
              theme === 'dark' ? 'text-white' : 'text-[#001D35]',
            )}
          >
            Archivora
          </span>
          <span
            className={cn(
              'text-[11px] font-medium',
              theme === 'dark' ? 'text-slate-300' : 'text-slate-500',
            )}
          >
            Knowledge Library
          </span>
        </span>
      )}
    </span>
  );

  if (!href) return content;
  return (
    <Link href={href} className="inline-flex items-center focus-visible:rounded-xl">
      {content}
    </Link>
  );
}
