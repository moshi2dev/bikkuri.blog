import { definePreset } from "@primeuix/themes";
import Aura from "@primeuix/themes/aura";
import type { PrimeVueConfiguration } from "primevue/config";

const overlay = { borderRadius: "var(--radius-surface)", shadow: "var(--elevation-popover)" };
const preset = definePreset(Aura, {
  semantic: {
    overlay: { select: overlay, popover: overlay, modal: overlay },
    formField: { borderRadius: "var(--radius-control)" },
    colorScheme: {
      light: {
        surface: {
          0: "#ffffff",
          50: "#f7f6f8",
          100: "#f3eff4",
          200: "#ebe5ee",
          300: "#dedade",
          600: "#695f6c",
          900: "#222125",
        },
        primary: {
          color: "var(--ink)",
          hoverColor: "var(--primary-hover)",
          activeColor: "var(--ink)",
        },
        highlight: { background: "var(--surface-active)", color: "var(--accent)" },
        text: { color: "var(--ink)", mutedColor: "var(--ink-muted)" },
      },
    },
  },
});

export const ui = {
  theme: { preset, options: { darkModeSelector: false, cssLayer: { name: "primevue" } } },
} satisfies PrimeVueConfiguration;
