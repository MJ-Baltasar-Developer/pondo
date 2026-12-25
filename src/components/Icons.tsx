import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 18, children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const IconHome = (p: IconProps) => (
  <Svg {...p}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" /></Svg>
);
export const IconCalendar = (p: IconProps) => (
  <Svg {...p}><rect x="3" y="4" width="18" height="18" rx="3" /><path d="M16 2v4M8 2v4M3 10h18" /></Svg>
);
export const IconCharts = (p: IconProps) => (
  <Svg {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Svg>
);
export const IconBuckets = (p: IconProps) => (
  <Svg {...p}><path d="M12 2 2 7l10 5 10-5-10-5Z" /><path d="m2 12 10 5 10-5" /><path d="m2 17 10 5 10-5" /></Svg>
);
export const IconHistory = (p: IconProps) => (
  <Svg {...p}><path d="M4 3h16v18l-3-2-3 2-2-2-2 2-3-2-3 2V3Z" /><path d="M8 8h8M8 12h6" /></Svg>
);
export const IconSparkles = (p: IconProps) => (
  <Svg {...p}><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="M19 16v3M17.5 17.5h3" /></Svg>
);
export const IconSun = (p: IconProps) => (
  <Svg {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" /></Svg>
);
export const IconMoon = (p: IconProps) => (
  <Svg {...p}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></Svg>
);
export const IconPhone = (p: IconProps) => (
  <Svg {...p}><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M11 18h2" /></Svg>
);
export const IconMonitor = (p: IconProps) => (
  <Svg {...p}><rect x="2" y="3" width="20" height="14" rx="2.5" /><path d="M8 21h8M12 17v4" /></Svg>
);
export const IconPlus = (p: IconProps) => (
  <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>
);
export const IconDownload = (p: IconProps) => (
  <Svg {...p}><path d="M12 3v12m0 0-4-4m4 4 4-4M4 19h16" /></Svg>
);
export const IconUpload = (p: IconProps) => (
  <Svg {...p}><path d="M12 15V3m0 0-4 4m4-4 4 4M4 19h16" /></Svg>
);
export const IconClock = (p: IconProps) => (
  <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Svg>
);
export const IconCheck = (p: IconProps) => (
  <Svg {...p}><path d="m5 12 5 5L20 7" /></Svg>
);
export const IconTrash = (p: IconProps) => (
  <Svg {...p}><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" /></Svg>
);
export const IconEdit = (p: IconProps) => (
  <Svg {...p}><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z" /></Svg>
);
export const IconArrowRight = (p: IconProps) => (
  <Svg {...p}><path d="M5 12h14m0 0-5-5m5 5-5 5" /></Svg>
);
export const IconLeft = (p: IconProps) => (
  <Svg {...p}><path d="m15 5-7 7 7 7" /></Svg>
);
export const IconRight = (p: IconProps) => (
  <Svg {...p}><path d="m9 5 7 7-7 7" /></Svg>
);
export const IconMove = (p: IconProps) => (
  <Svg {...p}><path d="M4 8h15l-4-4M20 16H5l4 4" /></Svg>
);
export const IconCash = (p: IconProps) => (
  <Svg {...p}><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="3" /></Svg>
);
export const IconWallet = (p: IconProps) => (
  <Svg {...p}><rect x="2" y="5" width="20" height="14" rx="3" /><path d="M16 12h4" /><circle cx="16" cy="12" r="1" fill="currentColor" /></Svg>
);
export const IconSearch = (p: IconProps) => (
  <Svg {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Svg>
);
export const IconSliders = (p: IconProps) => (
  <Svg {...p}><path d="M4 7h16M4 17h16" /><circle cx="9" cy="7" r="2.2" fill="var(--surface)" /><circle cx="15" cy="17" r="2.2" fill="var(--surface)" /></Svg>
);
export const IconMessage = (p: IconProps) => (
  <Svg {...p}><path d="M21 12a8 8 0 0 1-8 8H5l-2 2V12a8 8 0 1 1 18 0Z" /></Svg>
);

// Category-specific simple icons
export const IconFood = (p: IconProps) => (
  <Svg {...p}><path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M15 3v18M15 3c3 0 5 2.5 5 6s-2 5-5 5" /></Svg>
);
export const IconBills = (p: IconProps) => (
  <Svg {...p}><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" /></Svg>
);
export const IconTransport = (p: IconProps) => (
  <Svg {...p}><rect x="4" y="4" width="16" height="13" rx="3" /><path d="M4 11h16M7 20l1-3M17 20l-1-3" /><circle cx="8" cy="14.5" r="1" fill="currentColor" /><circle cx="16" cy="14.5" r="1" fill="currentColor" /></Svg>
);
export const IconShield = (p: IconProps) => (
  <Svg {...p}><path d="M12 3 4 6v6c0 5 3.4 8.2 8 9 4.6-.8 8-4 8-9V6l-8-3Z" /></Svg>
);
export const IconBook = (p: IconProps) => (
  <Svg {...p}><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z" /><path d="M4 19a2 2 0 0 1 2-2h13" /></Svg>
);
export const IconGift = (p: IconProps) => (
  <Svg {...p}><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /><path d="M12 8H8.5a2.5 2.5 0 1 1 0-5C11 3 12 8 12 8ZM12 8h3.5a2.5 2.5 0 1 0 0-5C13 3 12 8 12 8Z" /></Svg>
);

export function EnvelopeIcon({ id, size = 18 }: { id: string; size?: number }) {
  switch (id) {
    case 'food': return <IconFood size={size} />;
    case 'bills': return <IconBills size={size} />;
    case 'transport': return <IconTransport size={size} />;
    case 'savings': return <IconShield size={size} />;
    case 'learning': return <IconBook size={size} />;
    case 'wants': return <IconGift size={size} />;
    case 'income': return <IconWallet size={size} />;
    default: return <IconBuckets size={size} />;
  }
}
