import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  variant?: 'icon-text' | 'full';
  to?: string;
}

const sizeMap = {
  sm: 'h-7 w-7',
  md: 'h-9 w-9',
  lg: 'h-11 w-11',
};

export function Logo({
  className,
  size = 'md',
  showText = true,
  variant = 'icon-text',
  to = '/',
}: LogoProps) {
  const inner =
    variant === 'full' ? (
      <span
        className={cn(
          'inline-flex items-center overflow-hidden rounded-xl bg-white px-3 py-1.5 shadow-[0_0_24px_-6px_rgba(124,58,237,0.55)] ring-1 ring-[#A855F7]/30 transition-transform duration-200 hover:scale-[1.02]',
          className,
        )}
      >
        <img
          src="/logo.png"
          alt="SnapCut AI"
          className="h-10 w-auto object-contain"
        />
      </span>
    ) : (
      <span className={cn('inline-flex items-center gap-2.5 group', className)}>
        <span
          className={cn(
            'relative overflow-hidden rounded-[10px] bg-white p-0.5 ring-1 ring-[#A855F7]/45 shadow-[0_0_20px_-4px_rgba(124,58,237,0.6)] transition-transform duration-200 group-hover:scale-105',
            sizeMap[size],
          )}
        >
          <img
            src="/logo-icon.png"
            alt="SnapCut AI logo"
            className="h-full w-full rounded-[8px] object-contain"
            onError={(e) => {
              const target = e.currentTarget;
              if (!target.src.endsWith('/logo.png')) {
                target.src = '/logo.png';
              }
            }}
          />
        </span>
        {showText && (
          <span className="font-display font-extrabold italic tracking-tight text-foreground text-lg leading-none">
            SnapCut{' '}
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-[#7C3AED] via-[#A855F7] to-[#C084FC]">
              AI
            </span>
          </span>
        )}
      </span>
    );

  if (!to) return inner;
  return (
    <Link
      to={to}
      className="inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] rounded-lg"
    >
      {inner}
    </Link>
  );
}
