/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        forest: {
          950: "#07261C",
          900: "#0B3D2E",
          800: "#10503D",
          700: "#16684F",
          100: "#E6F2EC",
          50: "#F2F8F5",
        },
        saffron: {
          500: "#E89D24",
          600: "#CE8410",
          100: "#FDF3DF",
          50: "#FEF9EE",
        },
        chili: {
          500: "#D94423",
          600: "#BC3618",
          100: "#FDECE7",
        },
        alabaster: "#FCFBF8",
        linen: "#F3F0E8",
        stoneborder: "#E5DFD2",
        charcoal: "#151917",
      },
      fontFamily: {
        serif: ['"Fraunces"', "Georgia", "serif"],
        sans: ['"Plus Jakarta Sans"', "Inter", "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
      boxShadow: {
        soft: "0 10px 35px -10px rgba(11, 61, 46, 0.10)",
        card: "0 4px 20px -4px rgba(21, 25, 23, 0.06)",
      },
    },
  },
  plugins: [],
};
