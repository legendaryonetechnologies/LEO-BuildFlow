import { useState } from 'react';
import { HardHat } from 'lucide-react';
import { LOGO_URL } from '@/lib/exports';
import { cn } from '@/lib/utils';

interface BrandLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  subtitle?: string;
  inverted?: boolean;
}

export function BrandLogo({
  className,
  size = 'md',
  showText = true,
  subtitle = 'Industrial Construction OS',
  inverted = false,
}: BrandLogoProps) {
  const [imgError, setImgError] = useState(false);
  const dim = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-10 w-10' : 'h-8 w-8';

  return (
    <div className={cn('flex items-center gap-2.5 min-w-0', className)}>
      <div
        className={cn(
          'shrink-0 rounded-lg overflow-hidden flex items-center justify-center border',
          inverted
            ? 'bg-white border-white/20 p-0.5'
            : 'bg-navy-900 border-navy-700/30 p-0.5 dark:bg-white dark:border-white/20',
          dim,
        )}
      >
        {!imgError ? (
          <img
            src={LOGO_URL}
            alt="Legendary One"
            className="h-full w-full object-contain"
            onError={() => setImgError(true)}
          />
        ) : (
          <HardHat className="h-4 w-4 text-amber-500" />
        )}
      </div>
      {showText && (
        <div className="min-w-0 leading-tight">
          <div
            className={cn(
              'font-bold tracking-tight truncate',
              size === 'lg' ? 'text-lg' : 'text-[15px]',
              inverted ? 'text-white' : 'text-navy-900 dark:text-white',
            )}
          >
            LEO <span className="text-amber-500">BuildFlow</span>
          </div>
          {subtitle && (
            <div
              className={cn(
                'text-[10.5px] font-medium truncate',
                inverted ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400',
              )}
            >
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
