import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class", "[data-theme='dark']"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // All colors resolve through CSS variables so theme switching
        // is instant and doesn't require Tailwind variants on every node.
        bg: {
          base: "var(--color-surface-1)",
          subtle: "var(--color-surface-2)",
          muted: "var(--color-surface-3)",
        },
        fg: {
          primary: "var(--color-text-primary)",
          secondary: "var(--color-text-secondary)",
          muted: "var(--color-text-muted)",
        },
        border: {
          DEFAULT: "var(--color-border)",
          strong: "var(--color-border-strong)",
        },
        gain: {
          DEFAULT: "var(--color-gain)",
          bg: "var(--color-gain-bg)",
        },
        loss: {
          DEFAULT: "var(--color-loss)",
          bg: "var(--color-loss-bg)",
        },
        neutral: "var(--color-neutral)",
        brand: {
          DEFAULT: "var(--color-brand)",
          hover: "var(--color-brand-hover)",
        },
      },
      fontFamily: {
        ui: ["var(--font-ui)", "system-ui", "sans-serif"],
        data: ["var(--font-data)", "ui-monospace", "monospace"],
      },
      fontSize: {
        "data-sm": ["12px", { lineHeight: "16px", letterSpacing: "0" }],
        "data-md": ["13px", { lineHeight: "18px", letterSpacing: "0" }],
        "data-lg": ["15px", { lineHeight: "20px" }],
        "data-xl": ["22px", { lineHeight: "28px", letterSpacing: "-0.01em" }],
        "data-2xl": ["32px", { lineHeight: "38px", letterSpacing: "-0.02em" }],
      },
      borderRadius: {
        sm: "4px",
        md: "6px",
        lg: "10px",
      },
    },
  },
  plugins: [],
};

export default config;
