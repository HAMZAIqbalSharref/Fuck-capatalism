---
name: Anti-System Audio
colors:
  surface: '#0c1609'
  surface-dim: '#0c1609'
  surface-bright: '#323c2d'
  surface-container-lowest: '#071105'
  surface-container-low: '#141e11'
  surface-container: '#182214'
  surface-container-high: '#222d1e'
  surface-container-highest: '#2d3828'
  on-surface: '#dae6d0'
  on-surface-variant: '#baccb0'
  inverse-surface: '#dae6d0'
  inverse-on-surface: '#293324'
  outline: '#85967c'
  outline-variant: '#3c4b35'
  surface-tint: '#2ae500'
  primary: '#efffe3'
  on-primary: '#053900'
  primary-container: '#39ff14'
  on-primary-container: '#107100'
  inverse-primary: '#106e00'
  secondary: '#c6c6c7'
  on-secondary: '#2f3131'
  secondary-container: '#454747'
  on-secondary-container: '#b4b5b5'
  tertiary: '#fbfaf9'
  on-tertiary: '#2f3131'
  tertiary-container: '#dedddd'
  on-tertiary-container: '#606161'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#79ff5b'
  primary-fixed-dim: '#2ae500'
  on-primary-fixed: '#022100'
  on-primary-fixed-variant: '#095300'
  secondary-fixed: '#e2e2e2'
  secondary-fixed-dim: '#c6c6c7'
  on-secondary-fixed: '#1a1c1c'
  on-secondary-fixed-variant: '#454747'
  tertiary-fixed: '#e3e2e2'
  tertiary-fixed-dim: '#c7c6c6'
  on-tertiary-fixed: '#1a1c1c'
  on-tertiary-fixed-variant: '#464747'
  background: '#0c1609'
  on-background: '#dae6d0'
  surface-variant: '#2d3828'
typography:
  headline-xl:
    fontFamily: Syne
    fontSize: 64px
    fontWeight: '800'
    lineHeight: '1.0'
    letterSpacing: -0.04em
  headline-lg:
    fontFamily: Syne
    fontSize: 40px
    fontWeight: '800'
    lineHeight: '1.1'
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Syne
    fontSize: 32px
    fontWeight: '800'
    lineHeight: '1.1'
  body-md:
    fontFamily: Geist
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.6'
    letterSpacing: 0em
  label-mono:
    fontFamily: Space Mono
    fontSize: 12px
    fontWeight: '700'
    lineHeight: '1.2'
    letterSpacing: 0.1em
  button-text:
    fontFamily: Syne
    fontSize: 18px
    fontWeight: '700'
    lineHeight: '1.0'
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 8px
  container-padding: 24px
  gutter: 16px
  section-gap: 48px
---

## Brand & Style

This design system embodies a rebellious, anti-corporate ethos, merging the raw energy of Brutalism with the high-tech edge of Cyberpunk and the nostalgic hardware aesthetics of the Y2K era. The identity is built on a "Premium Anarchy" philosophy—it is intentionally disruptive and humorous, yet executed with the precision of a high-end luxury product.

The design style rejects standard corporate SaaS aesthetics (the "Spotify look") in favor of high-contrast layouts, oversized interactive elements, and a mix of raw structural components and polished glass effects. The interface should feel like a custom-built piece of underground hardware: tactile, dangerous, and unapologetically loud. 

**Key Visual Pillars:**
- **Digital Brutalism:** Use of hard lines, monospaced accents, and "unfinished" structural elements.
- **Y2K Hardware:** Soft, rounded glass containers that mimic the translucent plastics of late-90s electronics.
- **Cyberpunk Utility:** High-visibility neon accents against deep matte blacks to ensure focus and energy.

## Colors

The palette is restricted to a high-octane triad designed for maximum impact and legibility in low-light environments.

- **Background (Matte Black):** Pure #000000. All surfaces should feel deep and infinite, allowing neon elements to "bleed" light via subtle glows.
- **Primary (Neon Green):** The "System Override" color. Used for interactive states, progress bars, and critical actions. It represents the rebellious energy of the brand.
- **Typography (High-Contrast White):** Used for primary information and oversized headlines to ensure immediate impact.
- **Secondary (Subtle Gray):** Used for metadata, non-active states, and structural borders to prevent the UI from feeling cluttered.

## Typography

Typography is used as a primary graphic element. We mix three distinct voices to create a "hacker-meets-editorial" aesthetic.

- **Headlines (Syne):** Extra-bold and expressive. Headlines should be oversized, often breaking standard margins or overlapping containers to create a sense of controlled chaos.
- **Body (Geist):** Clean, technical, and highly legible. This provides the "premium" feel, ensuring that while the brand is loud, the information is professional and clear.
- **Data & Labels (Space Mono):** Used for timestamps, track numbers, and technical metadata. This reinforces the "system" or "terminal" vibe of the app.

## Layout & Spacing

The layout follows a "Breathing Brutalism" approach: large, aggressive components separated by generous whitespace.

- **Grid:** A 12-column fluid grid for desktop and a 4-column grid for mobile.
- **Asymmetry:** Encourage slightly off-center placements or staggered list items to break the corporate "perfection."
- **Safe Areas:** Maintain a heavy 24px inner margin for all mobile screens to ensure the UI feels framed and intentional, like a screen within a screen.
- **Micro-Spacings:** Use an 8px base unit for internal component relationships (e.g., icon to text).

## Elevation & Depth

This system avoids traditional shadows. Depth is created through **Glassmorphism** and **Luminance**.

- **Glass Surfaces:** Cards and overlays use a 10% opacity white fill with a heavy backdrop blur (20px - 32px). This creates a "frosted acrylic" look reminiscent of Y2K hardware.
- **Glows:** Instead of drop shadows, use `box-shadow` with the Primary Neon Green color at low opacities (20%) to simulate light emitting from the screen.
- **Z-Axis Hierarchy:** 
    - Level 0: Matte Black background.
    - Level 1: Glass containers with subtle 1px white borders (10% opacity).
    - Level 2: High-contrast White or Neon Green active elements that appear to float above the glass.

## Shapes

The shape language balances the "hard" nature of Brutalism with the "soft" nature of Y2K design.

- **Outer Containers:** Use `rounded-xl` (1.5rem) for main cards and player controls to mimic molded plastic enclosures.
- **Interactive Elements:** Buttons and input fields use `rounded-lg` (1rem). 
- **Icons:** Icons should be thick-stroked (2pt minimum) with slightly rounded terminals to match the font weight of Syne.

## Components

### Buttons
- **Primary:** Neon Green background, Black text. No shadow. On hover, add a heavy "bloom" glow effect.
- **Ghost:** 2px White border, transparent background. Text in White.
- **Action:** Oversized circular buttons for Play/Pause, featuring high-gloss glass effects.

### Cards & Lists
- **Track Item:** A simple row with a monospaced index (e.g., 001), White title, and Gray artist name. On hover, the entire background shifts to a 5% White tint.
- **Album Card:** Large `rounded-xl` images. The "Glassmorphic" info bar should sit at the bottom of the card, blurring the artwork behind it.

### Inputs & Controls
- **Seek Bar:** A thick 8px track. The "unplayed" portion is Gray, the "played" portion is Neon Green. The playhead is a large, high-contrast White circle.
- **Checkboxes:** Square with sharp corners, but the "check" is a bold Neon Green "X" to signal the anti-establishment vibe.

### Unique Components
- **"The Manifesto" Banner:** A scrolling ticker-tape component (Marquee) that displays humorous anti-capitalist slogans or system status updates in Space Mono.
- **The Visualizer:** A raw, Brutalist waveform that uses sharp vertical bars in Neon Green, reacting to the frequency of the audio.