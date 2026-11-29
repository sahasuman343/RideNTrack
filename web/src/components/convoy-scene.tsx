/**
 * The home hero: a riding group at dusk on a Himalayan highway, drawn in
 * plain SVG (no images). Layered ridges, prayer flags, a green NH 3 direction
 * board over a chai stall, a yellow-topped NH milestone, and five motorcycles
 * in a staggered formation with the lead and the sweep marked.
 *
 * The scene is split into seven stacked layers that share one viewBox. CSS
 * moves each at its own speed (a slow drift, and parallax on scroll where the
 * browser supports scroll timelines), so the hills feel far and the bikes
 * close. Only transforms animate, so it stays on the compositor; reduced
 * motion keeps it still. Decorative only, hidden from screen readers.
 */

import type { ReactNode } from 'react';

/** Riders from the lead (front) back to the sweep; sizes shrink with distance. */
const RIDERS = [
  { x: 450, y: 559, w: 134 },
  { x: 606, y: 558, w: 124 },
  { x: 750, y: 549, w: 114 },
  { x: 884, y: 547, w: 104 },
  { x: 1004, y: 549, w: 96 },
];

/** Prayer flags in their usual order: blue, white, red, green, yellow. */
const FLAG_COLOURS = ['#2f6fd0', '#e9e6dc', '#c8402c', '#3a9a5a', '#e0b02c'];
const FLAGS = Array.from({ length: 13 }, (_, i) => {
  const x = 892 + i * 17;
  const t = (x - 880) / 230;
  return { x, y: Math.round(250 - 44 * t + 38 * Math.sin(Math.PI * t)), fill: FLAG_COLOURS[i % FLAG_COLOURS.length] };
});

/** Distances on the NH 3 board, as a rider heading for Leh would read them. */
const BOARD = [
  { place: 'Sarchu', km: 106 },
  { place: 'Tanglang La', km: 198 },
  { place: 'Leh', km: 312 },
];

function Tag({ x, y, w, label, tone }: { x: number; y: number; w: number; label: string; tone: 'live' | 'accent' }) {
  return (
    <g className={'convoy-tag convoy-tag-' + tone}>
      <rect x={x} y={y} width={w} height={22} rx={3} />
      <text x={x + w / 2} y={y + 15} textAnchor="middle">{label}</text>
    </g>
  );
}

/** One depth layer of the scene: a full-size SVG in the shared viewBox. 0 is the sky, 6 the riders. */
function Layer({ depth, className = '', children }: { depth: number; className?: string; children: ReactNode }) {
  return (
    <div className={`convoy-layer convoy-depth-${depth} ${className}`}>
      <svg viewBox="0 0 1440 700" preserveAspectRatio="xMidYMax slice" focusable="false">{children}</svg>
    </div>
  );
}

export default function ConvoyScene() {
  return (
    <div className="convoy" aria-hidden="true">
      <Layer depth={0}>
        <defs>
          <linearGradient id="convoy-dusk" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#060607" />
            <stop offset=".12" stopColor="#08080c" />
            <stop offset=".45" stopColor="#1c1318" />
            <stop offset=".68" stopColor="#5a2a14" />
            <stop offset=".78" stopColor="#b8571c" />
            <stop offset="1" stopColor="#060607" />
          </linearGradient>
          <radialGradient id="convoy-sunglow" cx="70%" cy="66%" r="35%">
            <stop offset="0" stopColor="#ffb066" stopOpacity=".55" />
            <stop offset="1" stopColor="#ff8a2a" stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* Sky and ridges run past both edges so wide screens and the drift never show a seam. */}
        <rect x="-400" width="2240" height="700" fill="url(#convoy-dusk)" />
        <rect width="1440" height="700" fill="url(#convoy-sunglow)" />
        <circle cx="1010" cy="470" r="46" fill="#ffc07a" opacity=".85" />
      </Layer>

      <Layer depth={1} className="convoy-far">
        <path d="M-400 470 L0 470 L120 380 L210 430 L330 300 L440 400 L560 330 L690 420 L820 280 L930 360 L1040 300 L1170 390 L1290 310 L1440 380 L1840 380 L1840 520 L-400 520 Z" fill="#2a1712" opacity=".9" />
        <path d="M820 280 L850 300 L838 304 L860 318 L835 314 Z M330 300 L352 318 L340 318 L356 334 L332 324 Z" fill="#e9d7c7" opacity=".35" />
      </Layer>

      <Layer depth={2}>
        <path d="M-400 520 L0 520 L160 450 L300 500 L470 420 L620 500 L780 440 L960 510 L1120 450 L1300 520 L1440 470 L1840 470 L1840 600 L-400 600 Z" fill="#3a2016" />
        <path d="M-400 600 L1840 560 L1840 760 L-400 760 Z" fill="#24140f" />
      </Layer>

      <Layer depth={3}>
        {/* Prayer flags strung between two poles. */}
        <path d="M880 250 C 960 300, 1050 290, 1110 206" fill="none" stroke="#a7a7ae" strokeOpacity=".5" />
        <g opacity=".9">{FLAGS.map(f => <rect key={f.x} x={f.x} y={f.y} width="14" height="18" fill={f.fill} />)}</g>
        <line x1="880" y1="246" x2="880" y2="600" stroke="#0a0708" strokeWidth="4" />
        <line x1="1110" y1="202" x2="1110" y2="600" stroke="#0a0708" strokeWidth="4" />
      </Layer>

      <Layer depth={4}>
        {/* The roadside group (board, chai stall, regroup tag) moves in a little on wide screens; see .convoy-roadside. */}
        <g className="convoy-roadside">
          {/* Green NH 3 direction board on two posts. */}
          <rect x="1190" y="440" width="7" height="180" fill="#0a0708" />
          <rect x="1383" y="440" width="7" height="180" fill="#0a0708" />
          <rect x="1166" y="300" width="248" height="150" rx="7" className="convoy-board" />
          <rect x="1182" y="314" width="58" height="26" rx="4" fill="#f4f3ef" />
          <g className="convoy-board-text">
            <text x="1211" y="333" textAnchor="middle" fill="#111" fontSize="15">NH 3</text>
            <text x="1398" y="333" textAnchor="end" fontSize="13" opacity=".85">km</text>
            {BOARD.map((b, i) => (
              <g key={b.place} fontSize="19">
                <text x="1182" y={372 + i * 30}>↑ {b.place}</text>
                <text x="1398" y={372 + i * 30} textAnchor="end">{b.km}</text>
              </g>
            ))}
          </g>
          {/* The chai stall under the board. */}
          <path d="M1250 620 L1250 548 L1330 540 L1330 620 Z" fill="#0a0708" />
          <path d="M1240 552 L1290 528 L1342 544 Z" fill="#0a0708" />
          <rect x="1262" y="556" width="44" height="16" fill="#ffb066" opacity=".9" />
          <text x="1284" y="568" textAnchor="middle" className="convoy-sign">CHAI</text>
          <Tag x={1218} y={492} w={140} label="REGROUP · 4 KM" tone="accent" />
        </g>
      </Layer>

      <Layer depth={5}>
        {/* The road and its centre line. */}
        <path d="M1840 590 L1440 590 C 1200 600, 1060 560, 900 585 S 640 650, 380 640 S 120 660, 0 690 L-400 700 L-400 760 L1840 760 Z" fill="#0d0a0b" />
        <path d="M1440 610 C 1200 618, 1060 582, 900 604 S 640 668, 380 660 S 120 678, 0 700" fill="none" stroke="#e8c547" strokeOpacity=".35" strokeWidth="2" strokeDasharray="14 18" />
        {/* A national highway milestone: yellow cap, white stone. */}
        <path d="M250 700 L250 600 A30 30 0 0 1 310 600 L310 700 Z" fill="#f4f3ef" />
        <path d="M250 612 L250 600 A30 30 0 0 1 310 600 L310 612 Z" fill="#f2c230" />
        <rect x="298" y="586" width="12" height="114" fill="#000" opacity=".14" />
        <g className="convoy-milestone-text" textAnchor="middle">
          <text x="280" y="602" fontSize="11">NH 3</text>
          <text x="280" y="634" fontSize="15">LEH</text>
          <text x="280" y="657" fontSize="19">312</text>
          <text x="280" y="674" fontSize="9">KM</text>
        </g>
      </Layer>

      <Layer depth={6}>
        <defs>
          {/* A loaded touring motorcycle and its rider, side on, facing left, rim-lit by the sunset. */}
          <symbol id="convoy-bike" viewBox="0 -8 124 88">
            <circle cx="22" cy="62" r="15" fill="#050506" />
            <circle cx="96" cy="62" r="15" fill="#050506" />
            <circle cx="22" cy="62" r="9" className="convoy-rim" />
            <circle cx="96" cy="62" r="9" className="convoy-rim" />
            <circle cx="22" cy="62" r="2.5" fill="#3a2a22" />
            <circle cx="96" cy="62" r="2.5" fill="#3a2a22" />
            <path d="M22 62 L35 28" stroke="#050506" strokeWidth="5" strokeLinecap="round" />
            <path d="M10 50 C 14 42, 26 40, 34 46" fill="none" stroke="#050506" strokeWidth="4" />
            <path d="M84 50 C 90 42, 106 42, 112 52" fill="none" stroke="#050506" strokeWidth="4" />
            <path d="M36 32 C 40 22, 56 18, 66 22 C 72 24, 74 30, 72 36 L44 38 Z" fill="#050506" className="convoy-edge" />
            <path d="M70 32 L94 33 C 98 33, 100 36, 98 39 L72 40 Z" fill="#050506" />
            <path d="M44 38 L78 38 L80 58 L50 60 Z" fill="#050506" />
            <path d="M52 44 H74 M52 49 H75 M53 54 H76" stroke="#2a1d17" strokeWidth="1.4" />
            <path d="M62 60 L114 58" stroke="#050506" strokeWidth="5" strokeLinecap="round" />
            <path d="M66 58 L112 56" stroke="#ff8a2a" strokeOpacity=".35" strokeWidth="1" />
            <rect x="86" y="34" width="22" height="16" rx="2" fill="#050506" className="convoy-edge" />
            <path d="M76 34 L62 44 L66 56" fill="none" stroke="#050506" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M80 32 L70 10" stroke="#ff8a2a" strokeOpacity=".35" strokeWidth="12" strokeLinecap="round" />
            <path d="M80 32 L70 10" stroke="#050506" strokeWidth="10" strokeLinecap="round" />
            <path d="M72 14 L42 22" stroke="#050506" strokeWidth="5" strokeLinecap="round" />
            <path d="M36 22 L46 22" stroke="#050506" strokeWidth="3" strokeLinecap="round" />
            <circle cx="68" cy="3" r="8" fill="#050506" className="convoy-edge" />
            <path d="M60 2 L66 1" stroke="#3a2a22" strokeWidth="3" strokeLinecap="round" />
            <circle cx="32" cy="32" r="4.5" fill="#ffe2b8" />
          </symbol>
        </defs>
        {RIDERS.map(r => <use key={r.x} href="#convoy-bike" x={r.x} y={r.y} width={r.w} height={Math.round(r.w * 88 / 124)} />)}
        <Tag x={495} y={524} w={56} label="LEAD" tone="live" />
        <Tag x={1025} y={517} w={64} label="SWEEP" tone="live" />
      </Layer>
    </div>
  );
}
