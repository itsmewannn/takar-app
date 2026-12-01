import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      scale: {
        "102": "1.02",
      },
      colors: {
        canvas: "var(--color-canvas)",
        surface: "var(--color-surface)",
        subtle: "var(--color-subtle)",
        hairline: "var(--color-hairline)",
        frame: "var(--color-frame)",
        ink: {
          DEFAULT: "var(--color-ink)",
          secondary: "var(--color-ink-secondary)",
          onCard: "#111111",
        },
        bento: {
          lavender: "#B8A4FF",
          yellow: "#FFC145",
          blue: "#93C5FD",
          pink: "#FF85B3",
          mint: "#6EE7B7",
        },
        emeraldBrand: {
          DEFAULT: "#B8A4FF",
          hover: "#A58DFB",
          soft: "#F1ECFF",
        },
        charcoal: {
          DEFAULT: "#111111",
          hover: "#232329",
        },
        terracotta: {
          DEFAULT: "#E05A3A",
          hover: "#C94B2D",
          soft: "#FFF0EC",
        },
        protein: "#B8A4FF",
        carbs: {
          DEFAULT: "#D97706",
          soft: "#FEF3C7",
        },
        fat: {
          DEFAULT: "#3B82F6",
          soft: "#EFF6FF",
        },
        warning: {
          DEFAULT: "#B45309",
          bg: "#FEF3C7",
        },
        viewfinder: "#0B0B0F",
      },
      boxShadow: {
        soft: "0 10px 30px rgb(0 0 0 / 0.05)",
        bento: "0 12px 32px rgb(17 17 17 / 0.06)",
        float: "0 16px 40px rgb(0 0 0 / 0.16)",
        sheet: "0 -8px 30px rgb(0 0 0 / 0.06)",
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans Variable"',
          '"Plus Jakarta Sans"',
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
        mono: [
          '"JetBrains Mono Variable"',
          '"JetBrains Mono"',
          "ui-monospace",
          "SFMono-Regular",
          "monospace",
        ],
      },
    },
  },
  plugins: [],
};

export default config;
