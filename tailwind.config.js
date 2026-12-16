/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`

module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        bg: token('bg'),
        surface: token('surface'),
        surface2: token('surface-2'),
        line: token('line'),
        'line-strong': token('line-strong'),
        ink: token('ink'),
        muted: token('muted'),
        accent: token('accent'),
        'accent-fg': token('accent-fg'),
        'accent-soft': token('accent-soft'),
        danger: token('danger'),
        'danger-soft': token('danger-soft'),
        warn: token('warn'),
        'warn-soft': token('warn-soft'),
        ok: token('ok'),
        'ok-soft': token('ok-soft'),
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      borderRadius: { xl: '0.75rem', '2xl': '1.125rem' },
      keyframes: {
        rise: { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        blink: { '0%, 45%': { opacity: '1' }, '50%, 95%': { opacity: '0' }, '100%': { opacity: '1' } },
        // digitação simulada só com clip-path e transform: não desloca layout (CLS zero)
        reveal: { '0%': { clipPath: 'inset(0 100% 0 0)' }, '55%, 100%': { clipPath: 'inset(0 0 0 0)' } },
        'caret-slide': { '0%': { transform: 'translateX(-100%)' }, '55%, 100%': { transform: 'translateX(0)' } },
        float: { '0%, 100%': { transform: 'translate(0, 0)' }, '50%': { transform: 'translate(6px, -4px)' } },
      },
      animation: {
        rise: 'rise 0.45s cubic-bezier(0.16,1,0.3,1) both',
        blink: 'blink 1.1s steps(1) infinite',
        reveal: 'reveal 6s steps(32, end) 0.8s infinite both',
        'caret-slide': 'caret-slide 6s steps(32, end) 0.8s infinite both',
        float: 'float 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
