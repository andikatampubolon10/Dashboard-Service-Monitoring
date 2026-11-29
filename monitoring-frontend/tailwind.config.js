/** @type {import('tailwindcss').Config} */

// Warm neutral ramp (replaces the cold blue-grey `slate`). Every existing
// `slate-*`, `gray-*` and `zinc-*` class in the app picks this up, so light
// and dark mode both shift to the warm palette without touching each page.
const warm = {
  50: '#F7F5F2',
  100: '#F0EDE8',
  200: '#E7E2DA',
  300: '#D6CFC5',
  400: '#A9A196',
  500: '#7E776C',
  600: '#5F594F',
  700: '#47423A',
  800: '#2F2B26',
  900: '#211E1A',
  950: '#171513',
};

// Single brand accent. `cyan` and `brand` were used as the accent before,
// so they map here too — one accent colour across the whole UI.
const accent = {
  50: '#FFF4ED',
  100: '#FFE6D5',
  200: '#FECBAA',
  300: '#FDA774',
  400: '#F9793C',
  500: '#F05A1A',
  600: '#E04E12',
  700: '#B93B10',
  800: '#933115',
  900: '#772B14',
  950: '#401208',
};

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        slate: warm,
        gray: warm,
        zinc: warm,
        neutral: warm,
        cyan: accent,
        brand: accent,
        orange: accent,
        // Semantic surface tokens (see index.css for the CSS variables)
        canvas: 'rgb(var(--canvas) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        line: 'rgb(var(--line) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        // `font-mono` was used for ordinary UI text (labels, buttons, numbers).
        // It now renders in the UI font with tabular digits (see index.css).
        // Real code, logs and commands use `font-code` / <pre> / <code>.
        mono: ['"Plus Jakarta Sans Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        code: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', '"Liberation Mono"', 'monospace'],
      },
      fontWeight: {
        // Plus Jakarta tops out at 800; 900 looked shouty everywhere.
        black: '800',
      },
      borderRadius: {
        '2xl': '1.125rem',
        '3xl': '1.5rem',
      },
      boxShadow: {
        card: '0 1px 2px rgb(33 30 26 / 0.04)',
        pop: '0 12px 32px -12px rgb(33 30 26 / 0.18)',
      },
    },
  },
  plugins: [],
};
