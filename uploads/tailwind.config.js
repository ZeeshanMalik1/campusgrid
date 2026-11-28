/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['Manrope', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: { DEFAULT: '#12302F', soft: '#4B6362', faint: '#8A9C9B' },
        paper: { DEFAULT: '#F2F5F4', raised: '#FFFFFF', line: '#DCE4E2' },
        spruce: { DEFAULT: '#0F4C4A', dark: '#0A3836', tint: '#E1EFEC' },
        busy: { DEFAULT: '#C8412F', tint: '#FBE7E3' },
        free: { DEFAULT: '#1F8A5B', tint: '#DDF2E8' },
        hold: { DEFAULT: '#B7790F', tint: '#FBEFD2' },
      },
    },
  },
  plugins: [],
};
