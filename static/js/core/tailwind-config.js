/* Design tokens for the Tailwind CDN build: colours, fonts, shadows. Must load right after the Tailwind script. */
tailwind.config = {
  theme: {
    extend: {
      colors: {
        m3: {
          bg: '#F8F9FA',
          surface: '#FFFFFF',
          border: '#E8EAED',
          text: '#202124',
          muted: '#5F6368',
          blue: '#1A73E8',
          blueHover: '#1765CC',
          blueSoft: '#E8F0FE',
          green: '#1E8E3E',
          greenSoft: '#E6F4EA',
          amber: '#F9AB00',
          amberText: '#B06000',
          amberSoft: '#FEF7E0',
          red: '#D93025',
          redSoft: '#FCE8E6',
              purple: '#9334E6',
        },
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', '"Google Sans"', 'Inter', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        'm3-sm': '0 1px 2px rgba(60, 64, 67, 0.08), 0 1px 3px 1px rgba(60, 64, 67, 0.04)',
        'm3-md': '0 2px 6px rgba(60, 64, 67, 0.10), 0 6px 16px rgba(60, 64, 67, 0.06)',
        'm3-lg': '0 10px 30px rgba(60, 64, 67, 0.16)',
      },
    },
  },
};
