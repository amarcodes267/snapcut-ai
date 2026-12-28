import type { Config } from 'tailwindcss';
import tailwindcssAnimate from 'tailwindcss-animate';

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    container: {
      center: true,
      padding: '1.5rem',
      screens: {
        '2xl': '1360px',
      },
    },
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        neon: {
          blue: '#7C3AED',    // Logo primary electric violet (#7020F0)
          cyan: '#A855F7',    // Logo vivid purple (#A040FF)
          purple: '#C084FC',  // Logo bright orchid highlight (#C060FF)
          bg: '#070614',      // Deep obsidian-violet backdrop
          surface: '#110F24', // Elevated violet-slate card surface
          text: '#F1F5F9',
          muted: '#A1A6C2',   // Matches logo checkerboard lavender-slate (#B0B0D0)
          error: '#F87171',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Poppins', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 6px)',
        xl: 'calc(var(--radius) + 4px)',
      },
      boxShadow: {
        'neon-blue': '0 0 24px -4px rgba(124, 58, 237, 0.5)',
        'neon-cyan': '0 0 24px -4px rgba(168, 85, 247, 0.5)',
        'neon-purple': '0 0 24px -4px rgba(192, 132, 252, 0.48)',
        'neon-cta': '0 8px 32px -6px rgba(112, 32, 240, 0.5), 0 4px 20px -6px rgba(192, 96, 255, 0.4)',
        glass: '0 8px 32px 0 rgba(7, 6, 20, 0.65)',
      },
      backgroundImage: {
        'neon-gradient': 'linear-gradient(135deg, #6D28D9 0%, #9333EA 48%, #C084FC 100%)',
        'cta-gradient': 'linear-gradient(135deg, #5B21B6 0%, #7C3AED 45%, #A855F7 100%)',
        'surface-gradient': 'linear-gradient(180deg, rgba(17, 15, 36, 0.92) 0%, rgba(7, 6, 20, 0.96) 100%)',
        'grid-pattern':
          'linear-gradient(to right, rgba(176, 176, 208, 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(176, 176, 208, 0.06) 1px, transparent 1px)',
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
        'pulse-glow': {
          '0%, 100%': { opacity: '0.55' },
          '50%': { opacity: '1' },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
        'pulse-glow': 'pulse-glow 3s ease-in-out infinite',
      },
    },
  },
  plugins: [tailwindcssAnimate],
};

export default config;
