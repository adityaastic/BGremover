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
        bg: '#FFFFFF',
        'bg-subtle': '#F7F8FA',
        'bg-card': '#FFFFFF',
        'bg-surface': '#F2F4F7',
        accent: '#0284C7',
        'accent-hover': '#0369A1',
        'accent-dim': '#0369A1',
        'accent-soft': '#EFF8FF',
        coral: '#DC2626',
        blue: '#0284C7',
        'text-primary': '#0B0D12',
        'text-secondary': '#4B5563',
        'text-muted': '#6B7280',
        border: '#E5E7EB',
      },
      fontFamily: {
        display: ['var(--font-instrument-sans)', 'Instrument Sans', 'sans-serif'],
        body: ['var(--font-dm-sans)', 'DM Sans', 'sans-serif'],
        mono: ['var(--font-jetbrains-mono)', 'JetBrains Mono', 'monospace'],
      },
      maxWidth: {
        container: '1200px',
      },
    },
  },
  plugins: [],
};
