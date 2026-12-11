import Link from 'next/link';

interface BrandMarkProps {
  eventName?: string;
  href?: string;
}

export function BrandMark({
  eventName = 'Meridian Summit 2026',
  href = '/',
}: BrandMarkProps) {
  return (
    <Link
      href={href}
      className="inline-flex min-w-0 max-w-full items-center gap-2.5 text-[var(--text-primary)] no-underline group"
    >
      <span
        aria-hidden="true"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--accent)] transition-colors duration-150 group-hover:border-[var(--accent)]"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect
            x="2"
            y="2"
            width="5"
            height="5"
            rx="1"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <rect
            x="9"
            y="2"
            width="5"
            height="5"
            rx="1"
            fill="currentColor"
          />
          <rect
            x="2"
            y="9"
            width="5"
            height="5"
            rx="1"
            fill="currentColor"
          />
          <path
            d="M9.5 11.5H13.5M11.5 9.5V13.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span className="truncate text-[15px] font-medium tracking-[-0.01em] leading-none sm:text-[16px]">
        {eventName}
      </span>
    </Link>
  );
}
