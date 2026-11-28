/** @type {import('tailwindcss').Config} */
const rgb = (v) => `rgb(var(${v}) / <alpha-value>)`;

module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        display: ['var(--font-display)', '"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['var(--font-sans)', 'Manrope', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: { DEFAULT: rgb('--ink'), soft: rgb('--ink-soft'), faint: rgb('--ink-faint') },
        paper: { DEFAULT: rgb('--bg'), raised: rgb('--surface'), sunken: rgb('--surface-2'), line: rgb('--line'), strong: rgb('--line-strong') },
        spruce: { DEFAULT: rgb('--brand'), dark: rgb('--brand-dark'), tint: rgb('--brand-tint'), ink: rgb('--brand-ink') },
        busy: { DEFAULT: rgb('--busy'), tint: rgb('--busy-tint'), ink: rgb('--busy-ink') },
        free: { DEFAULT: rgb('--free'), tint: rgb('--free-tint'), ink: rgb('--free-ink') },
        hold: { DEFAULT: rgb('--hold'), tint: rgb('--hold-tint'), ink: rgb('--hold-ink') },
        info: { DEFAULT: rgb('--info'), tint: rgb('--info-tint'), ink: rgb('--info-ink') },
      },
      boxShadow: {
        card: '0 1px 2px rgb(var(--shadow) / 0.05), 0 1px 3px rgb(var(--shadow) / 0.06)',
        pop: '0 10px 30px -12px rgb(var(--shadow) / 0.35), 0 4px 10px -6px rgb(var(--shadow) / 0.2)',
        lift: '0 12px 34px -14px rgb(var(--shadow) / 0.45)',
      },
      borderRadius: { xl: '0.875rem', '2xl': '1.125rem' },
      keyframes: {
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        'slide-up': { from: { opacity: 0, transform: 'translateY(6px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
        'slide-right': { from: { opacity: 0, transform: 'translateX(16px)' }, to: { opacity: 1, transform: 'translateX(0)' } },
        'pulse-ring': { '0%': { transform: 'scale(.9)', opacity: '.7' }, '70%': { transform: 'scale(1.6)', opacity: '0' }, '100%': { opacity: '0' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: {
        'fade-in': 'fade-in .18s ease-out',
        'slide-up': 'slide-up .22s cubic-bezier(.2,.8,.2,1)',
        'slide-right': 'slide-right .22s cubic-bezier(.2,.8,.2,1)',
        'pulse-ring': 'pulse-ring 2s cubic-bezier(.2,.8,.2,1) infinite',
      },
    },
  },
  plugins: [],
};
