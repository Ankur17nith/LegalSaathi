---
name: Lexical Authority
colors:
  surface: '#f8f9ff'
  surface-dim: '#ccdbf3'
  surface-bright: '#f8f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#eff4ff'
  surface-container: '#e6eeff'
  surface-container-high: '#dce9ff'
  surface-container-highest: '#d5e3fc'
  on-surface: '#0d1c2e'
  on-surface-variant: '#44474d'
  inverse-surface: '#233144'
  inverse-on-surface: '#eaf1ff'
  outline: '#75777e'
  outline-variant: '#c5c6cd'
  surface-tint: '#515f78'
  primary: '#000000'
  on-primary: '#ffffff'
  primary-container: '#0d1c32'
  on-primary-container: '#76849f'
  inverse-primary: '#b9c7e4'
  secondary: '#735c00'
  on-secondary: '#ffffff'
  secondary-container: '#fed65b'
  on-secondary-container: '#745c00'
  tertiary: '#000000'
  on-tertiary: '#ffffff'
  tertiary-container: '#191c1d'
  on-tertiary-container: '#828485'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#d6e3ff'
  primary-fixed-dim: '#b9c7e4'
  on-primary-fixed: '#0d1c32'
  on-primary-fixed-variant: '#39475f'
  secondary-fixed: '#ffe088'
  secondary-fixed-dim: '#e9c349'
  on-secondary-fixed: '#241a00'
  on-secondary-fixed-variant: '#574500'
  tertiary-fixed: '#e1e3e4'
  tertiary-fixed-dim: '#c5c7c8'
  on-tertiary-fixed: '#191c1d'
  on-tertiary-fixed-variant: '#454748'
  background: '#f8f9ff'
  on-background: '#0d1c2e'
  surface-variant: '#d5e3fc'
typography:
  display-lg:
    fontFamily: Playfair Display
    fontSize: 48px
    fontWeight: '700'
    lineHeight: 60px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Playfair Display
    fontSize: 32px
    fontWeight: '600'
    lineHeight: 40px
  headline-lg-mobile:
    fontFamily: Playfair Display
    fontSize: 28px
    fontWeight: '600'
    lineHeight: 36px
  headline-md:
    fontFamily: Playfair Display
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  quote-text:
    fontFamily: Source Serif 4
    fontSize: 17px
    fontWeight: '400'
    lineHeight: 26px
  label-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.05em
  data-mono:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
    letterSpacing: -0.01em
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  base: 8px
  container-max: 1280px
  gutter: 24px
  margin-desktop: 64px
  margin-mobile: 20px
  stack-sm: 4px
  stack-md: 12px
  stack-lg: 24px
  section-gap: 80px
---

## Brand & Style

The design system is built upon the concept of **Academic Traditionalism × Financial-Grade Modernism**. It bridges the gap between the historic weight of judicial institutions and the high-performance clarity of modern fintech interfaces. The visual narrative is one of "Informed Authority"—providing citizens with the tools to navigate complex legal landscapes with the confidence of a professional practitioner.

The design style utilizes **Modern Corporate** foundations with **Minimalist** execution. It prioritizes information density without clutter, using generous whitespace to signify premium, deliberate thought. The aesthetic is inspired by the structural precision of Stripe and the information-rich environments of Bloomberg Law, ensuring every pixel feels intentional, secure, and legally binding.

## Colors

The palette is anchored by a "Warm Paper" surface, which reduces eye strain during long-form reading and evokes the tactile nature of physical legal documents. 

- **Primary (Deep Navy):** Used for global navigation, primary buttons, and structural headers to establish immediate authority.
- **Secondary (Academic Gold):** Reserved for official seals, verification badges, and "moment of truth" highlights. It should be used sparingly to maintain its prestige.
- **Tertiary (Paper):** The default background for all main content areas.
- **Neutral (Slate):** Employed for body text and secondary UI elements, providing high contrast against the paper background while appearing softer than pure black.
- **Semantic Colors:** Status indicators use government-standard hues for immediate recognition of legal favorability or risk.

## Typography

This system uses a tri-font strategy to differentiate between intent, interface, and evidence.

1.  **Playfair Display (Serif):** Used for page titles and section headers. It brings judicial heritage and gravitas to the digital experience.
2.  **Inter (Sans):** The workhorse for UI elements, data tables, and input fields. It ensures maximum legibility in high-density judicial intelligence dashboards.
3.  **Source Serif 4 (Book Serif):** Exclusively used for excerpts from case law, statutes, or legal citations. This visual distinction helps users immediately identify "quoted law" versus "system guidance."

Maintain strict vertical rhythm by adhering to the defined line heights. Use `label-sm` for table headers and metadata categories to create a clear architectural hierarchy.

## Layout & Spacing

The layout follows a **Fixed Grid** philosophy on desktop to maintain the look of a standardized legal brief, while transitioning to a **Fluid Grid** on mobile devices. 

- **Grid:** Use a 12-column grid for desktop with 24px gutters. Elements should align strictly to the grid to project a sense of order and reliability.
- **Rhythm:** Use an 8px base unit for all padding and margins. Vertical stacking of document-like sections should use `section-gap` to provide psychological "breathing room" between complex topics.
- **Alignment:** Content is primarily left-aligned to mirror traditional legal drafting. Right-aligned elements are reserved for numerical data in tables and primary call-to-action buttons in footers.

## Elevation & Depth

To maintain a "Financial-Grade" feel, avoid heavy shadows and excessive layering. Instead, use **Low-contrast outlines** and **Tonal layers**.

- **Surfaces:** Use `#FFFFFF` (Pure White) for active cards and input containers to lift them slightly off the `#F8F9FA` (Paper) background.
- **Borders:** Define depth through 1px solid borders using `#E2E8F0`. For focused states, transition the border to the Primary Deep Navy or Secondary Gold.
- **Dividers:** Use hairline dividers (0.5px or 1px) with low opacity to separate list items or table rows. 
- **Shadows:** If depth is absolutely necessary (e.g., a modal or floating action button), use a "Soft Ambient" shadow: `0 4px 6px -1px rgba(11, 26, 48, 0.05), 0 2px 4px -1px rgba(11, 26, 48, 0.03)`.

## Shapes

The shape language is **Soft (0.25rem)**. This slight rounding takes the edge off the "institutional" coldness without appearing too casual or "bubbly."

- **Small Components:** Buttons, input fields, and tags use `0.25rem`.
- **Large Components:** Cards and content containers use `0.5rem` (`rounded-lg`).
- **Interactive Elements:** Checkboxes should maintain a crisp `2px` radius, while Radio buttons remain perfectly circular to follow standard UI conventions.

## Components

- **Buttons:** Primary buttons use the Deep Navy background with white Inter medium text. Secondary buttons use a Slate border with no fill. "Official" actions (like Filing or Signing) may use a Gold accent border.
- **Input Fields:** Use a white background with a 1px Slate-200 border. Labels must always be visible (no floating labels) and set in `label-sm`.
- **Chips/Badges:** Use flat color fills with 10% opacity of the status color (e.g., Favorable Green at 10% for the background, 100% for the text).
- **Cards:** Cards should be treated like "Document Folders"—flat, white, with a subtle border. They should never have heavy shadows.
- **Data Tables:** High-density, using Inter. Row hover states should use a very subtle shift to a cooler gray to maintain trackability.
- **Statutes/Quotes:** Styled as a "Callout" block with a vertical Gold border on the left and Source Serif 4 typography.