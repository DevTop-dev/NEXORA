import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#050506",
          900: "#08080a",
          850: "#0c0c0e",
          800: "#111114",
          700: "#18181c",
          600: "#222227",
          500: "#2e2e34",
        },
        fg: { DEFAULT: "#ededee", dim: "#a1a1a8", mute: "#6b6b73", faint: "#47474e" },
        pos: "#6fcf9f",
        neg: "#ef7f8a",
        warn: "#e6b768",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
        serif: ["var(--font-serif)", "ui-serif", "Georgia", "serif"],
      },
      letterSpacing: { tightest: "-0.045em", tighter2: "-0.03em" },
      borderColor: { DEFAULT: "rgba(255,255,255,0.08)" },
      boxShadow: {
        glow: "0 0 0 1px rgba(255,255,255,0.08), 0 24px 80px -24px rgba(255,255,255,0.12)",
        lift: "0 1px 0 rgba(255,255,255,0.06) inset, 0 12px 32px -12px rgba(0,0,0,0.8)",
      },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
        floaty: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-8px)" } },
        beam: { "0%": { transform: "translateX(-30%) rotate(-12deg)", opacity: "0" }, "50%": { opacity: "1" }, "100%": { transform: "translateX(30%) rotate(-12deg)", opacity: "0" } },
        pulseDot: { "0%": { boxShadow: "0 0 0 0 rgba(111,207,159,0.5)" }, "100%": { boxShadow: "0 0 0 8px rgba(111,207,159,0)" } },
        marquee: { "0%": { transform: "translateX(0)" }, "100%": { transform: "translateX(-50%)" } },
        spin: { to: { transform: "rotate(360deg)" } },
      },
      animation: {
        shimmer: "shimmer 1.6s infinite",
        floaty: "floaty 7s ease-in-out infinite",
        beam: "beam 9s ease-in-out infinite",
        pulseDot: "pulseDot 1.8s ease-out infinite",
        marquee: "marquee 38s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
