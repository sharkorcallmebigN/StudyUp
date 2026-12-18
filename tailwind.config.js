/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "rgb(var(--canvas) / <alpha-value>)",
        panel: "rgb(var(--panel) / <alpha-value>)",
        raised: "rgb(var(--raised) / <alpha-value>)",
        line: "rgb(var(--line) / <alpha-value>)",
        ink: "rgb(var(--ink) / <alpha-value>)",
        muted: "rgb(var(--muted) / <alpha-value>)",
        accent: "#FFC233",
        accentSoft: "#FFE066",
        sky: "#A855F7",
        violet: "#8B5CF6",
        violetSoft: "#C084FC",
        gold: "#FF9F1C",
        good: "#2fd68a",
        warn: "#f7b23f",
        bad: "#fb647c",
      },
      fontFamily: {
        sans: ["Inter Variable", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        glow: "0 0 0 1px rgb(255 194 51 / 0.25), 0 18px 50px -20px rgb(255 194 51 / 0.45)",
        card: "0 10px 30px -18px rgb(0 0 0 / 0.55)",
      },
      borderRadius: {
        "2xl": "1.1rem",
        "3xl": "1.5rem",
      },
      keyframes: {
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "scale-in": { from: { opacity: "0", transform: "translateY(8px) scale(0.985)" }, to: { opacity: "1", transform: "translateY(0) scale(1)" } },
        "slide-in": { from: { transform: "translateX(-100%)" }, to: { transform: "translateX(0)" } },
        "toast-in": { from: { opacity: "0", transform: "translateY(10px) scale(0.97)" }, to: { opacity: "1", transform: "translateY(0) scale(1)" } },
        "breathe": { "0%, 100%": { opacity: "0.55", transform: "scale(1)" }, "50%": { opacity: "0.9", transform: "scale(1.04)" } },
      },
      animation: {
        "fade-in": "fade-in 0.2s ease-out",
        "scale-in": "scale-in 0.22s ease-out",
        "slide-in": "slide-in 0.25s ease-out",
        "toast-in": "toast-in 0.25s ease-out",
        "breathe": "breathe 5s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
