import { definePreset } from "@primeuix/themes";
import Aura from "@primeuix/themes/aura";

export const borderless = {
  borderColor: "transparent",
  hoverBorderColor: "transparent",
  focusBorderColor: "transparent",
  shadow: "none",
};

export const composerField = { root: { ...borderless, background: "transparent" } };

export const controlRadius = "{border.radius.lg}";

export const preset = definePreset(Aura, {
  primitive: { borderRadius: { lg: "1rem" } },
  semantic: {
    colorScheme: {
      light: {
        surface: {
          50: "#f7f6f8",
          100: "#f3eff4",
          200: "#ebe5ee",
          300: "#dedade",
          600: "#695f6c",
          700: "#39353e",
          800: "#302c34",
          900: "#222125",
        },
        text: { color: "{surface.900}" },
        primary: {
          color: "{surface.900}",
          hoverColor: "{surface.700}",
          activeColor: "{surface.800}",
        },
        highlight: {
          background: "{surface.200}",
          color: "#8b2c59",
          focusBackground: "{surface.300}",
          focusColor: "#8b2c59",
        },
      },
    },
    overlay: {
      select: { borderRadius: controlRadius },
      modal: { borderRadius: controlRadius },
      popover: { borderRadius: controlRadius },
    },
  },
  components: {
    card: {
      root: {
        borderRadius: controlRadius,
        shadow: "0 0 0 1px #e9e5eb, 0 2px 5px #29242d0a, 0 14px 34px #29242d12",
      },
      body: { padding: "clamp(0.65rem, 2vw, 0.9rem)" },
    },
    button: { root: { borderRadius: controlRadius, iconOnlyWidth: "2.75rem" } },
  },
});

export const primeVueOptions = {
  theme: { preset, options: { darkModeSelector: false as const, cssLayer: { name: "primevue" } } },
};
