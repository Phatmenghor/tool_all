import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  // Tests are excluded: class strings assembled in assertions would become broken CSS.
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}", "!./src/**/*.test.{ts,tsx}", "!./src/**/__tests__/**"],
  theme: {
    extend: {
      // Keep h-10 tied to the default control height for existing callers.
      height: {
        10: "var(--control-md)",
      },
      fontSize: {
        xs: ["0.8125rem", "var(--line-ui)"],
        sm: ["0.9375rem", "var(--line-ui)"],
        base: ["1rem", "var(--line-ui)"],
      },
      colors: {
        brand: {
          50: "#EEF2FF",
          100: "#E0E7FF",
          200: "#C7D2FE",
          300: "#A5B4FC",
          400: "#818CF8",
          500: "#4F46E5", // main
          600: "#4338CA", // darker
          700: "#3730A3",
          800: "#312E81",
          900: "#1E1B4B",
          950: "#0F0D2E",
          main: "#4F46E5",
          darker: "#4338CA",
          lighter: "#818CF8",
          subtle: "#C7D2FE",
        },

        status: {
          error: {
            50: "#FEF2F2",
            100: "#FEE2E2",
            200: "#FECACA",
            300: "#FCA5A5",
            400: "#F87171",
            500: "#D02E2E",
            600: "#DC2626",
            700: "#B91C1C",
            800: "#991B1B",
            900: "#7F1D1D",
            DEFAULT: "#D02E2E",
          },
          warning: {
            50: "#FFFBEB",
            100: "#FEF3C7",
            200: "#FDE68A",
            300: "#FCD34D",
            400: "#FBBF24",
            500: "#D09F2E", // main warning
            600: "#D97706",
            700: "#B45309",
            800: "#92400E",
            900: "#78350F",
            DEFAULT: "#D09F2E",
          },
          info: {
            50: "#EFF6FF",
            100: "#DBEAFE",
            200: "#BFDBFE",
            300: "#93C5FD",
            400: "#60A5FA",
            500: "#2E74D0", // main info
            600: "#2563EB",
            700: "#1D4ED8",
            800: "#1E40AF",
            900: "#1E3A8A",
            DEFAULT: "#2E74D0",
          },
          success: {
            50: "#F0FDF4",
            100: "#DCFCE7",
            200: "#BBF7D0",
            300: "#86EFAC",
            400: "#4ADE80",
            500: "#2ED041", // main success
            600: "#16A34A",
            700: "#15803D",
            800: "#166534",
            900: "#14532D",
            DEFAULT: "#2ED041",
          },
        },

        //  neutral colors
        neutral: {
          50: "#FAFAFA",
          100: "#F5F5F5",
          200: "#EAEAEA",
          300: "#D4D4D4",
          400: "#A3A3A3",
          500: "#878787",
          600: "#656565",
          700: "#525252",
          800: "#404040",
          900: "#242424",
          950: "#171717",
          "dark-1": "#242424",
          "dark-2": "#656565",
          "dark-3": "#878787",
          "dark-4": "#D4D4D4",
          "light-1": "#EAEAEA",
          "light-2": "#F1F1F1",
          "light-3": "#FFFFFF",
        },

        // Enhanced gray scale
        gray: {
          50: "hsl(var(--gray-50) / <alpha-value>)",
          100: "hsl(var(--gray-100) / <alpha-value>)",
          200: "hsl(var(--gray-200) / <alpha-value>)",
          300: "hsl(var(--gray-300) / <alpha-value>)",
          400: "hsl(var(--gray-400) / <alpha-value>)",
          500: "hsl(var(--gray-500) / <alpha-value>)",
          600: "hsl(var(--gray-600) / <alpha-value>)",
          700: "hsl(var(--gray-700) / <alpha-value>)",
          800: "hsl(var(--gray-800) / <alpha-value>)",
          900: "hsl(var(--gray-900) / <alpha-value>)",
        },

        // Enhanced primary scale
        primary: {
          50: "hsl(var(--primary-50) / <alpha-value>)",
          100: "hsl(var(--primary-100) / <alpha-value>)",
          200: "hsl(var(--primary-200) / <alpha-value>)",
          300: "hsl(var(--primary-300) / <alpha-value>)",
          400: "hsl(var(--primary-400) / <alpha-value>)",
          500: "hsl(var(--primary-500) / <alpha-value>)",
          600: "hsl(var(--primary-600) / <alpha-value>)",
          700: "hsl(var(--primary-700) / <alpha-value>)",
          800: "hsl(var(--primary-800) / <alpha-value>)",
          900: "hsl(var(--primary-900) / <alpha-value>)",
          950: "hsl(var(--primary-950) / <alpha-value>)",
          DEFAULT: "hsl(var(--primary) / <alpha-value>)",
          foreground: "hsl(var(--primary-foreground) / <alpha-value>)",
        },

        // Enhanced semantic colors
        info: {
          50: "hsl(var(--info-50) / <alpha-value>)",
          100: "hsl(var(--info-100) / <alpha-value>)",
          500: "hsl(var(--info-500) / <alpha-value>)",
          600: "hsl(var(--info-600) / <alpha-value>)",
          DEFAULT: "hsl(var(--info) / <alpha-value>)",
          foreground: "hsl(var(--info-foreground) / <alpha-value>)",
        },
        success: {
          50: "hsl(var(--success-50) / <alpha-value>)",
          100: "hsl(var(--success-100) / <alpha-value>)",
          500: "hsl(var(--success-500) / <alpha-value>)",
          600: "hsl(var(--success-600) / <alpha-value>)",
          DEFAULT: "hsl(var(--success) / <alpha-value>)",
          foreground: "hsl(var(--success-foreground) / <alpha-value>)",
        },
        warning: {
          50: "hsl(var(--warning-50) / <alpha-value>)",
          100: "hsl(var(--warning-100) / <alpha-value>)",
          500: "hsl(var(--warning-500) / <alpha-value>)",
          600: "hsl(var(--warning-600) / <alpha-value>)",
          DEFAULT: "hsl(var(--warning) / <alpha-value>)",
          foreground: "hsl(var(--warning-foreground) / <alpha-value>)",
        },
        error: {
          50: "hsl(var(--error-50) / <alpha-value>)",
          100: "hsl(var(--error-100) / <alpha-value>)",
          500: "hsl(var(--error-500) / <alpha-value>)",
          600: "hsl(var(--error-600) / <alpha-value>)",
          DEFAULT: "hsl(var(--error) / <alpha-value>)",
          foreground: "hsl(var(--error-foreground) / <alpha-value>)",
        },
        processing: {
          50: "hsl(var(--processing-50) / <alpha-value>)",
          100: "hsl(var(--processing-100) / <alpha-value>)",
          500: "hsl(var(--processing-500) / <alpha-value>)",
          600: "hsl(var(--processing-600) / <alpha-value>)",
          DEFAULT: "hsl(var(--processing) / <alpha-value>)",
          foreground: "hsl(var(--processing-foreground) / <alpha-value>)",
        },
        network: {
          50: "hsl(var(--network-50) / <alpha-value>)",
          100: "hsl(var(--network-100) / <alpha-value>)",
          500: "hsl(var(--network-500) / <alpha-value>)",
          600: "hsl(var(--network-600) / <alpha-value>)",
          DEFAULT: "hsl(var(--network) / <alpha-value>)",
          foreground: "hsl(var(--network-foreground) / <alpha-value>)",
        },
        pending: {
          50: "hsl(var(--pending-50) / <alpha-value>)",
          100: "hsl(var(--pending-100) / <alpha-value>)",
          500: "hsl(var(--pending-500) / <alpha-value>)",
          600: "hsl(var(--pending-600) / <alpha-value>)",
          DEFAULT: "hsl(var(--pending) / <alpha-value>)",
          foreground: "hsl(var(--pending-foreground) / <alpha-value>)",
        },
        offline: {
          50: "hsl(var(--offline-50) / <alpha-value>)",
          100: "hsl(var(--offline-100) / <alpha-value>)",
          500: "hsl(var(--offline-500) / <alpha-value>)",
          600: "hsl(var(--offline-600) / <alpha-value>)",
          DEFAULT: "hsl(var(--offline) / <alpha-value>)",
          foreground: "hsl(var(--offline-foreground) / <alpha-value>)",
        },

        // Surface colors for layering
        surface: {
          1: "hsl(var(--surface-1) / <alpha-value>)",
          2: "hsl(var(--surface-2) / <alpha-value>)",
          3: "hsl(var(--surface-3) / <alpha-value>)",
        },

        // Standard shadcn colors
        header: "hsl(var(--header) / <alpha-value>)",
        toolbar: "hsl(var(--toolbar) / <alpha-value>)",
        editor: "hsl(var(--editor) / <alpha-value>)",
        field: "hsl(var(--field) / <alpha-value>)",
        title: "hsl(var(--title) / <alpha-value>)",
        heading: "hsl(var(--heading) / <alpha-value>)",
        description: "hsl(var(--description) / <alpha-value>)",
        "card-hover": "hsl(var(--card-hover) / <alpha-value>)",
        "border-hover": "hsl(var(--border-hover) / <alpha-value>)",
        brandc: { DEFAULT: "hsl(var(--brand) / <alpha-value>)", soft: "hsl(var(--brand-soft) / <alpha-value>)" },
        heart: { DEFAULT: "hsl(var(--heart) / <alpha-value>)", soft: "hsl(var(--heart-soft) / <alpha-value>)" },
        "selected-foreground": "hsl(var(--selection-foreground) / <alpha-value>)",
        link: "hsl(var(--link) / <alpha-value>)",
        selected: "hsl(var(--selection) / <alpha-value>)",
        background: "hsl(var(--background) / <alpha-value>)",
        foreground: "hsl(var(--foreground) / <alpha-value>)",
        card: {
          DEFAULT: "hsl(var(--card) / <alpha-value>)",
          foreground: "hsl(var(--card-foreground) / <alpha-value>)",
        },
        popover: {
          DEFAULT: "hsl(var(--popover) / <alpha-value>)",
          foreground: "hsl(var(--popover-foreground) / <alpha-value>)",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary) / <alpha-value>)",
          foreground: "hsl(var(--secondary-foreground) / <alpha-value>)",
        },
        muted: {
          DEFAULT: "hsl(var(--muted) / <alpha-value>)",
          foreground: "hsl(var(--muted-foreground) / <alpha-value>)",
        },
        accent: {
          DEFAULT: "hsl(var(--accent) / <alpha-value>)",
          foreground: "hsl(var(--accent-foreground) / <alpha-value>)",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive) / <alpha-value>)",
          foreground: "hsl(var(--destructive-foreground) / <alpha-value>)",
        },
        border: "hsl(var(--border) / <alpha-value>)",
        input: "hsl(var(--input) / <alpha-value>)",
        ring: "hsl(var(--ring) / <alpha-value>)",
        chart: {
          "1": "hsl(var(--chart-1) / <alpha-value>)",
          "2": "hsl(var(--chart-2) / <alpha-value>)",
          "3": "hsl(var(--chart-3) / <alpha-value>)",
          "4": "hsl(var(--chart-4) / <alpha-value>)",
          "5": "hsl(var(--chart-5) / <alpha-value>)",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background) / <alpha-value>)",
          foreground: "hsl(var(--sidebar-foreground) / <alpha-value>)",
          primary: "hsl(var(--sidebar-primary) / <alpha-value>)",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground) / <alpha-value>)",
          accent: "hsl(var(--sidebar-accent) / <alpha-value>)",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground) / <alpha-value>)",
          border: "hsl(var(--sidebar-border) / <alpha-value>)",
          ring: "hsl(var(--sidebar-ring) / <alpha-value>)",
        },
      },
      // Status words use the readable shade; fills and dots keep the official colour.
      textColor: {
        // The button blue is too dim as text on dark surfaces: text-primary uses the readable accent.
        primary: { DEFAULT: "hsl(var(--link) / <alpha-value>)", foreground: "hsl(var(--primary-foreground) / <alpha-value>)" },
        info: { DEFAULT: "hsl(var(--info-text) / <alpha-value>)", foreground: "hsl(var(--info-foreground) / <alpha-value>)" },
        success: { DEFAULT: "hsl(var(--success-text) / <alpha-value>)", foreground: "hsl(var(--success-foreground) / <alpha-value>)" },
        warning: { DEFAULT: "hsl(var(--warning-text) / <alpha-value>)", foreground: "hsl(var(--warning-foreground) / <alpha-value>)" },
        error: { DEFAULT: "hsl(var(--error-text) / <alpha-value>)", foreground: "hsl(var(--error-foreground) / <alpha-value>)" },
        processing: {
          DEFAULT: "hsl(var(--processing-text) / <alpha-value>)",
          foreground: "hsl(var(--processing-foreground) / <alpha-value>)",
        },
        network: { DEFAULT: "hsl(var(--network-text) / <alpha-value>)", foreground: "hsl(var(--network-foreground) / <alpha-value>)" },
        pending: { DEFAULT: "hsl(var(--pending-text) / <alpha-value>)", foreground: "hsl(var(--pending-foreground) / <alpha-value>)" },
        offline: { DEFAULT: "hsl(var(--offline-text) / <alpha-value>)", foreground: "hsl(var(--offline-foreground) / <alpha-value>)" },
      },
      borderRadius: {
        // generic scale used by existing classes
        DEFAULT: "var(--radius-xs)",
        sm: "var(--radius-xs)",
        md: "var(--radius-sm)",
        lg: "var(--radius-sm)",
        xl: "var(--r-control)",
        "2xl": "var(--card-radius)",
        "3xl": "var(--modal-radius)",
        // component radii
        control: "var(--r-control)",
        "control-sm": "var(--r-control-sm)",
        "control-lg": "var(--r-control-lg)",
        "nav-item": "var(--r-nav-item)",
        menu: "var(--r-menu)",
        "menu-item": "var(--r-menu-item)",
        popover: "var(--r-popover)",
        tooltip: "var(--r-tooltip)",
        alert: "var(--r-alert)",
        panel: "var(--r-panel)",
        editor: "var(--r-editor)",
        code: "var(--r-code)",
        workspace: "var(--r-workspace)",
        card: "var(--r-card)",
        header: "var(--r-header)",
        dialog: "var(--r-dialog)",
        sheet: "var(--r-sheet)",
      },
      fontFamily: {
        sans: ["var(--font-latin)", "var(--font-khmer)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "var(--font-khmer)", "ui-monospace", "SFMono-Regular", "Consolas", "monospace"],
      },
      boxShadow: {
        sm: "var(--shadow-sm)",
        DEFAULT: "var(--shadow)",
        md: "var(--shadow-md)",
        lg: "var(--shadow-lg)",
        xl: "var(--shadow-xl)",
        soft: "var(--shadow)",
        colored: "0 4px 12px -2px hsl(var(--primary) / 0.15)",
      },
      transitionDuration: {
        DEFAULT: "var(--transition-fast)",
        fast: "var(--transition-fast)",
        normal: "var(--transition-normal)",
        slow: "var(--transition-slow)",
      },
      animation: {
        "fade-in": "fadeIn var(--transition-normal) ease-in-out",
        "slide-up": "slideUp var(--transition-slow) ease-out",
        "slide-down": "slideDown var(--transition-slow) ease-out",
        "scale-in": "scaleIn var(--transition-normal) ease-out",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { transform: "translateY(10px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        slideDown: {
          "0%": { transform: "translateY(-10px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        scaleIn: {
          "0%": { transform: "scale(0.95)", opacity: "0" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
      },
    },
  },
  plugins: [
    require("tailwindcss-animate"), // eslint-disable-line @typescript-eslint/no-require-imports
    ({ addVariant }: { addVariant: (name: string, rule: string) => void }) => {
      addVariant("coarse", "@media (pointer: coarse)");
      addVariant("light", ":where(:root:not(.dark)) &");
    },
  ],
};

export default config;
