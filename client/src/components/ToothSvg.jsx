import React from 'react';

/**
 * Human dental anatomy metadata and minimalist vector paths (FDI notation).
 * All paths use a unified 40x64 coordinate grid so every tooth keeps accurate
 * relative proportions and occlusal alignment with its neighbors.
 *
 * Quadrants 1 (18-11) and 4 (48-41) are authored with Distal on the LEFT
 * and Mesial on the RIGHT. Quadrants 2 (21-28) and 3 (31-38) are horizontally
 * mirrored for exact bilateral anatomical symmetry.
 */

const TOOTH_NAMES = {
  1: 'Incisivo Central',
  2: 'Incisivo Lateral',
  3: 'Canino',
  4: '1º Pré-molar',
  5: '2º Pré-molar',
  6: '1º Molar',
  7: '2º Molar',
  8: '3º Molar (Siso)'
};

export function getToothLabel(num) {
  const quadrant = Math.floor(num / 10);
  const pos = num % 10;
  const baseName = TOOTH_NAMES[pos] || 'Dente';
  const arch = quadrant === 1 || quadrant === 2 ? 'Superior' : 'Inferior';
  const side = quadrant === 1 || quadrant === 4 ? 'Direito' : 'Esquerdo';
  return `${baseName} ${arch} ${side}`;
}

// Upper teeth (Maxila): roots point UP, crowns point DOWN toward occlusal plane (y ≈ 60)
const UPPER_PATHS = {
  // 3º Molar Superior (Siso) — 3 convergent/closer roots, slightly smaller rounded crown
  8: {
    backRoot: 'M 15 41 C 14.5 29, 15.5 17, 19 8.5 C 20 6.5, 22 6.5, 23 9 C 25 17, 26 29, 25 41 Z',
    root: 'M 9 42 C 7 31, 6.5 20, 9 11 C 10 8, 12.5 9, 13.5 13 C 15.5 20, 17 26, 20 26 C 23 26, 25 19, 27 12 C 28 9, 30.5 9, 31 13 C 33 21, 33 32, 31 42 Z',
    crown: 'M 9 41 C 14 39, 26 39, 31 41 C 34 43, 35 50, 33 55 C 31 59, 25 59, 20 57.5 C 15 59, 9 59, 7 55 C 5 50, 6 43, 9 41 Z',
    detail: 'M 12.5 52 Q 20 55 27.5 52'
  },
  // 2º Molar Superior — 3 roots, wide crown with clear cusps
  7: {
    backRoot: 'M 15 40 C 15 27, 17 15, 20 6 C 21 4, 23 4, 24 7 C 26 15, 27 27, 26 40 Z',
    root: 'M 8 41 C 6 30, 5 19, 7 9 C 8 6, 11 7, 12 11 C 15 20, 17 26, 20 26 C 23 26, 25 18, 28 10 C 29 7, 32 7, 32 11 C 33 20, 33 30, 32 41 Z',
    crown: 'M 8 40 C 14 38.5, 26 38.5, 32 40 C 35.5 42, 36.5 50, 34.5 56 C 32.5 59.5, 25.5 59.5, 20 58 C 14.5 59.5, 7.5 59.5, 5.5 56 C 3.5 50, 4.5 42, 8 40 Z',
    detail: 'M 11 52 Q 20 56 29 52'
  },
  // 1º Molar Superior — widest upper crown, 3 distinct diverging roots
  6: {
    backRoot: 'M 14 40 C 14 26, 16 14, 19.5 4.5 C 20.5 3, 22.5 3, 23.5 5.5 C 26 14, 27 26, 26 40 Z',
    root: 'M 7 40 C 5 29, 3.5 18, 5.5 8 C 6.5 5.5, 9.5 6.5, 11 11 C 14 20, 16.5 25.5, 20 25.5 C 23.5 25.5, 26 18, 29.5 9.5 C 31 6.5, 33.5 7, 34 10.5 C 35 19, 34.5 30, 33 40 Z',
    crown: 'M 7 39.5 C 14 38, 26 38, 33 39.5 C 36.5 41.5, 37.5 50, 35.5 56.5 C 33.5 60.5, 25.5 60, 20 58.5 C 14.5 60, 6.5 60.5, 4.5 56.5 C 2.5 50, 3.5 41.5, 7 39.5 Z',
    detail: 'M 10 52.5 Q 20 57 30 52.5'
  },
  // 2º Pré-molar Superior — single conical root, rounded premolar crown
  5: {
    root: 'M 12.5 41 C 12.5 30, 14 19, 17 10 C 18 7.5, 20.5 7.5, 21.5 10.5 C 24 19, 26.5 30, 27.5 41 Z',
    crown: 'M 12 40.5 C 16 39, 24 39, 28 40.5 C 31 43, 31.5 51, 29 56 C 26.5 59, 22.5 60, 20 60 C 17.5 60, 13.5 59, 11 56 C 8.5 51, 9 43, 12 40.5 Z',
    detail: 'M 15 51 Q 20 54 25 51'
  },
  // 1º Pré-molar Superior — characteristic bifurcated root tip
  4: {
    root: 'M 12 40 C 12 29, 13.5 18, 15.5 9.5 C 16 7.5, 18 7.5, 18.8 10 L 19.6 13.5 L 20.6 7.5 C 21.2 5.5, 23.2 5.5, 24 8 C 26 17, 27.5 28, 28 40 Z',
    crown: 'M 11.5 40 C 16 38.5, 24 38.5, 28.5 40 C 31.5 42.5, 32 51, 29.5 56 C 27 59, 22.5 60.5, 20 60.5 C 17.5 60.5, 13 59, 10.5 56 C 8 51, 8.5 42.5, 11.5 40 Z',
    detail: 'M 15 51 Q 20 54 25 51'
  },
  // Canino Superior — longest single root, pointed diamond cusp
  3: {
    root: 'M 11.5 39 C 11.5 27, 13.5 14, 17.5 3.5 C 18.5 1.5, 20.5 1.5, 21.5 3.5 C 25 14, 27.5 27, 28.5 39 Z',
    crown: 'M 11 39 C 16 37, 24 37, 29 39 C 32 42, 32.5 49.5, 29.5 55 C 27 58.5, 23 61.5, 20.5 61.5 C 18 61.5, 13.5 58, 10.5 54.5 C 7.5 49, 8 42, 11 39 Z',
    detail: 'M 20.5 44 L 20.5 55.5'
  },
  // Incisivo Lateral Superior — slender single root, narrower chisel crown
  2: {
    root: 'M 13.5 40 C 13.5 29, 15 18, 18 8.5 C 19 6.5, 21 6.5, 22 8.5 C 24.5 18, 26 29, 26.5 40 Z',
    crown: 'M 13 40 C 17 38, 23 38, 27 40 C 29 43, 29.5 52, 28.5 58 C 28 59.5, 25 59.5, 20 59.5 C 15 59.5, 12 58.5, 11 55.5 C 10.5 50, 11 43, 13 40 Z',
    detail: 'M 16.5 47 L 16.5 54.5'
  },
  // Incisivo Central Superior — broad shovel crown, sturdy wide conical root
  1: {
    root: 'M 10.5 38 C 11 26, 13.5 15, 17.5 6 C 18.8 3.5, 21.2 3.5, 22.5 6 C 26 15, 28.5 26, 29.5 38 Z',
    crown: 'M 10.5 38 C 16 35.5, 24 35.5, 29.5 38 C 32 41, 32.5 52, 31.8 59.5 C 31.5 61, 29 61, 20 61 C 12 61, 9 60.2, 8.2 57.5 C 7.2 51, 8 41, 10.5 38 Z',
    detail: 'M 15.5 45.5 L 15.5 55.5 M 24 45.5 L 24 55.5'
  }
};

// Lower teeth (Mandíbula): crowns point UP toward occlusal plane (y ≈ 4), roots point DOWN
const LOWER_PATHS = {
  // 3º Molar Inferior (Siso) — fused/distally-curved roots, bulbous crown
  8: {
    root: 'M 9 23 C 8 33, 9 43, 9.5 52 C 9.8 55.5, 13 56, 16.5 53 C 23 47.5, 29 37, 31 23 Z',
    crown: 'M 9 23.5 C 14 25, 26 25, 31 23.5 C 34 21, 35 14, 33 9 C 31 5.5, 25 5.5, 20 7 C 15 5.5, 9 5.5, 7 9 C 5 14, 6 21, 9 23.5 Z',
    detail: 'M 13 12 Q 20 9.5 27 12'
  },
  // 2º Molar Inferior — 2 roots moderately close, broad crown
  7: {
    root: 'M 8 23 C 7 34, 7.5 44, 10.5 52 C 11.5 54.5, 14 54, 15 50.5 C 16.5 44, 17.5 39, 20 39 C 22.5 39, 23.5 44, 24.5 51 C 25.5 54.5, 28 54.5, 29.5 51.5 C 32 44, 32.5 34, 32 23 Z',
    crown: 'M 8 24 C 14 25.5, 26 25.5, 32 24 C 35.5 22, 36.5 14, 34.5 8.5 C 32.5 5, 25.5 5, 20 6.5 C 14.5 5, 7.5 5, 5.5 8.5 C 3.5 14, 4.5 22, 8 24 Z',
    detail: 'M 11 12 Q 20 9 29 12'
  },
  // 1º Molar Inferior — widest lower crown, 2 strong well-separated roots
  6: {
    root: 'M 7 23 C 5.5 35, 6 46, 9.5 55.5 C 10.5 58, 13.5 57.5, 14.5 53.5 C 16.5 45, 17.5 38, 20 38 C 22.5 38, 23.5 45, 25 54 C 26 58, 29 58, 30.5 54.5 C 33.5 46, 34 35, 33 23 Z',
    crown: 'M 7 24 C 14 25.5, 26 25.5, 33 24 C 36.5 22, 37.5 14, 35.5 8 C 33.5 4.5, 26 4.5, 20 6 C 14 4.5, 6.5 4.5, 4.5 8 C 2.5 14, 3.5 22, 7 24 Z',
    detail: 'M 10 12 Q 20 8.5 30 12'
  },
  // 2º Pré-molar Inferior — single sturdy root, rounded crown
  5: {
    root: 'M 12 23 C 12.5 35, 14.5 46, 17.5 55 C 18.5 57.5, 21 57.5, 22 55 C 25 46, 27 35, 28 23 Z',
    crown: 'M 11.5 24 C 16 25.5, 24 25.5, 28.5 24 C 31.5 21.5, 32 13, 29.5 8.5 C 27 5.5, 22.5 4.5, 20 4.5 C 17.5 4.5, 13 5.5, 10.5 8.5 C 8 13, 8.5 21.5, 11.5 24 Z',
    detail: 'M 15 13 Q 20 10.5 25 13'
  },
  // 1º Pré-molar Inferior — single long root, sharper cusp
  4: {
    root: 'M 12.5 24 C 13 36, 14.5 48, 17.5 57 C 18.5 59.5, 21 59.5, 22 57 C 24.5 48, 26.5 36, 27.5 24 Z',
    crown: 'M 12 24.5 C 16 26, 24 26, 28 24.5 C 31 22, 31.5 13.5, 29 8.5 C 26.5 5.5, 22.5 4, 20.5 4 C 18 4, 13.5 5.5, 11 8.5 C 8.5 13.5, 9 22, 12 24.5 Z',
    detail: 'M 15 13.5 Q 20 11 25 13.5'
  },
  // Canino Inferior — longest lower root, pointed narrow canine crown
  3: {
    root: 'M 12 25 C 12.5 37, 14.5 50, 17.5 60.5 C 18.5 62.5, 20.5 62.5, 21.5 60.5 C 24.5 50, 27 37, 28 25 Z',
    crown: 'M 12 25 C 16 27, 24 27, 28 25 C 30.5 22, 31 14.5, 28.5 9 C 26.5 5.5, 23 3, 20.5 3 C 18 3, 14 5.5, 11.5 9.5 C 9 14.5, 9.5 22, 12 25 Z',
    detail: 'M 20.5 9 L 20.5 20'
  },
  // Incisivo Lateral Inferior — slender narrow chisel crown & thin root
  2: {
    root: 'M 14.5 23 C 15 34, 16.2 45, 18 54 C 18.8 56, 20.8 56, 21.5 54 C 23.2 45, 24.8 34, 25.5 23 Z',
    crown: 'M 14.5 23.5 C 17.5 25, 22.5 25, 25.5 23.5 C 27.5 20.5, 28.2 12, 27.8 5.5 C 27.5 4, 25 4, 20 4 C 15 4, 12.5 4.2, 12.2 6 C 11.8 12, 12.5 20.5, 14.5 23.5 Z',
    detail: 'M 18 10 L 18 19'
  },
  // Incisivo Central Inferior — narrowest symmetrical chisel crown & delicate root
  1: {
    root: 'M 15.2 23 C 15.8 33, 17 44, 18.5 52 C 19.2 54, 20.8 54, 21.5 52 C 23 44, 24.2 33, 24.8 23 Z',
    crown: 'M 15 23.5 C 18 25, 22 25, 25 23.5 C 26.8 20.5, 27.2 12, 26.8 5.2 C 26.6 4, 24 4, 20 4 C 16 4, 13.4 4, 13.2 5.2 C 12.8 12, 13.2 20.5, 15 23.5 Z',
    detail: 'M 20 10 L 20 19'
  }
};

const STATUS_STYLES = {
  higido: {
    backRoot: 'fill-slate-200/80 stroke-slate-300',
    root: 'fill-slate-100 stroke-slate-300',
    crown: 'fill-white stroke-slate-400',
    detail: 'stroke-slate-300'
  },
  carie: {
    backRoot: 'fill-rose-200 stroke-rose-400',
    root: 'fill-rose-100 stroke-rose-400',
    crown: 'fill-rose-500 stroke-rose-600',
    detail: 'stroke-rose-300'
  },
  restaurado: {
    backRoot: 'fill-sky-200 stroke-sky-400',
    root: 'fill-sky-100 stroke-sky-400',
    crown: 'fill-sky-500 stroke-sky-600',
    detail: 'stroke-sky-300'
  },
  canal: {
    backRoot: 'fill-purple-400 stroke-purple-600',
    root: 'fill-purple-500 stroke-purple-700',
    crown: 'fill-purple-200 stroke-purple-600',
    detail: 'stroke-purple-400'
  },
  implante: {
    backRoot: 'fill-amber-300 stroke-amber-500',
    root: 'fill-amber-200 stroke-amber-500',
    crown: 'fill-amber-400 stroke-amber-600',
    detail: 'stroke-amber-200'
  },
  aparelho: {
    backRoot: 'fill-indigo-200 stroke-indigo-400',
    root: 'fill-indigo-100 stroke-indigo-400',
    crown: 'fill-indigo-500 stroke-indigo-600',
    detail: 'stroke-indigo-300'
  },
  extracao: {
    backRoot: 'fill-slate-100 stroke-slate-300 opacity-45',
    root: 'fill-slate-100 stroke-slate-300 opacity-45',
    crown: 'fill-slate-100 stroke-slate-300 opacity-45',
    detail: 'stroke-slate-300 opacity-30'
  }
};

export default function ToothSvg({ num, statusKey = 'higido', className = 'w-8 h-12' }) {
  const quadrant = Math.floor(num / 10);
  const pos = num % 10;
  const isUpper = quadrant === 1 || quadrant === 2;
  const isLeftSide = quadrant === 2 || quadrant === 3;

  const paths = (isUpper ? UPPER_PATHS : LOWER_PATHS)[pos] || UPPER_PATHS[1];
  const styles = STATUS_STYLES[statusKey] || STATUS_STYLES.higido;

  return (
    <svg
      className={className}
      viewBox="0 0 40 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <g transform={isLeftSide ? 'translate(40, 0) scale(-1, 1)' : undefined}>
        {/* Back/Palatal root (Upper Molars) */}
        {paths.backRoot && (
          <path
            d={paths.backRoot}
            className={`transition-colors duration-150 ${styles.backRoot}`}
            strokeWidth="1.4"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* Primary Root(s) */}
        <path
          d={paths.root}
          className={`transition-colors duration-150 ${styles.root}`}
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Crown */}
        <path
          d={paths.crown}
          className={`transition-colors duration-150 ${styles.crown}`}
          strokeWidth="1.6"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Subtle minimalist anatomical contour */}
        {paths.detail && (
          <path
            d={paths.detail}
            className={`transition-colors duration-150 ${styles.detail}`}
            strokeWidth="1.1"
            strokeLinecap="round"
            strokeOpacity="0.65"
          />
        )}
      </g>

      {/* Extracted / Missing indicator */}
      {statusKey === 'extracao' && (
        <g stroke="#e11d48" strokeWidth="2.4" strokeLinecap="round">
          <line x1="7" y1="10" x2="33" y2="54" />
          <line x1="33" y1="10" x2="7" y2="54" />
        </g>
      )}
    </svg>
  );
}
