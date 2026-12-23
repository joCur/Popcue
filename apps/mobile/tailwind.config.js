const plugin = require("tailwindcss/plugin");
const { fontFamilies, palettes } = require("./src/theme.ts");

function toVariables(palette) {
  return Object.fromEntries(
    Object.entries(palette).map(([name, value]) => [`--color-${name}`, value]),
  );
}

module.exports = {
  content: ["./src/**/*.{ts,tsx}", "./test/**/*.tsx"],
  presets: [require("nativewind/preset")],
  theme: {
    colors: Object.fromEntries(
      Object.keys(palettes.light).map((name) => [name, `var(--color-${name})`]),
    ),
    fontFamily: fontFamilies,
    // A weight next to a family that already has one makes Android fall back to the system font.
    fontWeight: {},
  },
  plugins: [
    plugin(({ addBase }) => {
      addBase({
        ":root": toVariables(palettes.light),
        "@media (prefers-color-scheme: dark)": { ":root": toVariables(palettes.dark) },
      });
    }),
  ],
};
