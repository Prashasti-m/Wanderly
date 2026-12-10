/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#087E83',
          50: '#ECF8F8',
          100: '#D1EEF0',
          200: '#A3DDE0',
          500: '#0A969C',
          600: '#087E83',
          700: '#066367',
          800: '#054C4F',
        },
        secondary: {
          DEFAULT: '#65B9D2',
          50: '#F0F9FC',
          100: '#D9F0F7',
          500: '#65B9D2',
          600: '#49A2BD',
        },
        accent: {
          DEFAULT: '#FFAA5C',
          50: '#FFF6ED',
          100: '#FFE8D2',
          500: '#FFAA5C',
          600: '#F08E35',
        },
        surface: '#F8FAFC',
        navy: {
          DEFAULT: '#172B4D',
          light: '#42526E',
          muted: '#6B778C',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 4px 20px -2px rgba(23, 43, 77, 0.06), 0 2px 6px -1px rgba(23, 43, 77, 0.04)',
        card: '0 10px 30px -5px rgba(23, 43, 77, 0.07), 0 4px 12px -2px rgba(23, 43, 77, 0.04)',
        glow: '0 12px 32px -6px rgba(8, 126, 131, 0.25)',
      },
    },
  },
  plugins: [],
};
