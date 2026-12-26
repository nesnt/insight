/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        serif: ["Georgia", "Cambria", '"Times New Roman"', "serif"],
        sans: ['"Segoe UI"', "system-ui", "-apple-system", "sans-serif"],
        mono: ['"Cascadia Mono"', "Consolas", '"Courier New"', "monospace"],
      },
      colors: {
        canvas: "var(--bg-canvas)",
        surface: "var(--bg-surface)",
        subtle: "var(--bg-subtle)",
        ink: {
          DEFAULT: "var(--text-primary)",
          muted: "var(--text-secondary)",
        },
        line: {
          DEFAULT: "var(--border-control)",
          soft: "var(--border-subtle)",
        },
        accent: {
          DEFAULT: "var(--accent-bg)",
          fg: "var(--accent-fg)",
          hover: "var(--accent-hover)",
        },
        focus: {
          ink: "var(--focus-ink)",
          bg: "var(--focus-bg)",
          border: "var(--focus-border)",
        },
        drift: {
          ink: "var(--drift-ink)",
          bg: "var(--drift-bg)",
          border: "var(--drift-border)",
        },
      },
      borderRadius: {
        control: "6px",
        panel: "10px",
        float: "14px",
      },
    },
  },
  plugins: [],
};
