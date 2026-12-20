import {useState} from 'react';

interface BrandCrestProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandCrestProps['size']>, string> = {
  sm: 'w-10 h-10',
  md: 'w-16 h-16',
  lg: 'w-28 h-28',
  xl: 'w-44 h-44 sm:w-52 sm:h-52',
};

const LOGO_SRC = '/src/assets/images/mundo_magico_logo_1797736425248.jpg';

/**
 * Renders the company heraldic crest blended cleanly onto dark midnight surfaces,
 * with a crisp inline SVG emblem fallback to guarantee zero broken images.
 */
export function BrandCrest({
  size = 'lg',
  className = '',
  alt = 'Logotipo da Alvorada Studios — Mundo Mágico',
}: BrandCrestProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div
      className={`relative shrink-0 select-none ${SIZE_CLASSES[size]} ${className}`}
      aria-label={alt}
    >
      {!imageFailed ? (
        <img
          src={LOGO_SRC}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
          className="w-full h-full object-contain mix-blend-lighten crest-blend-mask"
        />
      ) : (
        <svg
          viewBox="0 0 120 120"
          className="w-full h-full text-[#D4A853]"
          fill="none"
          role="img"
          aria-label={alt}
        >
          <path
            d="M60 12 L66 36 L90 42 L66 48 L60 72 L54 48 L30 42 L54 36 Z"
            stroke="currentColor"
            strokeWidth="2.5"
            fill="currentColor"
            fillOpacity="0.16"
          />
          <path
            d="M36 52 A28 28 0 0 0 84 52 A23 23 0 0 1 36 52 Z"
            fill="currentColor"
          />
          <path
            d="M22 72 L60 88 L98 72 L98 96 L60 108 L22 96 Z"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M60 88 L60 108" stroke="currentColor" strokeWidth="2.5" />
        </svg>
      )}
    </div>
  );
}
