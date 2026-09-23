/**
 * Line icons, 1.6px stroke, 24px grid — matched to the weight used across the interface.
 * Every icon inherits currentColor so it works on white, ivory and the dark panels alike.
 */

const base = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

function Svg({ size = 18, children, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base} {...rest} aria-hidden="true">
      {children}
    </svg>
  );
}

export const Bell = (p) => (
  <Svg {...p}><path d="M18 8a6 6 0 1 0-12 0c0 7-2 8-2 8h16s-2-1-2-8" /><path d="M13.7 20a2 2 0 0 1-3.4 0" /></Svg>
);

export const Gear = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 14.6a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5v.2a2 2 0 0 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1h.2a2 2 0 0 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z" />
  </Svg>
);

export const User = (p) => (
  <Svg {...p}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></Svg>
);

export const ArrowOut = (p) => (
  <Svg {...p}><path d="M7 17 17 7" /><path d="M8 7h9v9" /></Svg>
);

export const Chevron = (p) => <Svg {...p}><path d="m6 9 6 6 6-6" /></Svg>;

export const Check = (p) => <Svg {...p} strokeWidth={2.4}><path d="m4 12 5.5 5.5L20 7" /></Svg>;

export const Search = (p) => (
  <Svg {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.2-3.2" /></Svg>
);

export const Pin = (p) => (
  <Svg {...p}><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0" /><circle cx="12" cy="10" r="3" /></Svg>
);

export const Crosshair = (p) => (
  <Svg {...p}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="2.5" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></Svg>
);

export const Sprout = (p) => (
  <Svg {...p}><path d="M12 21v-8" /><path d="M12 13c0-3.3-2.7-6-6-6 0 3.3 2.7 6 6 6" /><path d="M12 13c0-3.9 3.1-7 7-7 0 3.9-3.1 7-7 7" /></Svg>
);

export const Thermo = (p) => (
  <Svg {...p}><path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0" /></Svg>
);

export const Drop = (p) => (
  <Svg {...p}><path d="M12 3s6 6.4 6 10.2A6 6 0 0 1 6 13.2C6 9.4 12 3 12 3" /></Svg>
);

export const Rain = (p) => (
  <Svg {...p}><path d="M17.5 15a4.5 4.5 0 0 0-.9-8.9A6 6 0 0 0 5.2 8.4 4 4 0 0 0 6 16" /><path d="M9 19l-1 2M13 19l-1 2M17 19l-1 2" /></Svg>
);

export const Flask = (p) => (
  <Svg {...p}><path d="M10 3v6.5L4.7 18A2 2 0 0 0 6.4 21h11.2a2 2 0 0 0 1.7-3L14 9.5V3" /><path d="M9 3h6" /><path d="M7.5 15h9" /></Svg>
);

export const Chart = (p) => (
  <Svg {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Svg>
);

export const Clock = (p) => (
  <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Svg>
);

export const Wallet = (p) => (
  <Svg {...p}><path d="M3 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2" /><path d="M3 8v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3" /><path d="M21 11h-4a1.5 1.5 0 0 0 0 3h4" /></Svg>
);

export const Layers = (p) => (
  <Svg {...p}><path d="m12 3 9 5-9 5-9-5 9-5" /><path d="m3 14 9 5 9-5" /></Svg>
);

export const Warn = (p) => (
  <Svg {...p}><path d="M12 9v4.5" /><circle cx="12" cy="17" r=".6" fill="currentColor" stroke="none" /><path d="M10.3 3.9 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0" /></Svg>
);

export const Info = (p) => (
  <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><circle cx="12" cy="8" r=".6" fill="currentColor" stroke="none" /></Svg>
);

export const Sliders = (p) => (
  <Svg {...p}><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h10M18 18h2" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="16" cy="18" r="2" /></Svg>
);

export const Logout = (p) => (
  <Svg {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></Svg>
);

export const Clip = (p) => (
  <Svg {...p}><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4.5h6a1 1 0 0 0 0-2H9a1 1 0 0 0 0 2" /><path d="M9 11h6M9 15h4" /></Svg>
);
