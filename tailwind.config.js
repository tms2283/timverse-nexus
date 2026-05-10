/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      // ────────────────────────────────────────────────────────────────
      // SEMANTIC COLOR TOKENS — see docs/design-system.md §1
      //
      // Pattern: token + token-dark sibling. Use as:
      //   bg-surface dark:bg-surface-dark
      //   text-text-body dark:text-text-body-dark
      //
      // To re-skin the entire app, edit this section.
      // ────────────────────────────────────────────────────────────────
      colors: {
        // Surfaces
        app:           "#FFFFFF",
        "app-dark":    "#0B0E14",
        surface:       "#FFFFFF",
        "surface-dark":"#0F1419",
        "surface-2":      "#F8FAFC",
        "surface-2-dark": "#161B22",
        hover:         "#F1F5F9",
        "hover-dark":  "#161B22",
        active:        "#EFF6FF",
        "active-dark": "rgba(30, 58, 138, 0.30)",

        // Borders
        "border-subtle":       "#E2E8F0",
        "border-subtle-dark":  "#21262D",
        "border-default":      "#CBD5E1",
        "border-default-dark": "#30363D",

        // Text
        "text-strong":      "#0F172A",
        "text-strong-dark": "#F0F6FC",
        "text-body":        "#334155",
        "text-body-dark":   "#C9D1D9",
        "text-muted":       "#64748B",
        "text-muted-dark":  "#6E7681",
        "text-faint":       "#94A3B8",
        "text-faint-dark":  "#484F58",

        // Accents
        accent:        "#2563EB",
        "accent-dark": "#3B82F6",
        "accent-scenario": "#14B8A6",

        // Status (same in both modes — semantic colors stay constant)
        "status-ok":       "#10B981",
        "status-warn":     "#F59E0B",
        "status-error":    "#EF4444",
        "status-disabled": "#94A3B8",
      },

      // ────────────────────────────────────────────────────────────────
      // TYPOGRAPHY — see §3
      // ────────────────────────────────────────────────────────────────
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "Consolas", "monospace"],
      },
      fontSize: {
        tiny:    ["11px", { lineHeight: "1.3", fontWeight: "500" }],
        small:   ["12px", { lineHeight: "1.4" }],
        body:    ["13px", { lineHeight: "1.5" }],
        h3:      ["13px", { lineHeight: "1.4", fontWeight: "600" }],
        h2:      ["15px", { lineHeight: "1.35", fontWeight: "600" }],
        h1:      ["18px", { lineHeight: "1.3", fontWeight: "600" }],
        display: ["24px", { lineHeight: "1.2", fontWeight: "700" }],
      },

      // ────────────────────────────────────────────────────────────────
      // MOTION — see §4
      // ────────────────────────────────────────────────────────────────
      transitionDuration: {
        instant: "80ms",
        // 150ms / 200ms / 300ms are Tailwind defaults; documented for clarity
      },
      transitionTimingFunction: {
        out: "cubic-bezier(0.16, 1, 0.3, 1)",
      },
    },
  },
  plugins: [require("@tailwindcss/typography")],
};
