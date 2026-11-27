/** @type {import('tailwindcss').Config} */

const withMT = require("@material-tailwind/react/utils/withMT");

module.exports = withMT({
  // Dark mode follows a class, not the operating system. The preference is a
  // choice the user makes in User Settings and that choice has to win — with
  // the default ("media") a page could only ever be as dark as the OS already
  // was, and the toggle would appear to do nothing on a machine set to light.
  darkMode: "class",
  content: ["./src/**/*.{html,js,jsx}", "./public/index.html"],
  theme: {
    extend: {
      colors: {
        // Green is the theme colour, not a fixed hue. Every green-* utility
        // reads the shade the Super Admin's theme publishes on the document
        // root (see applyThemeColor in src/themeColors.js), so one setting
        // recolours the whole app. An RGB triplet rather than a hex so the
        // opacity modifier (bg-green-900/40) keeps working.
        green: Object.fromEntries(
          ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900"].map((shade) => [
            shade,
            `rgb(var(--theme-${shade}-rgb) / <alpha-value>)`,
          ]),
        ),
      },
    },
  },
  plugins: [],
});

