# Frontend Engineering & Design Taste Rules

Whenever developing, refactoring, or styling components in the frontend directory, adhere strictly to the following rules and the frontend-design-taste skill located at `.agents/skills/frontend-design-taste/SKILL.md`.

## 1. Visual Aesthetics & Design System
- Brand Colors: Use the Nexus design tokens from `src/index.css`:
  - Brand Primary: `#e46e2e` (hover: `#d46323`, container: `#fff5f0`)
  - Warm Surfaces: Background `#faf9f5`, Card `#ffffff`, Container `#f4f4f0`, Border `#e5e2da`
  - High-Contrast Text: Headings `#1b1c1a`, Secondary text `#574239` or `#5f5e5e`
  - Never introduce unauthorized bright purples, blues, or unreadable washed-out grays.
- Typography:
  - Font families: Plus Jakarta Sans / Inter for general UI, Nimbus Sans for editorial titles.
  - Tabular Numbers: All prices, balances, auction timers, and bid numbers must include the `tabular-nums` class.
- Elevation & Borders:
  - Hairline borders: `border border-stone-200/80` or `border-black/5`.
  - Ambient soft shadows: `shadow-sm`, `shadow-md shadow-stone-200/50`. Never use harsh black drop shadows.

## 2. Interactive States & Micro-Interactions
- Transitions: All buttons and interactive cards must include smooth transitions (`transition-all duration-150` or `duration-200`).
- Tactile feedback: Buttons should include `active:scale-[0.98]`.
- Focus ring: Ensure accessibility via `focus-visible:ring-2 focus-visible:ring-[#e46e2e]/40`.
- Disabled state: Use `disabled:opacity-50 disabled:cursor-not-allowed` with helpful explanatory context.

## 3. Code Quality & Standards
- Architecture: Keep UI components modular, clean, and reusable. Separate complex business logic or data fetching into custom hooks or helper files.
- Testing: Ensure any newly created or modified component passes Vitest unit tests (`npm run test`) and ESLint (`npm run lint`).
- Responsive: Always ensure views render gracefully on mobile (375px), tablet (768px), and desktop viewports.

