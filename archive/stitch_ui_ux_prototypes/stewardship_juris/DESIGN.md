---
name: Stewardship Juris
colors:
  surface: '#f8f9fa'
  surface-dim: '#d8dadb'
  surface-bright: '#f8f9fa'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f4f5'
  surface-container: '#eceeef'
  surface-container-high: '#e7e8e9'
  surface-container-highest: '#e1e3e4'
  on-surface: '#191c1d'
  on-surface-variant: '#44474d'
  inverse-surface: '#2e3132'
  inverse-on-surface: '#eff1f2'
  outline: '#75777d'
  outline-variant: '#c5c6cd'
  surface-tint: '#525f76'
  primary: '#000000'
  on-primary: '#ffffff'
  primary-container: '#0f1c30'
  on-primary-container: '#78849d'
  inverse-primary: '#bac7e2'
  secondary: '#446464'
  on-secondary: '#ffffff'
  secondary-container: '#c6e9e9'
  on-secondary-container: '#4a6a6a'
  tertiary: '#000000'
  on-tertiary: '#ffffff'
  tertiary-container: '#241a00'
  on-tertiary-container: '#a08000'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#d6e3ff'
  primary-fixed-dim: '#bac7e2'
  on-primary-fixed: '#0f1c30'
  on-primary-fixed-variant: '#3b475d'
  secondary-fixed: '#c6e9e9'
  secondary-fixed-dim: '#abcdcd'
  on-secondary-fixed: '#002020'
  on-secondary-fixed-variant: '#2c4c4c'
  tertiary-fixed: '#ffe088'
  tertiary-fixed-dim: '#e9c349'
  on-tertiary-fixed: '#241a00'
  on-tertiary-fixed-variant: '#574500'
  background: '#f8f9fa'
  on-background: '#191c1d'
  surface-variant: '#e1e3e4'
  surface-background: '#F8F9FA'
  surface-card: '#FFFFFF'
  alert-red: '#BA1A1A'
  success-green: '#446464'
  border-subtle: '#E9ECEF'
typography:
  display-lg:
    fontFamily: Playfair Display
    fontSize: 48px
    fontWeight: '700'
    lineHeight: '1.2'
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Playfair Display
    fontSize: 32px
    fontWeight: '600'
    lineHeight: '1.3'
  headline-lg-mobile:
    fontFamily: Playfair Display
    fontSize: 24px
    fontWeight: '600'
    lineHeight: '1.3'
  headline-md:
    fontFamily: Playfair Display
    fontSize: 24px
    fontWeight: '500'
    lineHeight: '1.4'
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '400'
    lineHeight: '1.6'
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.5'
  label-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '600'
    lineHeight: '1'
    letterSpacing: 0.05em
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  unit: 8px
  container-max: 1280px
  gutter: 24px
  margin-mobile: 16px
  margin-desktop: 40px
---

## Brand & Style

This design system is defined by an ethos of "Academic Traditionalism" and "High-End Minimalism." It targets high-stakes legal and corporate environments where trust and authority are paramount. The aesthetic avoids the playful, rounded trends of modern consumer SaaS, opting instead for the disciplined structure of a bespoke leather-bound ledger.

The visual narrative is one of quiet confidence and heritage. It leverages heavy whitespace and sharp typography to create an "expensive" feel, evoking the atmosphere of a prestige law firm. The introduction of gold serves as a "hallmark" or "seal"—a subtle signifier of high-leverage information and premium quality within an otherwise monochromatic and professional landscape.

## Colors

The palette is built upon a foundation of institutional stability.

- **Primary (Deep Navy):** The core brand color, used for top-level navigation, primary actions, and critical headers.
- **Secondary (Slate/Teal-Gray):** Used for metadata, secondary navigation, and supporting iconography.
- **Tertiary (Minimal Gold):** A high-leverage accent color (#D4AF37). Use this with extreme restraint. It is reserved for active navigation indicators, key status icons (e.g., "Verified" or "High Priority"), and subtle branding elements.
- **Neutrals:** The background is a clean white (#FFFFFF) to ensure maximum contrast, while a soft light gray (#F8F9FA) is used for container wells and background fills.
- **Status Colors:** Deep Red is reserved for critical litigation alerts; Forest Green for positive resolutions. Both should be used in low-saturation variants to maintain the professional tone.

## Typography

This system uses a "Serif for Title, Sans for Utility" strategy to balance editorial authority with functional clarity.

- **Playfair Display:** Used for page titles, section headers, and high-level summaries. Its high contrast and classic letterforms evoke the feel of a printed legal brief.
- **Inter:** Handles all data-heavy components, including tables, filings, and UI controls. Its neutral, systematic nature ensures that complex information remains legible.
- **Labeling:** Use `label-sm` in all-caps for category tags and table headers. The increased letter-spacing mimics the look of professional archival indexing.

## Layout & Spacing

The layout follows a **Fixed Grid** philosophy on desktop to maintain an organized, "archival" feel that feels intentional and stable.

- **Grid Strategy:** A 12-column system is used for dashboard layouts. Content is centered within a 1280px container.
- **Information Density:** While overall whitespace is generous to maintain a "premium" feel, internal data density—specifically within tables—is high. This allows professionals to scan large volumes of text without excessive scrolling.
- **Mobile Reflow:** On mobile, margins reduce to 16px. Complex tables should transition to card-based summaries or utilize a fixed-column horizontal scroll for critical identifiers (like Case IDs).

## Elevation & Depth

This design system rejects heavy shadows in favor of **Tonal Layering** and **Low-Contrast Outlines**.

- **Surface Tiering:** Depth is created by placing white (#FFFFFF) cards or containers on top of the light gray (#F8F9FA) background.
- **Borders:** Use 1px solid borders (#E9ECEF) to define structure. Avoid shadows entirely except for high-importance overlays (like Modals), which should use a high-blur, low-opacity neutral shadow.
- **Interactive Depth:** Selection is signaled through a 2px Deep Navy or Gold left-border accent on cards and list items.
- **Modals:** Use a heavy backdrop blur to separate the interface layers, keeping the modal itself flat and bordered.

## Shapes

The shape language is "Soft" and disciplined (4px radius). This provides a modern polish without sacrificing the architectural integrity required for a legal professional tool.

- **Base Radius:** 4px (0.25rem) for buttons, inputs, and cards.
- **Pills:** Only used for status chips and tags to differentiate these metadata elements from actionable buttons.
- **Consistency:** Never use fully rounded corners for functional UI components like buttons or text inputs.

## Components

- **Buttons:** Primary buttons are solid Deep Navy with white text. Secondary buttons use a Slate outline. The gold accent may be used for a "Premium" call-to-action button, but only one per view.
- **Active Navigation:** Use a 2px Gold (#D4AF37) underline or left-side indicator for the current page in the sidebar or navbar.
- **Data Tables:** Use subtle zebra-striping (#F8F9FA). Headers should be `label-sm` with a light border-bottom.
- **Input Fields:** Use a 1px Slate border that transitions to Deep Navy on focus. Labels should be small and positioned above the field.
- **Chips & Tags:** Small and rectangular. Status indicators (Red/Green/Gold) should use a very low-opacity background fill with a matching high-contrast text color.
- **Litigation Timeline:** A vertical Slate-colored line with Deep Navy nodes. Gold nodes are used specifically for "Final Judgment" or "Critical Milestone" events.
- **Cards:** White background, 1px border, no shadow. Use for grouping related metrics or case summaries.