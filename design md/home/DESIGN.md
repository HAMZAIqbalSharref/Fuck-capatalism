---
name: Antithesis
colors:
  surface: '#131313'
  surface-dim: '#131313'
  surface-bright: '#393939'
  surface-container-lowest: '#0e0e0e'
  surface-container-low: '#1c1b1b'
  surface-container: '#201f1f'
  surface-container-high: '#2a2a2a'
  surface-container-highest: '#353534'
  on-surface: '#e5e2e1'
  on-surface-variant: '#c4c7c8'
  inverse-surface: '#e5e2e1'
  inverse-on-surface: '#313030'
  outline: '#8e9192'
  outline-variant: '#444748'
  surface-tint: '#c6c6c7'
  primary: '#ffffff'
  on-primary: '#2f3131'
  primary-container: '#e2e2e2'
  on-primary-container: '#636565'
  inverse-primary: '#5d5f5f'
  secondary: '#c6c6cf'
  on-secondary: '#2f3037'
  secondary-container: '#45464e'
  on-secondary-container: '#b4b4bd'
  tertiary: '#ffffff'
  on-tertiary: '#2f3131'
  tertiary-container: '#e2e2e2'
  on-tertiary-container: '#636565'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#e2e2e2'
  primary-fixed-dim: '#c6c6c7'
  on-primary-fixed: '#1a1c1c'
  on-primary-fixed-variant: '#454747'
  secondary-fixed: '#e2e1eb'
  secondary-fixed-dim: '#c6c6cf'
  on-secondary-fixed: '#1a1b22'
  on-secondary-fixed-variant: '#45464e'
  tertiary-fixed: '#e2e2e2'
  tertiary-fixed-dim: '#c6c6c7'
  on-tertiary-fixed: '#1a1c1c'
  on-tertiary-fixed-variant: '#454747'
  background: '#131313'
  on-background: '#e5e2e1'
  surface-variant: '#353534'
typography:
  display:
    fontFamily: Geist
    fontSize: 48px
    fontWeight: '700'
    lineHeight: 56px
    letterSpacing: -0.04em
  headline-lg:
    fontFamily: Geist
    fontSize: 32px
    fontWeight: '600'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Geist
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Geist
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Geist
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 22px
  label-caps:
    fontFamily: JetBrains Mono
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.08em
  label-sm:
    fontFamily: Geist
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  unit: 4px
  container-padding: 32px
  gutter: 24px
  sidebar-width: 260px
  card-gap: 20px
---

## Brand & Style
The design system embodies a "Quiet Luxury" approach to digital interfaces. It rejects the frantic, attention-seeking patterns of modern streaming platforms in favor of a focused, intentional listening environment. The brand personality is confident and independent, prioritizing clarity over decoration. 

The aesthetic is **Refined Minimalism** with subtle **Glassmorphic** accents. It draws inspiration from high-end physical hi-fi equipment and professional productivity software. The interface should feel like a solid, well-machined object—utilitarian yet deeply sophisticated. Whitespace is used as a structural element to frame content, ensuring that the music (album art and metadata) remains the primary focus.

## Colors
This design system utilizes a monochrome, high-contrast palette to establish a premium dark-mode environment. 

- **Backgrounds:** Use `#000000` for the main content area to allow album art to "pop." Use `#121212` for sidebars and secondary panels to create subtle depth.
- **Accents:** Primary actions and active states use pure White (`#FFFFFF`). Secondary information, such as artist names or durations, uses muted Grays (`#A1A1AA`).
- **Borders:** Subtle separation is achieved via `#27272A`. Avoid heavy dividers; prefer using slight tonal shifts between surfaces.
- **Dynamic Potential:** While the base is silver/white, the UI should allow for a low-opacity "glow" or backdrop-filter tint derived from the current album's dominant color, applied only to the playing progress bar or subtle background blurs.

## Typography
The typography is powered by **Geist**, providing a technical, precise, yet human feel. 

- **Hierarchy:** Use tight letter-spacing for large headlines to create a "dense" professional look. 
- **Labels:** Use **JetBrains Mono** for technical metadata (bitrate, file type, timestamps) to subtly nod to the "independent/custom" nature of the software without veering into "hacker" territory.
- **Readability:** Maintain high contrast for body text (White or Off-White) and lower contrast for labels (Zinc/Gray).

## Layout & Spacing
The layout follows a **Fixed-Fluid hybrid model**. 

- **Sidebar:** A fixed 260px left navigation area with a subtle background blur.
- **Main View:** A fluid grid that adjusts the number of columns based on window width. Album cards should maintain a comfortable size (minimum 160px).
- **Rhythm:** A strict 4px/8px grid system. Use 32px for outer container margins to evoke a "gallery" feel.
- **Margins:** Ample breathing room between sections (e.g., "Recently Played" vs "Library") is required to maintain the minimalist ethos.

## Elevation & Depth
Depth is signaled through **Tonal Layering** and **Glassmorphism**, rather than traditional shadows.

- **Level 0 (Base):** Deep black (`#000000`) for the primary canvas.
- **Level 1 (Panels):** Sidebar and Bottom Player bar use `#121212` with a `20px` backdrop blur and `15%` transparency to allow content to scroll underneath subtly.
- **Level 2 (Float):** Context menus and tooltips use `#1E1E1E` with a subtle `1px` border of `#27272A`.
- **Shadows:** Use a single, very soft, highly diffused ambient shadow (`0px 10px 30px rgba(0,0,0,0.5)`) only for floating elements like modals or right-click menus.

## Shapes
The shape language is "Soft-Modern." 

- **Album Art:** Always uses a `12px` (rounded-lg) corner radius.
- **Buttons & Inputs:** Use `8px` (standard) for a crisp, functional appearance.
- **Selection States:** Hover states on list items should have a `6px` radius.
- **Play/Pause Toggle:** The only element that may use a "Pill" shape to distinguish it as the primary action.

## Components

- **Buttons:** 
  - *Primary:* Solid White background, Black text. No shadow.
  - *Secondary:* Ghost style with a subtle gray border (`#27272A`) that brightens on hover.
- **Album Cards:** No borders. The image is the hero. On hover, the image scales slightly (1.02x) and a "Play" icon appears using a glassmorphic overlay.
- **Sidebar:** Minimal icons (20px) paired with `body-md` typography. Active states are indicated by a vertical white bar (2px wide) on the left edge and a subtle text weight increase.
- **Lists (Tracklist):** High-density layout. Use `label-sm` for track numbers and durations. Hovering over a row highlights it with a `#1E1E1E` background.
- **Inputs:** Search bars should be integrated into the top navigation, using a subtle border and no background fill until focused.
- **Player Bar:** A persistent bottom bar. The progress slider is a 2px thin line that expands to 4px on hover, using the primary white color.