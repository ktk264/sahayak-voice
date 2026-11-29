/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        civic: {
          bg: "#FAF9F6",
          navy: "#0F2942",
          navySoft: "#1A3B5C",
          amber: "#D97706",
          amberDark: "#B45309",
          emerald: "#047857",
        },
      },
      keyframes: {
        micPulse: {
          "0%, 100%": { transform: "scale(1)", boxShadow: "0 0 0 0 rgba(217, 119, 6, 0.45)" },
          "50%": { transform: "scale(1.04)", boxShadow: "0 0 0 18px rgba(217, 119, 6, 0)" },
        },
      },
      animation: {
        "mic-pulse": "micPulse 2s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
