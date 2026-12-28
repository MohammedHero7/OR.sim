/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      // Clinical theme. Light surfaces for everything a person reads or
      // charts on; `screen` and the channel colours are for the patient
      // monitor only. Red and yellow are reserved for alarms and warnings.
      colors: {
        canvas: '#ECF1F3',
        surface: '#FFFFFF',
        sunken: '#F3F7F8',
        line: { DEFAULT: '#D3DEE2', strong: '#AFC0C7' },
        ink: { DEFAULT: '#10262F', 2: '#3B535E', 3: '#566C77' },
        accent: { DEFAULT: '#0A6C7D', dark: '#07525F', soft: '#E0F0F2' },
        info: { DEFAULT: '#1D5FA8', soft: '#E6EFF9' },
        ok: { DEFAULT: '#17794A', soft: '#E3F3EA' },
        warn: { DEFAULT: '#8A5800', soft: '#FFF4D6' },
        danger: { DEFAULT: '#BE1E2D', dark: '#94121F', soft: '#FDECEE' },
        neuro: { DEFAULT: '#6B46C1', soft: '#F0EBFB' },
        screen: { DEFAULT: '#05090B', panel: '#0E161A', line: '#22313A', text: '#D5E0E4', dim: '#8FA3AC' },
        ecg: '#3DF07B',
        pleth: '#35D5F5',
        capno: '#FFE14D',
        art: '#FF6B6B',
        alarm: { high: '#E5202F', medium: '#FFD21F' },
      },
    },
  },
  plugins: [],
};
