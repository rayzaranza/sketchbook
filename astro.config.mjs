// @ts-check
import { defineConfig, fontProviders } from "astro/config";

export default defineConfig({
  fonts: [
    {
      provider: fontProviders.local(),
      name: "Nippo-Variable",
      cssVariable: "--font-family-default",
      options: {
        variants: [
          {
            src: ["src/assets/fonts/Nippo-Variable.woff2"],
            weight: "100 900",
            style: "normal",
          },
        ],
      },
    },
  ],
  server: {
    port: 4444,
  },
  devToolbar: {
    enabled: false,
  },
});
