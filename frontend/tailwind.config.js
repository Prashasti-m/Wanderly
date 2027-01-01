/** @type {import('tailwindcss').Config} */

/*
 * Wanderly design tokens. The palette is the original one (navy, blue, sky, pale, teal);
 * the numbered scales below are tints of those same hues, so stock Tailwind class names
 * such as bg-amber-50 stay on brand.
 */
const blueScale = {
  50: '#EDF4FB',
  100: '#DCEEFF',
  200: '#B9D8F5',
  300: '#78B8ED',
  400: '#5A9CDA',
  500: '#397FC5',
  600: '#3072B5',
  700: '#255C95',
  800: '#123B63',
  900: '#172B45',
  950: '#0F2138',
};

export default {
  // Touch screens fake a hover on tap and leave it on, so hover styles are for a mouse only.
  future: { hoverOnlyWhenSupported: true },
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontSize: { xs: ['0.875rem', { lineHeight: '1.25rem' }] },
      colors: {
        ink: '#172B45',
        navy: '#123B63',
        blue: { ...blueScale, DEFAULT: '#397FC5' },
        // The brand blue, one step deeper, so white labels and small text pass AA contrast.
        action: '#3072B5',
        sky: { ...blueScale, DEFAULT: '#78B8ED' },
        indigo: blueScale,
        violet: blueScale,
        pale: '#DCEEFF',
        wash: '#EDF4FB',
        paper: '#F5F9FE',
        line: '#DCE7F2',
        muted: '#4b5d74',
        teal: { DEFAULT: '#087E8B', 50: '#E8F4F5', 100: '#CDE7E9', 200: '#9DD0D5', 700: '#066470' },
        success: '#16866A',
        warning: '#E6A23C',
        error: '#DC5252',
        slate: {
          50: '#F5F9FE',
          100: '#EDF4FB',
          200: '#DCE7F2',
          300: '#C5D6E6',
          400: '#8398AE',
          500: '#4b5d74',
          600: '#475A70',
          700: '#172B45',
          800: '#172B45',
          900: '#172B45',
        },
        emerald: {
          50: '#EAF5F1',
          100: '#D3EAE2',
          200: '#A9D5C6',
          300: '#74BBA5',
          400: '#3E9F83',
          500: '#16866A',
          600: '#137459',
          700: '#10624D',
          800: '#0D5040',
          900: '#0A3E32',
        },
        amber: {
          50: '#FCF6EB',
          100: '#F8EBD3',
          200: '#F0D7AB',
          300: '#EBBF77',
          400: '#E6A23C',
          500: '#CC8824',
          600: '#A2690F',
          700: '#82530B',
          800: '#6B450B',
          900: '#54370B',
          950: '#3D2808',
        },
        rose: {
          50: '#FCF1F1',
          100: '#F8E0E0',
          200: '#F0C3C3',
          300: '#E79A9A',
          400: '#E17676',
          500: '#DC5252',
          600: '#C23B3B',
          700: '#A23030',
          800: '#842828',
          900: '#672020',
        },
      },
      fontFamily: {
        sans: ['Archivo', 'Helvetica Neue', 'Arial', 'sans-serif'],
        display: ['Archivo', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
      borderRadius: {
        DEFAULT: '10px',
      },
      boxShadow: {
        // Three heights: resting cards, things that float over photographs, and overlays.
        card: '0 1px 2px rgba(18, 59, 99, 0.05), 0 18px 40px -22px rgba(18, 59, 99, 0.28)',
        float: '0 2px 6px rgba(15, 33, 56, 0.1), 0 26px 56px -18px rgba(15, 33, 56, 0.42)',
        overlay: '0 24px 48px -16px rgba(18, 59, 99, 0.28), 0 0 0 1px rgba(18, 59, 99, 0.08)',
      },
      maxWidth: {
        page: '84rem',
      },
      transitionTimingFunction: {
        DEFAULT: 'cubic-bezier(0.23, 1, 0.32, 1)',
        out: 'cubic-bezier(0.23, 1, 0.32, 1)',
        'in-out': 'cubic-bezier(0.77, 0, 0.175, 1)',
        drawer: 'cubic-bezier(0.32, 0.72, 0, 1)',
      },
    },
  },
  plugins: [],
};
