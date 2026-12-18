import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./context/**/*.{js,ts,jsx,tsx,mdx}",
    "./hooks/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef2ff",
          100: "#e0e7ff",
          400: "#818cf8",
          500: "#4f46e5",
          600: "#4338ca",
          700: "#3730a3",
          900: "#1e1b4b",
        },
      },
      keyframes: {
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(14px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        scaleIn: {
          "0%": { opacity: "0", transform: "scale(0.96) translateY(8px)" },
          "100%": { opacity: "1", transform: "scale(1) translateY(0)" },
        },
        slideDown: {
          "0%": { opacity: "0", transform: "translateY(-8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        floatSlow: {
          "0%, 100%": { transform: "translate3d(0, 0px, 0)" },
          "50%": { transform: "translate3d(0, -8px, 0)" },
        },
        floatReverse: {
          "0%, 100%": { transform: "translate3d(0, 0px, 0)" },
          "50%": { transform: "translate3d(0, 7px, 0)" },
        },
        shimmerSweep: {
          "0%": { transform: "translateX(-120%)" },
          "100%": { transform: "translateX(120%)" },
        },
        popBounce: {
          "0%": { transform: "scale(0.86)" },
          "55%": { transform: "scale(1.07)" },
          "100%": { transform: "scale(1)" },
        },
        gradientFlow: {
          "0%, 100%": { backgroundPosition: "0% 50%" },
          "50%": { backgroundPosition: "100% 50%" },
        },
      },
      animation: {
        "fade-up": "fadeUp 0.45s cubic-bezier(0.16, 1, 0.3, 1) both",
        "fade-in": "fadeIn 0.24s ease-out both",
        "scale-in": "scaleIn 0.26s cubic-bezier(0.16, 1, 0.3, 1) both",
        "slide-down": "slideDown 0.24s cubic-bezier(0.16, 1, 0.3, 1) both",
        "float-slow": "floatSlow 7s ease-in-out infinite",
        "float-reverse": "floatReverse 8s ease-in-out infinite",
        shimmer: "shimmerSweep 2.6s ease-in-out infinite",
        "pop-bounce": "popBounce 0.32s cubic-bezier(0.34, 1.56, 0.64, 1) both",
        "gradient-flow": "gradientFlow 10s ease infinite",
      },
    },
  },
  plugins: [],
};

export default config;
