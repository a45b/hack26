---
name: Core Logic
colors:
  surface: '#0b1326'
  surface-dim: '#0b1326'
  surface-bright: '#31394d'
  surface-container-lowest: '#060e20'
  surface-container-low: '#131b2e'
  surface-container: '#171f33'
  surface-container-high: '#222a3d'
  surface-container-highest: '#2d3449'
  on-surface: '#dae2fd'
  on-surface-variant: '#c7c4d8'
  inverse-surface: '#dae2fd'
  inverse-on-surface: '#283044'
  outline: '#918fa1'
  outline-variant: '#464555'
  surface-tint: '#c3c0ff'
  primary: '#c3c0ff'
  on-primary: '#1d00a5'
  primary-container: '#4f46e5'
  on-primary-container: '#dad7ff'
  inverse-primary: '#4d44e3'
  secondary: '#4edea3'
  on-secondary: '#003824'
  secondary-container: '#00a572'
  on-secondary-container: '#00311f'
  tertiary: '#ffb695'
  on-tertiary: '#571f00'
  tertiary-container: '#a44100'
  on-tertiary-container: '#ffd2be'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#e2dfff'
  primary-fixed-dim: '#c3c0ff'
  on-primary-fixed: '#0f0069'
  on-primary-fixed-variant: '#3323cc'
  secondary-fixed: '#6ffbbe'
  secondary-fixed-dim: '#4edea3'
  on-secondary-fixed: '#002113'
  on-secondary-fixed-variant: '#005236'
  tertiary-fixed: '#ffdbcc'
  tertiary-fixed-dim: '#ffb695'
  on-tertiary-fixed: '#351000'
  on-tertiary-fixed-variant: '#7b2f00'
  background: '#0b1326'
  on-background: '#dae2fd'
  surface-variant: '#2d3449'
typography:
  headline-lg:
    fontFamily: Inter
    fontSize: 32px
    fontWeight: '700'
    lineHeight: '1.2'
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: '1.3'
  headline-sm:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '600'
    lineHeight: '1.4'
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.6'
  body-sm:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: '1.5'
  code-block:
    fontFamily: JetBrains Mono
    fontSize: 14px
    fontWeight: '400'
    lineHeight: '1.6'
  label-caps:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '600'
    lineHeight: '1'
    letterSpacing: 0.05em
  status-pill:
    fontFamily: JetBrains Mono
    fontSize: 11px
    fontWeight: '500'
    lineHeight: '1'
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  unit: 4px
  container-padding: 24px
  gutter: 16px
  stack-sm: 8px
  stack-md: 16px
  stack-lg: 32px
---

## Brand & Style
The design system is built for a "Developer-First SaaS" environment, focusing on speed, technical precision, and the "Walking Skeleton" philosophy of hackathon MVPs. The aesthetic balances high-utility Minimalism with a subtle Terminal-inspired influence to evoke the feeling of an IDE or powerful CLI tool. 

The UI should feel like a high-performance engine: raw but controlled. It prioritizes information density and clear state changes (User vs. AI vs. API) through high-contrast surfaces and crisp borders. The emotional response should be one of competence and reliability—a tool that stays out of the developer's way while providing deep visibility into the AI's logic loop.

## Colors
The palette utilizes a "Deep Dark" foundation to reduce eye strain during long sessions.
- **Primary (Indigo):** Used for primary actions, focus states, and the "Active" agent loop.
- **Background (Slate 950):** The base layer, providing a non-distracting terminal feel.
- **Surface (Slate 800):** Used for cards, sidebars, and input containers to create depth without relying on heavy shadows.
- **Success (Emerald):** Reserved for API status 200s, successful tool executions, and "Done" states.
- **Border:** A consistent Slate-700/600 used to define structures in a low-light environment.

## Typography
The system uses a functional pairing of **Inter** for structural UI and **JetBrains Mono** for data-rich elements.
- **Headlines:** Set in Inter with tight tracking to feel modern and "SaaS-native."
- **Data/Labels:** All API endpoints, JSON payloads, and status indicators must use JetBrains Mono. This provides an immediate visual cue that the user is looking at "the machine."
- **Hierarchy:** Use font weight rather than size to differentiate importance in the dashboard to maintain high density.

## Layout & Spacing
This design system utilizes a **Fixed-Fluid Hybrid** model. The sidebar remains at a fixed width (260px) for navigation and status monitoring, while the main workspace expands to fit the screen. 

- **Grid:** A standard 12-column system is used for dashboard layouts.
- **Rhythm:** An 8px base unit drives all padding and margins. 
- **Density:** Tight spacing (8px/12px) is preferred for internal card contents to maximize the amount of "AI logs" visible on one screen.
- **Mobile:** Elements reflow to a single column; horizontal scroll is permitted for code blocks to maintain legibility.

## Elevation & Depth
Depth is created through **Tonal Layering** rather than traditional shadows, mimicking modern developer tools like VS Code.
- **Level 0 (Background):** Slate 950 (#0F172A).
- **Level 1 (Card/Surface):** Slate 800 (#1E293B).
- **Level 2 (Modals/Popovers):** Slate 700 (#334155).
- **Outlines:** All surfaces must have a 1px solid border (#334155). This replaces shadows to maintain the "crisp" shadcn-like feel. 
- **Interaction:** On hover, borders should brighten to the primary Indigo or a lighter Slate to indicate focus.

## Shapes
Following the "Soft" configuration (4px/0.25rem), the system maintains a professional, engineered look.
- **Base UI:** Buttons and inputs use 4px corners.
- **Containers:** Large cards or sections use 8px (`rounded-lg`).
- **Pills:** Status indicators (e.g., "GET", "POST", "200 OK") use a full pill radius to contrast against the otherwise rectilinear layout.

## Components
- **Buttons:** Solid Indigo for primary actions. Ghost buttons (border only) for secondary actions. Always use a transition-duration of 150ms on hover.
- **AI Log Cards:** Use a left-border accent to indicate the actor (Indigo for AI, Emerald for Tool/API, Slate for User).
- **Input Fields:** Dark background (Slate 950) with a 1px border. Focus state must show a 2px Indigo ring. Use JetBrains Mono for the input text.
- **Status Chips:** Small, monospaced labels with a low-opacity background tint (e.g., Emerald at 10% opacity for a success state).
- **API Terminal:** A dedicated section with a black background, simulating a real console, using the `code-block` typography token.
- **Empty States:** Use dashed borders and centered monospaced text to indicate waiting for an agent trigger.