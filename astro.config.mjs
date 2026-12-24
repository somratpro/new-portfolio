import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, fontProviders } from "astro/config";
import sharp from "sharp";
import config from "./src/config/config.json";
import theme from "./src/config/theme.json";

// Parse the Google Fonts axis syntax used in theme.json, for example
// "Anybody:wdth,wght@50..150,100..900" or "Inter:wght@400;600"
function parseFontString(fontStr) {
  const [name, spec = ""] = fontStr.split(":");
  const [axisNames = "", axisValues = ""] = spec.split("@");
  const axes = axisNames.split(",");
  const values = axisValues.split(",");
  let weights = [400];
  const variableAxis = {};

  axes.forEach((axis, i) => {
    if (!values[i]) return;
    const range = values[i].split("..");
    if (axis === "wght") {
      weights =
        range.length === 2
          ? [range.join(" ")]
          : values[i].split(";").map((w) => parseInt(w, 10));
    } else if (range.length === 2) {
      variableAxis[axis] = [range];
    }
  });

  return { name: name.replace(/\+/g, " "), weights, variableAxis };
}

// Build fonts configuration from theme.json
const fontsConfig = Object.entries(theme.fonts.font_family)
  .filter(([key]) => !key.includes("_type")) // Filter out type entries
  .map(([key, fontStr]) => {
    const { name, weights, variableAxis } = parseFontString(fontStr);
    const fallback = theme.fonts.font_family[`${key}_type`] || "sans-serif";

    return {
      name,
      cssVariable: `--font-${key}`,
      provider: fontProviders.google(),
      weights,
      styles: ["normal"],
      display: "swap",
      fallbacks: [fallback],
      ...(Object.keys(variableAxis).length && {
        options: { experimental: { variableAxis } },
      }),
    };
  });

// https://astro.build/config
export default defineConfig({
  site: config.site.base_url ? config.site.base_url : "http://examplesite.com",
  base: config.site.base_path ? config.site.base_path : "/",
  trailingSlash: config.site.trailing_slash ? "always" : "never",
  image: { service: sharp() },
  vite: { plugins: [tailwindcss()] },
  fonts: fontsConfig,
  integrations: [react(), sitemap()],
});
