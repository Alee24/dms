/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        midnight: '#071426',
        surface: '#10243D',
        primary: '#2563EB',
        cyanAccent: '#38BDF8',
        alertRed: '#EF4444',
        successGreen: '#22C55E',
        warningAmber: '#F59E0B',
      },
      borderRadius: {
        card: '12px',
      },
      fontFamily: {
        sans: ['Inter', 'Roboto', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
