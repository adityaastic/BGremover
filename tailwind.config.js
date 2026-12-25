/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,jsx,mdx}',
    './src/components/**/*.{js,jsx,mdx}',
    './src/app/**/*.{js,jsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        bg: '#06090F',
        'bg-card': '#0C1220',
        'bg-surface': '#111827',
        accent: '#00D4AA',
        'accent-dim': '#00B894',
        warm: '#F59E0B',
        purple: '#A78BFA',
        blue: '#60A5FA',
        coral: '#FF6B6B',
        whatsapp: '#25D366',
        'text-primary': '#F1F5F9',
        'text-secondary': '#94A3B8',
        'text-muted': '#64748B',
      },
      fontFamily: {
        display: ['var(--font-instrument-sans)', 'Instrument Sans', 'sans-serif'],
        body: ['var(--font-dm-sans)', 'DM Sans', 'sans-serif'],
        mono: ['var(--font-jetbrains-mono)', 'JetBrains Mono', 'monospace'],
      },
      maxWidth: {
        container: '1200px',
      },
      boxShadow: {
        accent: '0 0 30px rgba(0, 212, 170, 0.25)',
        'accent-lg': '0 0 42px rgba(0, 212, 170, 0.38)',
      },
    },
  },
  plugins: [],
};
