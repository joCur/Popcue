const plugin = require("tailwindcss/plugin");
const { cornerRadii, fontFamilies, palettes, textSizes } = require("./src/theme.ts");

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
    // Only for texts in the font of the system. Next to a family that already has a weight, it makes
    // Android fall back to the system font.
    fontWeight: { semibold: "600" },
    fontSize: textSizes,
    borderRadius: cornerRadii,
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
