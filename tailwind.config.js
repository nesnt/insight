/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        pixel: ['"Silkscreen"', '"Pixelify Sans"', "ui-monospace", "monospace"],
        display: ['"Pixelify Sans"', '"DM Sans"', "ui-sans-serif", "system-ui", "sans-serif"],
        sans: ['"DM Sans"', "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      spacing: {
        4.5: "1.125rem",
      },
      boxShadow: {
        xs: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
        pixel: "2px 2px 0 0 var(--pixel-shadow)",
        "pixel-sm": "1px 1px 0 0 var(--pixel-shadow)",
      },
      backdropBlur: {
        xs: "2px",
      },
    },
  },
  plugins: [],
};
