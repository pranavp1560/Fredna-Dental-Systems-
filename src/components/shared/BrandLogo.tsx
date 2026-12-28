import { cn } from '@/lib/utils'
import { FDS_LOGO_PATH } from '@/lib/brand-assets'

interface BrandLogoProps {
  /** Preset height sizing that always preserves the official logo aspect ratio */
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'hero'
  className?: string
  alt?: string
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'h-7 w-auto',
  sm: 'h-9 w-auto',
  md: 'h-11 w-auto',
  lg: 'h-14 w-auto',
  xl: 'h-20 w-auto',
  hero: 'h-24 w-auto sm:h-28',
}

/**
 * Renders the official FDS — Fredna Dental Systems logo asset without modifying
 * its typography, proportions, colours, green curved underline, or ® symbol.
 */
export function BrandLogo({
  size = 'md',
  className,
  alt = 'FDS — Fredna Dental Systems',
}: BrandLogoProps) {
  return (
    <img
      src={FDS_LOGO_PATH}
      alt={alt}
      draggable={false}
      className={cn('block shrink-0 select-none object-contain', SIZE_CLASSES[size], className)}
    />
  )
}
