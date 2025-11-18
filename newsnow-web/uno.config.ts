import { defineConfig, presetIcons, presetWind3, transformerDirectives, transformerVariantGroup } from "unocss"
import { hex2rgba } from "@unocss/rule-utils"

export default defineConfig({
  mergeSelectors: false,
  transformers: [transformerDirectives(), transformerVariantGroup()],
  presets: [
    presetWind3(),
    presetIcons({
      scale: 1.2,
    }),
  ],
  rules: [
    [/^sprinkle-(.+)$/, ([, d], { theme }) => {
      // @ts-expect-error >_<
      const hex = theme.colors?.[d]?.[400] as string | undefined
      if (hex) {
        return {
          "background-image": `radial-gradient(ellipse 80% 80% at 50% -30%,
         rgba(${hex2rgba(hex)?.join(", ")}, 0.3), rgba(255, 255, 255, 0));`,
        }
      }
    }],
    [
      "font-brand",
      {
        "font-family": `"Baloo 2", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas,
    "Liberation Mono", "Courier New", monospace; `,
      },
    ],
  ],
  shortcuts: {
    "color-base": "color-neutral-800 dark:color-neutral-300",
    "bg-base": "bg-zinc-200 dark:bg-dark-600",
    "btn": "op50 hover:op85 cursor-pointer transition-all",
    "text-base": "color-base",
  },
  safelist: [
    "bg-orange", "color-orange", "border-orange", "sprinkle-orange",
    "bg-red", "color-red", "border-red", "sprinkle-red",
    "bg-blue", "color-blue", "border-blue", "sprinkle-blue",
    "bg-green", "color-green", "border-green", "sprinkle-green",
    "bg-purple", "color-purple", "border-purple", "sprinkle-purple", "bg-purple-500", "color-purple-500",
    ...["red", "orange", "blue", "green", "purple", "gray"].map(k =>
      `bg-${k}-500 color-${k}-500 dark:bg-${k} dark:color-${k}`.split(/\s+/)).flat(),
  ],
  extendTheme: (theme) => {
    // @ts-expect-error >_<
    theme.colors.primary = theme.colors.red
    return theme
  },
})
