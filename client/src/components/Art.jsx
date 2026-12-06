/**
 * Hand-built SVG artwork — no stock photos, so nothing to license and nothing to load.
 */

export function Logo({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="15" fill="#f4cf3e" />
      <path d="M2 19c5-3 9-3.5 14-3.5S25 16 30 19v1a14 14 0 0 1-28 0z" fill="#4f6527" />
      <path d="M2.6 22.5c5-2 9-2.4 13.4-2.4s8.4.4 13.4 2.4A14 14 0 0 1 16 30 14 14 0 0 1 2.6 22.5z" fill="#6b4a26" />
      <path d="M16 16V8.5" stroke="#2b3a16" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M16 11c-2.6 0-4.4-1.6-4.6-4 2.6 0 4.4 1.6 4.6 4zM16 10c2.4 0 4-1.5 4.2-3.8-2.4 0-4 1.5-4.2 3.8z" fill="#2b3a16" />
    </svg>
  );
}

/** Rolling-field backdrop with grain texture and survey hairlines. */
export function Hills({ className = '' }) {
  return (
    <svg className={`hills ${className}`} viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="hz" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a3814" />
          <stop offset="1" stopColor="#3d521c" />
        </linearGradient>
        <linearGradient id="h1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5f7a2a" />
          <stop offset="1" stopColor="#34461a" />
        </linearGradient>
        <linearGradient id="h2" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7a9634" />
          <stop offset=".6" stopColor="#4b6322" />
          <stop offset="1" stopColor="#2f4016" />
        </linearGradient>
        <linearGradient id="h3" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3b501b" />
          <stop offset=".5" stopColor="#56702a" />
          <stop offset="1" stopColor="#33461a" />
        </linearGradient>
        <filter id="grain">
          <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch" />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .22 0" />
        </filter>
      </defs>
      <rect width="1440" height="900" fill="url(#hz)" />
      <path d="M0 260C240 170 520 150 780 230s480 60 660-40V900H0z" fill="url(#h1)" opacity=".85" />
      <path d="M0 470c300-120 620-150 900-70s400 40 540-30V900H0z" fill="url(#h2)" />
      <path d="M0 690c260-90 560-60 820 10s440 40 620-40V900H0z" fill="url(#h3)" />
      <path d="M-40 560C300 520 520 640 760 760" stroke="#9bb54d" strokeOpacity=".18" strokeWidth="2" fill="none" />
      <path d="M380 0 1120 900M1440 120 900 900" stroke="#e8f0c8" strokeOpacity=".14" strokeWidth="1" />
      <rect width="1440" height="900" filter="url(#grain)" />
    </svg>
  );
}

/** Ear of maize in its husk. Drawn upright, rotated by the caller. */
export function MaizeCob({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 300 520" aria-hidden="true">
      <defs>
        <radialGradient id="kern" cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#ffe9a0" />
          <stop offset=".45" stopColor="#f7bd3a" />
          <stop offset="1" stopColor="#d98a14" />
        </radialGradient>
        <pattern id="kernels" width="20" height="17" patternUnits="userSpaceOnUse">
          <rect x="1" y="1" width="18" height="15" rx="7" fill="url(#kern)" />
        </pattern>
        <pattern id="kernels2" x="10" y="8" width="20" height="17" patternUnits="userSpaceOnUse">
          <rect x="1" y="1" width="18" height="15" rx="7" fill="url(#kern)" />
        </pattern>
        <linearGradient id="cobShade" x1="0" x2="1">
          <stop offset="0" stopColor="#6b3500" stopOpacity=".55" />
          <stop offset=".35" stopColor="#6b3500" stopOpacity="0" />
          <stop offset=".7" stopColor="#6b3500" stopOpacity="0" />
          <stop offset="1" stopColor="#5a2c00" stopOpacity=".6" />
        </linearGradient>
        <linearGradient id="husk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#eef2a6" />
          <stop offset=".5" stopColor="#b9c95a" />
          <stop offset="1" stopColor="#6f8a2c" />
        </linearGradient>
        <linearGradient id="husk2" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f4f0b4" />
          <stop offset="1" stopColor="#8ea43a" />
        </linearGradient>
        <clipPath id="cob">
          <path d="M150 40c48 0 72 80 70 190-2 120-26 200-70 200s-68-80-70-200c-2-110 22-190 70-190z" />
        </clipPath>
      </defs>
      <g stroke="#f3e8b5" strokeWidth="1.2" fill="none" opacity=".85">
        <path d="M150 44c-10-20-30-30-46-34M150 44c-4-22-2-34 6-42M150 44c10-18 26-26 44-28M146 46c-20-8-40-4-56 6M154 46c16-10 36-10 52-2" />
      </g>
      <g clipPath="url(#cob)">
        <rect width="300" height="520" fill="#d88a14" />
        <rect width="300" height="520" fill="url(#kernels)" />
        <rect width="300" height="520" fill="url(#kernels2)" opacity=".55" />
        <rect width="300" height="520" fill="url(#cobShade)" />
      </g>
      <path d="M150 510C100 470 60 380 64 250c18 90 50 170 86 214z" fill="url(#husk)" />
      <path d="M150 510c50-40 90-130 86-260-18 90-50 170-86 214z" fill="url(#husk2)" />
      <path d="M150 515C90 500 30 430 12 330c40 70 90 120 138 140z" fill="url(#husk)" opacity=".9" />
      <path d="M150 515c62-12 120-80 140-170-44 64-92 104-140 124z" fill="url(#husk2)" opacity=".9" />
      <path d="M118 470C96 380 92 300 104 200c6 110 22 200 46 270z" fill="#dfe79a" opacity=".55" />
    </svg>
  );
}

/** Small aerial field scene for cards. */
export function FieldScene({ className = '' }) {
  const rows = Array.from({ length: 14 }, (_, i) => i);
  return (
    <svg className={className} viewBox="0 0 320 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="fsSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c9d77a" />
          <stop offset="1" stopColor="#8fa83e" />
        </linearGradient>
        <linearGradient id="fsField" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7c9a35" />
          <stop offset="1" stopColor="#3d5419" />
        </linearGradient>
      </defs>
      <rect width="320" height="300" fill="url(#fsSky)" />
      <circle cx="250" cy="60" r="26" fill="#f4cf3e" opacity=".9" />
      <path d="M0 120c60-20 120-24 180-10s100 10 140-6v196H0z" fill="url(#fsField)" />
      {rows.map((i) => (
        <path key={i} d={`M${160 + (i - 7) * 6} 116 L${(i - 7) * 70 + 160} 300`} stroke="#2f4214" strokeOpacity=".35" strokeWidth="2" />
      ))}
      {[[40, 104], [62, 100], [84, 106], [210, 98], [232, 104]].map(([x, y], i) => (
        <g key={i} fill="#2d4012">
          <circle cx={x} cy={y} r="14" />
          <circle cx={x + 10} cy={y + 4} r="11" />
          <circle cx={x - 9} cy={y + 5} r="10" />
        </g>
      ))}
    </svg>
  );
}

/** Match ring, 0–100. */
export function Ring({ value, size = 92, stroke = 8, tone = '#f4cf3e', track = 'rgba(255,255,255,.15)' }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="ring">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, value) / 100)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="52%" textAnchor="middle" dominantBaseline="middle" className="ring-text">{Math.round(value)}%</text>
    </svg>
  );
}
