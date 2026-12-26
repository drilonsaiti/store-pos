import type {Config} from 'tailwindcss';

const config: Config = {
    darkMode: ['class'],
    content: ['./src/**/*.{ts,tsx}'],
    theme: {
        container: {center: true, padding: '1rem', screens: {'2xl': '1400px'}},
        extend: {
            fontFamily: {
                sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
                price: ['var(--font-price)', 'system-ui', 'sans-serif'],
            },
            // The two smallest sizes are a little larger than Tailwind's: a
            // register is read at arm's length.
            fontSize: {
                xs: ['0.8125rem', {lineHeight: '1.125rem'}],
                sm: ['0.90625rem', {lineHeight: '1.3125rem'}],
            },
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
                muted: {
                    DEFAULT: 'hsl(var(--muted))',
                    foreground: 'hsl(var(--muted-foreground))',
                },
                accent: {
                    DEFAULT: 'hsl(var(--accent))',
                    foreground: 'hsl(var(--accent-foreground))',
                },
                destructive: {
                    DEFAULT: 'hsl(var(--destructive))',
                    foreground: 'hsl(var(--destructive-foreground))',
                },
                success: {
                    DEFAULT: 'hsl(var(--success))',
                    foreground: 'hsl(var(--success-foreground))',
                },
                warning: {
                    DEFAULT: 'hsl(var(--warning))',
                    foreground: 'hsl(var(--warning-foreground))',
                },
                card: {
                    DEFAULT: 'hsl(var(--card))',
                    foreground: 'hsl(var(--card-foreground))',
                },
                tag: {
                    DEFAULT: 'hsl(var(--tag))',
                    foreground: 'hsl(var(--tag-foreground))',
                },
                chart: 'hsl(var(--chart))',
                popover: {
                    DEFAULT: 'hsl(var(--popover))',
                    foreground: 'hsl(var(--popover-foreground))',
                },
            },
            borderRadius: {
                lg: 'var(--radius)',
                md: 'calc(var(--radius) - 3px)',
                sm: 'calc(var(--radius) - 5px)',
            },
            keyframes: {
                'scan-line': {
                    '0%': {top: '0%'},
                    '50%': {top: 'calc(100% - 2px)'},
                    '100%': {top: '0%'},
                },
            },
            animation: {
                'scan-line': 'scan-line 3.5s ease-in-out infinite',
            },
        },
    },
    plugins: [require('tailwindcss-animate')],
};

export default config;
