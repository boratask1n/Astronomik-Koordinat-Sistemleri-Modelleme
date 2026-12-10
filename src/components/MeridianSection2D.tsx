import React, { useState } from 'react';
import { X } from 'lucide-react';
import {
  AstronomyState,
  DEG2RAD,
  formatDeg,
  formatHoursHM,
  formatLatitude,
} from '../astronomy/math';
import { GLOSSARY_ITEMS } from '../astronomy/lessons';

interface MeridianSection2DProps {
  astro: AstronomyState;
  frameBlend: number;
  isOpen: boolean;
  onClose: () => void;
}

type DrawerTab = 'diagram' | 'formulas' | 'glossary';

export const MeridianSection2D: React.FC<MeridianSection2DProps> = ({
  astro,
  frameBlend,
  isOpen,
  onClose,
}) => {
  const [tab, setTab] = useState<DrawerTab>('diagram');

  if (!isOpen) return null;

  // SVG coordinate geometry (Meridian cross-section viewed from East looking West:
  // Left = North (K), Right = South (G), Top = Zenith (Z), Bottom = Nadir (Z') when frameBlend = 1)
  const cx = 165;
  const cy = 152;
  const R = 112;
  const earthR = 38 * (1 - frameBlend) + 10 * frameBlend;

  const phiRad = astro.latitudeDeg * DEG2RAD;
  const decRad = astro.declinationDeg * DEG2RAD;

  // Rotation matches the 3D worldRoot rotation so 2D & 3D move in complete lockstep!
  // In Horizon frame (blend=1): North is left (-1, 0), Zenith is up (0, -1 in SVG).
  // In Earth-vertical frame (blend=0): we rotate clockwise by (90° - φ) so NCP points straight UP (0, -1)!
  const globalRotDeg = (1 - frameBlend) * (90 - astro.latitudeDeg);

  // Local horizon-frame points (before SVG group rotation around cx, cy)
  const pt = (x: number, y: number, r = R) => ({
    x: cx + x * r,
    y: cy - y * r, // SVG y points downward
  });

  // Horizon points: North (-1, 0), South (+1, 0)
  const pNorth = pt(-1, 0);
  const pSouth = pt(1, 0);
  const pZenith = pt(0, 1);
  const pNadir = pt(0, -1);

  // NCP = (-cos φ, sin φ) in 2D meridian plane (Left = North, Up = Zenith)
  const ncpDir = { x: -Math.cos(phiRad), y: Math.sin(phiRad) };
  const scpDir = { x: Math.cos(phiRad), y: -Math.sin(phiRad) };
  const pNcp = pt(ncpDir.x, ncpDir.y);
  const pScp = pt(scpDir.x, scpDir.y);

  // Celestial Equator in meridian plane: perpendicular to NCP
  // Upper meridian intersection: (sin φ, cos φ)
  const eqUpperDir = { x: Math.sin(phiRad), y: Math.cos(phiRad) };
  const eqLowerDir = { x: -Math.sin(phiRad), y: -Math.cos(phiRad) };
  const pEqUpper = pt(eqUpperDir.x, eqUpperDir.y);
  const pEqLower = pt(eqLowerDir.x, eqLowerDir.y);

  // Diurnal path chord (parallel to Celestial Equator, shifted along NCP by R * sin δ, half-width R * cos δ)
  const chordShiftX = ncpDir.x * Math.sin(decRad);
  const chordShiftY = ncpDir.y * Math.sin(decRad);
  const halfLen = Math.cos(decRad);
  const pDiurnal1 = pt(
    chordShiftX + eqUpperDir.x * halfLen,
    chordShiftY + eqUpperDir.y * halfLen
  );
  const pDiurnal2 = pt(
    chordShiftX - eqUpperDir.x * halfLen,
    chordShiftY - eqUpperDir.y * halfLen
  );

  // Projected star position onto meridian plane (x = +z_3d = South, y = +y_3d = Zenith)
  const pStar = pt(astro.starUnit.z, astro.starUnit.y);

  // Build SVG arc path for angle wedges in horizon-local coords (angles in standard math radians: 0=Right/South, π=Left/North, π/2=Up/Zenith)
  const makeWedgePath = (r: number, startRad: number, endRad: number) => {
    const x1 = cx + r * Math.cos(startRad);
    const y1 = cy - r * Math.sin(startRad);
    const x2 = cx + r * Math.cos(endRad);
    const y2 = cy - r * Math.sin(endRad);
    const sweepFlag = endRad > startRad ? 0 : 1; // SVG y-inverted
    const largeArc = Math.abs(endRad - startRad) > Math.PI ? 1 : 0;
    return `M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
  };

  const absPhiRad = Math.abs(phiRad);
  const isNorthHem = astro.latitudeDeg >= 0;

  // Pole altitude wedge (between North horizon π and NCP π - φ in NH, or South 0 and SCP |φ| in SH)
  const poleWedgePath =
    absPhiRad > 0.03
      ? isNorthHem
        ? makeWedgePath(44, Math.PI, Math.PI - absPhiRad)
        : makeWedgePath(44, 0, absPhiRad)
      : '';

  // Equator tilt wedge (90° - |φ| from South 0 to Equator upper in NH, or North π to Equator in SH)
  const eqTiltRad = Math.PI / 2 - absPhiRad;
  const eqWedgePath =
    eqTiltRad > 0.03
      ? isNorthHem
        ? makeWedgePath(36, 0, eqTiltRad)
        : makeWedgePath(36, Math.PI, Math.PI - eqTiltRad)
      : '';

  // Zenith-to-Equator wedge (= |φ|)
  const zenithEqWedgePath =
    absPhiRad > 0.03 && eqTiltRad > 0.03
      ? isNorthHem
        ? makeWedgePath(56, Math.PI / 2, eqTiltRad)
        : makeWedgePath(56, Math.PI / 2, Math.PI - eqTiltRad)
      : '';

  // Observer's tangent horizon line (at y = earthR when blend = 0, sliding to y = 0 at blend = 1)
  const tangentY = cy - earthR * (1 - frameBlend);

  return (
    <aside
      aria-label="2B Meridyen Kesiti ve Formül Paneli"
      className="fixed top-14 right-4 z-20 w-[356px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-12rem)] flex flex-col rounded-xl bg-[#0a0f1d]/95 border border-slate-700/80 shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-100 truncate">
            2B Meridyen Kesiti & İspat
          </h2>
          <p className="text-[11px] text-slate-400">
            Doğu’dan Batı’ya bakış · K–Z–G düzlemi
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Paneli kapat"
          className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex items-center gap-1 p-1.5 mx-3 mt-2.5 bg-slate-900/90 border border-slate-800 rounded-lg">
        {(
          [
            { id: 'diagram', label: 'Kesit Çizimi' },
            { id: 'formulas', label: 'PZX Formülleri' },
            { id: 'glossary', label: 'Sözlük' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto astro-scroll p-4 space-y-3.5">
        {tab === 'diagram' && (
          <>
            <div className="rounded-lg bg-[#070b14] border border-slate-800 p-2">
              <svg
                viewBox="0 0 330 304"
                className="w-full h-auto block select-none"
                role="img"
                aria-label="Gök küresi meridyen kesiti diyagramı"
              >
                <g transform={`rotate(${globalRotDeg.toFixed(2)} ${cx} ${cy})`}>
                  {/* Celestial sphere outer meridian circle */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={R}
                    fill="rgba(15, 23, 42, 0.45)"
                    stroke="#64748b"
                    strokeWidth="1.5"
                  />

                  {/* Below-horizon subtle shading */}
                  <path
                    d={`M ${cx - R} ${cy} A ${R} ${R} 0 0 0 ${cx + R} ${cy} Z`}
                    fill="rgba(2, 6, 23, 0.55)"
                  />

                  {/* Angle proof wedges */}
                  {poleWedgePath && (
                    <path
                      d={poleWedgePath}
                      fill="rgba(52, 211, 153, 0.24)"
                      stroke="#34d399"
                      strokeWidth="1.2"
                    />
                  )}
                  {eqWedgePath && (
                    <path
                      d={eqWedgePath}
                      fill="rgba(245, 158, 11, 0.2)"
                      stroke="#f59e0b"
                      strokeWidth="1.2"
                    />
                  )}
                  {zenithEqWedgePath && (
                    <path
                      d={zenithEqWedgePath}
                      fill="rgba(52, 211, 153, 0.14)"
                      stroke="#34d399"
                      strokeDasharray="3 2"
                      strokeWidth="1"
                    />
                  )}

                  {/* True Geocentric Horizon line (K - G) */}
                  <line
                    x1={cx - R - 10}
                    y1={cy}
                    x2={cx + R + 10}
                    y2={cy}
                    stroke="#22d3ee"
                    strokeWidth={frameBlend > 0.5 ? 2 : 1.2}
                    strokeDasharray={frameBlend > 0.5 ? undefined : '4 3'}
                  />

                  {/* Observer's Tangent Horizon line when in Earth view */}
                  {frameBlend < 0.92 && (
                    <line
                      x1={cx - 76}
                      y1={tangentY}
                      x2={cx + 76}
                      y2={tangentY}
                      stroke="#22d3ee"
                      strokeWidth="2"
                    />
                  )}

                  {/* Zenith - Nadir axis */}
                  <line
                    x1={pZenith.x}
                    y1={pZenith.y}
                    x2={pNadir.x}
                    y2={pNadir.y}
                    stroke="#94a3b8"
                    strokeWidth="1.2"
                    strokeDasharray="4 3"
                  />
                  {/* Radial emerald Zenith ray */}
                  <line
                    x1={cx}
                    y1={cy}
                    x2={pZenith.x}
                    y2={pZenith.y}
                    stroke="#34d399"
                    strokeWidth="1.8"
                  />

                  {/* Right-angle marker between Zenith and Horizon */}
                  <rect
                    x={cx - 9}
                    y={cy - 9}
                    width={9}
                    height={9}
                    fill="none"
                    stroke="#94a3b8"
                    strokeWidth="1"
                  />

                  {/* NCP - SCP polar axis */}
                  <line
                    x1={pNcp.x}
                    y1={pNcp.y}
                    x2={pScp.x}
                    y2={pScp.y}
                    stroke="#f59e0b"
                    strokeWidth="1.8"
                  />

                  {/* Celestial Equator line */}
                  <line
                    x1={pEqLower.x}
                    y1={pEqLower.y}
                    x2={pEqUpper.x}
                    y2={pEqUpper.y}
                    stroke="#fbbf24"
                    strokeWidth="2.2"
                  />

                  {/* Diurnal circle chord for current star declination δ */}
                  <line
                    x1={pDiurnal1.x}
                    y1={pDiurnal1.y}
                    x2={pDiurnal2.x}
                    y2={pDiurnal2.y}
                    stroke="#7dd3fc"
                    strokeWidth="1.5"
                    strokeDasharray="5 3"
                  />

                  {/* Central Earth circle */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={earthR}
                    fill="#133a5c"
                    stroke="#38bdf8"
                    strokeWidth="1.2"
                  />

                  {/* Observer dot on Earth surface */}
                  <circle
                    cx={cx}
                    cy={tangentY - 2}
                    r={3.5}
                    fill="#34d399"
                    stroke="#070b14"
                    strokeWidth="1"
                  />

                  {/* Key points */}
                  <circle cx={pZenith.x} cy={pZenith.y} r="4" fill="#34d399" />
                  <circle cx={pNadir.x} cy={pNadir.y} r="3.5" fill="#64748b" />
                  <circle cx={pNcp.x} cy={pNcp.y} r="4.2" fill="#fbbf24" />
                  <circle cx={pScp.x} cy={pScp.y} r="3.5" fill="#b45309" />
                  <circle cx={pStar.x} cy={pStar.y} r="4.5" fill="#ffffff" stroke="#38bdf8" strokeWidth="1.5" />

                  {/* Labels counter-rotated so text always stays upright and readable */}
                  {[
                    { p: { x: pZenith.x, y: pZenith.y - 12 }, text: 'Z (Zenit)', fill: '#6ee7b7' },
                    { p: { x: pNadir.x, y: pNadir.y + 14 }, text: "Z' (Nadir)", fill: '#94a3b8' },
                    { p: { x: pNorth.x - 16, y: pNorth.y + 4 }, text: 'K', fill: '#22d3ee' },
                    { p: { x: pSouth.x + 16, y: pSouth.y + 4 }, text: 'G', fill: '#cbd5e1' },
                    { p: { x: pNcp.x + ncpDir.x * 16, y: pNcp.y - ncpDir.y * 15 }, text: 'NCP', fill: '#fcd34d' },
                    { p: { x: pScp.x + scpDir.x * 16, y: pScp.y - scpDir.y * 15 }, text: 'SCP', fill: '#d97706' },
                    { p: { x: pEqUpper.x + eqUpperDir.x * 16, y: pEqUpper.y - eqUpperDir.y * 15 }, text: 'GE', fill: '#fbbf24' },
                    { p: { x: pStar.x + 10, y: pStar.y - 8 }, text: 'X', fill: '#ffffff' },
                  ].map((lbl) => (
                    <text
                      key={lbl.text}
                      x={lbl.p.x}
                      y={lbl.p.y}
                      fill={lbl.fill}
                      fontSize="10.5"
                      fontFamily="IBM Plex Mono, monospace"
                      fontWeight="600"
                      textAnchor="middle"
                      transform={`rotate(${(-globalRotDeg).toFixed(2)} ${lbl.p.x} ${lbl.p.y})`}
                    >
                      {lbl.text}
                    </text>
                  ))}
                </g>
              </svg>
            </div>

            {/* Geometric Proof Breakdown */}
            <div className="space-y-2 text-xs leading-relaxed text-slate-300">
              <div className="font-semibold text-slate-100">
                Neden Kutup Yüksekliği Enleme Eşittir?
              </div>
              <div className="space-y-1.5 font-mono text-[11px] bg-slate-900/80 border border-slate-800 rounded-lg p-3">
                <div className="flex justify-between">
                  <span className="text-emerald-300">1. ∠(Gök Ekvatoru, Z)</span>
                  <span className="tabular-nums text-slate-100">
                    = |φ| = {Math.abs(astro.latitudeDeg).toFixed(1)}°
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">2. ∠(Z, Kutup) = 90° − |φ|</span>
                  <span className="tabular-nums text-slate-200">
                    = {(90 - Math.abs(astro.latitudeDeg)).toFixed(1)}°
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-800">
                  <span className="text-emerald-300 font-semibold">
                    3. h({astro.latitudeDeg >= 0 ? 'NCP' : 'SCP'}) = 90° − (90° − |φ|)
                  </span>
                  <span className="tabular-nums text-emerald-300 font-semibold">
                    = {Math.abs(astro.latitudeDeg).toFixed(1)}°
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-amber-300">4. Gök Ekvatoru Ufuk Eğimi</span>
                  <span className="tabular-nums text-amber-300">
                    = {(90 - Math.abs(astro.latitudeDeg)).toFixed(1)}°
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-slate-400">
                Mavi kesikli doğru yıldızın günlük yörünge düzlemidir; enlem değiştikçe bu yörünge ufka göre eğilir ve yıldızın doğma-batma karakteri değişir.
              </p>
            </div>
          </>
        )}

        {tab === 'formulas' && (
          <div className="space-y-3 text-xs">
            <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 space-y-2">
              <div className="text-slate-100 font-semibold">
                Küresel Trigonometri (PZX Dönüşümü)
              </div>
              <div className="font-mono text-[11px] text-cyan-300 bg-[#070b14] p-2 rounded border border-slate-800">
                sin(h) = sin(φ)·sin(δ) + cos(φ)·cos(δ)·cos(H)
              </div>
              <div className="font-mono text-[11px] text-slate-300 space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">Enlem (φ)</span>
                  <span>{formatLatitude(astro.latitudeDeg)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Dik Açıklık (δ)</span>
                  <span>{formatDeg(astro.declinationDeg, 1, true)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Saat Açısı (H)</span>
                  <span>
                    {formatHoursHM(astro.hourAngleHours)} ({formatDeg(astro.hourAngleDeg, 1)})
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-800 text-cyan-300">
                  <span>Yükseklik (h)</span>
                  <span>{formatDeg(astro.altitudeDeg, 1, true)}</span>
                </div>
                <div className="flex justify-between text-cyan-300">
                  <span>Zenit Uzaklığı (z = 90° − h)</span>
                  <span>{formatDeg(astro.zenithDistanceDeg, 1)}</span>
                </div>
                <div className="flex justify-between text-cyan-300">
                  <span>Azimut (Kuzey’den / Güney’den)</span>
                  <span>
                    {formatDeg(astro.azimuthNorthDeg, 1)} / {formatDeg(astro.azimuthSouthDeg, 1)}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 space-y-2">
              <div className="text-slate-100 font-semibold">
                Meridyen Geçiş Sınırları & Görünürlük
              </div>
              <div className="font-mono text-[11px] text-amber-300 bg-[#070b14] p-2 rounded border border-slate-800">
                h_max = 90° − |φ − δ|
              </div>
              <div className="font-mono text-[11px] space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">Üst Geçiş (h_max)</span>
                  <span className="text-slate-100">{formatDeg(astro.hMaxDeg, 1, true)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Alt Geçiş (h_min)</span>
                  <span className="text-slate-100">{formatDeg(astro.hMinDeg, 1, true)}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-800">
                  <span className="text-slate-400">Sınıf</span>
                  <span className="text-emerald-300 font-medium">{astro.starRegimeLabel}</span>
                </div>
              </div>
            </div>

            <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 space-y-1.5">
              <div className="text-slate-100 font-semibold">Saat Açısı & Yıldız Zamanı</div>
              <div className="font-mono text-[11px] text-violet-300 bg-[#070b14] p-2 rounded border border-slate-800">
                H = LST − α
              </div>
              <div className="font-mono text-[11px] flex justify-between text-slate-300 tabular-nums">
                <span>LST = {formatHoursHM(astro.lstHours)}</span>
                <span>α = {formatHoursHM(astro.rightAscensionHours)}</span>
              </div>
            </div>
          </div>
        )}

        {tab === 'glossary' && (
          <div className="space-y-2.5">
            {GLOSSARY_ITEMS.map((item) => (
              <div
                key={item.id}
                className="rounded-lg bg-slate-900/75 border border-slate-800 p-3 space-y-1"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100">{item.term}</span>
                  <span className="text-[11px] font-mono text-amber-300 shrink-0">
                    {item.symbol}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-400">{item.definition}</p>
                {item.formula && (
                  <div className="text-[11px] font-mono text-cyan-300 pt-0.5">{item.formula}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
