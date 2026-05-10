# AI IDE Hub — Design System

> **Design priorities, in order:**
> 1. **Easy to modify later.** All visual decisions live in tokens — change a token, change the whole app.
> 2. **Easy to navigate.** Keyboard-first, predictable layouts, clear empty/loading/error states.
> 3. **Looks good.** Restrained, professional, dense without crowding (Linear / Raycast / GitHub Desktop reference).
>
> Generated using `ui-ux-pro-max` skill on 2026-05-09 + Opus strategic decisions for the dev-tool context.
>
> **For Sonnet:** This is the source of truth. The companion file `docs/sonnet-polish-tasks.md` lists exact mechanical tasks.

---

## Design philosophy

A future-Claude (or future-tmsch) should be able to:
- **Re-skin the app** by editing one file (`tailwind.config.js` + `index.css`) — never grep for hex codes
- **Add a new screen** by composing existing primitives, never inventing styling from scratch
- **Change density / spacing globally** by tweaking the spacing scale, not editing 30 components
- **Find any UI string** in `i18n/strings.ts` (V2 prep — strings co-located near components in V1, but with a clear path)

A user should be able to:
- **Operate the app entirely from the keyboard** (⌘K, ⌘1-5, /, Esc)
- **Always know where they are** (visible sidebar, breadcrumbs in detail views)
- **Always know what just happened** (toasts on success, inline errors on failure, never a frozen UI)
- **Recover from any action** (Esc cancels everything, undo-friendly for destructive operations)

---

## 1. The token layer (the modifiability foundation)

Two tiers: **primitives** (raw values) and **semantic tokens** (named by purpose). **Components ONLY consume semantic tokens.** This is non-negotiable — it's the entire reason the design is modifiable.

### 1.1 Color primitives

| Token | Light | Dark |
|---|---|---|
| `gray-0`  | `#FFFFFF` | `#0B0E14` |
| `gray-50` | `#F8FAFC` | `#0F1419` |
| `gray-100`| `#F1F5F9` | `#161B22` |
| `gray-200`| `#E2E8F0` | `#21262D` |
| `gray-300`| `#CBD5E1` | `#30363D` |
| `gray-400`| `#94A3B8` | `#484F58` |
| `gray-500`| `#64748B` | `#6E7681` |
| `gray-600`| `#475569` | `#8B949E` |
| `gray-700`| `#334155` | `#B1BAC4` |
| `gray-800`| `#1E293B` | `#C9D1D9` |
| `gray-900`| `#0F172A` | `#F0F6FC` |
| `blue-500`| `#3B82F6` | (same) |
| `blue-600`| `#2563EB` | `#1D4ED8` |
| `teal-500`| `#14B8A6` | (same) — scenario accent (UI/UX Pro Max recommendation) |
| `green-500`| `#10B981` | (same) — Installed |
| `amber-500`| `#F59E0B` | (same) — Outdated |
| `red-500` | `#EF4444` | (same) — Missing |

### 1.2 Semantic tokens (THE ONLY THING JSX USES)

All JSX/CSS uses these names. Want to make the app warmer? Edit one row.

| Token | Maps to (light → dark) | Used for |
|---|---|---|
| `bg-app`         | `gray-0`   → `gray-0`   | Outermost background |
| `bg-surface`     | `gray-0`   → `gray-50`  | Cards, panels, modals |
| `bg-surface-2`   | `gray-50`  → `gray-100` | Sidebar, nested surfaces |
| `bg-hover`       | `gray-100` → `gray-100` | Hover background |
| `bg-active`      | blue-50    → blue-900/30| Active route, selected item |
| `border-subtle`  | `gray-200` → `gray-200` | Hairline dividers |
| `border-default` | `gray-300` → `gray-300` | Standard borders |
| `text-strong`    | `gray-900` → `gray-900` | Headings, emphasized |
| `text-body`      | `gray-700` → `gray-800` | Standard body |
| `text-muted`     | `gray-500` → `gray-500` | Secondary, metadata |
| `text-faint`     | `gray-400` → `gray-400` | Placeholder, hints |
| `accent`         | `blue-600` → `blue-500` | Primary buttons, links |
| `accent-scenario`| `teal-500` → `teal-500` | Active scenario indicator |
| `status-ok`      | `green-500`→ `green-500`| Installed, valid |
| `status-warn`    | `amber-500`→ `amber-500`| Outdated, warning |
| `status-error`   | `red-500`  → `red-500`  | Missing, error |
| `status-disabled`| `gray-400` → `gray-400` | Disabled, paused |

### 1.3 Implementation

Tokens live in `tailwind.config.js` so they're usable as Tailwind classes (`bg-surface`, `text-muted`):

```js
// tailwind.config.js — extend.colors section
extend: {
  colors: {
    app:           { DEFAULT: '#FFFFFF', dark: '#0B0E14' },
    surface:       { DEFAULT: '#FFFFFF', dark: '#0F1419' },
    'surface-2':   { DEFAULT: '#F8FAFC', dark: '#161B22' },
    hover:         { DEFAULT: '#F1F5F9', dark: '#161B22' },
    'border-subtle':  { DEFAULT: '#E2E8F0', dark: '#21262D' },
    'border-default': { DEFAULT: '#CBD5E1', dark: '#30363D' },
    'text-strong': { DEFAULT: '#0F172A', dark: '#F0F6FC' },
    'text-body':   { DEFAULT: '#334155', dark: '#C9D1D9' },
    'text-muted':  { DEFAULT: '#64748B', dark: '#6E7681' },
    'text-faint':  { DEFAULT: '#94A3B8', dark: '#484F58' },
    accent:        { DEFAULT: '#2563EB', dark: '#3B82F6' },
    'accent-scenario': '#14B8A6',
    'status-ok':       '#10B981',
    'status-warn':     '#F59E0B',
    'status-error':    '#EF4444',
    'status-disabled': '#94A3B8',
  },
}
```

**Two implementation options for dark variants** — Sonnet picks one and applies consistently:

**Option A (verbose, explicit):** `bg-surface dark:bg-surface-dark` everywhere
**Option B (clean, requires CSS vars):** Define both light and dark values in `:root` and `.dark` selectors in `index.css`, use `bg-[color:var(--surface)]`

**Recommendation:** Option A. Tailwind-idiomatic, no JIT issues, and IDE autocomplete works.

### 1.4 Forbidden patterns (enforce mechanically — see `sonnet-polish-tasks.md`)

| ❌ Don't | ✅ Do |
|---|---|
| `bg-white` | `bg-app` or `bg-surface` |
| `bg-gray-50` | `bg-surface-2` |
| `text-gray-700` | `text-body` |
| `text-gray-500` | `text-muted` |
| `border-gray-200` | `border-subtle` |
| `border-gray-300` | `border-default` |
| `bg-blue-600` | `bg-accent` |
| `text-green-500` | `text-status-ok` |
| Color in markup without `dark:` variant | Use semantic tokens (which include dark by definition) |
| `bg-white/10` for borders in light mode | Use `border-subtle` (UI/UX Pro Max anti-pattern) |
| Glass effects below `/80` opacity in light mode | Use solid `bg-surface` |

---

## 2. Spacing scale (the density foundation)

| Token | Px | When |
|---|---|---|
| `space-px` | 1px | Hairline borders |
| `space-0.5` | 2px | Icon-to-text gap when both small |
| `space-1` | 4px | Inner button gap |
| `space-1.5` | 6px | List item internal gap |
| `space-2` | 8px | Form field internal padding (vertical) |
| `space-3` | 12px | **Card internal padding (default)** |
| `space-4` | 16px | **Section padding inside screens (default)** |
| `space-6` | 24px | Top-level layout gap |
| `space-8` | 32px | Section separation (use sparingly) |
| `space-12` | 48px | Empty-state container only |

**Standard layouts:**

| Context | Padding |
|---|---|
| Top bar | `px-6 py-3` |
| Card content | `p-3` (compact) or `p-4` (standard) |
| Table cell | `px-3 py-2` |
| Sidebar nav item | `px-2.5 py-1.5` |
| Modal content | `p-5` |
| Empty state | `p-12` (visual breathing room) |

---

## 3. Typography scale

```js
// tailwind.config.js
fontSize: {
  'tiny':    ['11px', { lineHeight: '1.3', fontWeight: '500' }],
  'small':   ['12px', { lineHeight: '1.4' }],
  'body':    ['13px', { lineHeight: '1.5' }],         // default
  'h3':      ['13px', { lineHeight: '1.4', fontWeight: '600' }],
  'h2':      ['15px', { lineHeight: '1.35', fontWeight: '600' }],
  'h1':      ['18px', { lineHeight: '1.3', fontWeight: '600' }],
  'display': ['24px', { lineHeight: '1.2', fontWeight: '700' }],
},
fontFamily: {
  sans: ['Inter', 'system-ui', 'sans-serif'],
  mono: ['JetBrains Mono', 'Consolas', 'monospace'],
},
```

**Rules:**
- Body text never below 12px on desktop, 14px on mobile (we ship desktop only — 13px standard)
- Line height 1.5 for body, 1.3 for UI chrome
- `font-mono tabular-nums` on all numeric/path/ID display

---

## 4. Motion

```css
/* index.css */
:root {
  --duration-instant: 80ms;
  --duration-fast: 150ms;     /* default for transitions */
  --duration-standard: 200ms; /* dropdowns, modals */
  --duration-slow: 300ms;     /* large layout shifts (rare) */
  --easing: cubic-bezier(0.16, 1, 0.3, 1);
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

**Rules:**
- All `transition-*` use `duration-150` default
- Only animate `transform` / `opacity` — never width/height/top/left
- No `hover:scale-*` on cards (causes layout shift, UI/UX Pro Max anti-pattern)
- Skeletons use `animate-pulse` (already in Tailwind)

---

## 5. Component primitives (the modifiability vocabulary)

To make screens easy to compose later, extract common patterns into 6 primitives. **Sonnet's job is to build these and replace inline copies.**

```
src/components/ui/
├── Button.tsx       — variants: primary | secondary | ghost | danger
├── Input.tsx        — text input + variants for search
├── Card.tsx         — clickable / static wrappers
├── Dialog.tsx       — modal w/ confirm + prompt + custom-children modes
├── Badge.tsx        — status pills (ok / warn / error / disabled / info)
├── Skeleton.tsx     — { Box, Card, Row, Text } sub-exports
└── index.ts         — re-exports for one-import convenience
```

Once these exist, every new screen is composition, not styling. **A future redesign edits the primitives, not the screens.**

### 5.1 Button

```tsx
// src/components/ui/Button.tsx
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent hover:bg-blue-700 text-white',
  secondary: 'border border-border-default text-text-body hover:bg-hover',
  ghost: 'text-text-faint hover:text-text-body hover:bg-hover',
  danger: 'bg-status-error hover:bg-red-700 text-white',
};

const SIZES: Record<Size, string> = {
  sm: 'px-2.5 py-1 text-small',
  md: 'px-3 py-1.5 text-body',
};

const BASE = 'inline-flex items-center gap-1.5 rounded-md font-medium ' +
             'transition-colors duration-150 cursor-pointer ' +
             'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-app ' +
             'disabled:opacity-40 disabled:cursor-not-allowed';
```

### 5.2 Dialog (replaces all 5 native confirm/prompt sites)

```tsx
// src/components/ui/Dialog.tsx
// Imperative API for one-shot prompts:
//
//   const ok = await confirm({ title, message, danger?: bool });
//   const name = await prompt({ title, label, defaultValue?, validator? });
//
// Both return promises; mount one <DialogHost /> in App.tsx that listens
// to a module-level event bus (same pattern as Toast).
```

This is **the single most modifiability-positive change**. After this, no native dialogs anywhere, and any future "are you sure?" gets the same UI for free.

---

## 6. Navigability (the user-facing priority)

### 6.1 Information architecture

Sidebar always visible (fixed left). Five top-level destinations, never nested deeper than one level. Routes:

```
/library             ← default
/library/:skillPath  ← detail view (was /skill/:skillPath; rename for cleaner mental model)
/matrix
/marketplace
/projects
/settings
```

**Recommendation for Sonnet:** Rename `/skill/:skillPath` → `/library/:skillPath`. Library detail = same domain.

### 6.2 Keyboard shortcuts (NON-NEGOTIABLE for a dev tool)

| Combo | Action | Where |
|---|---|---|
| `⌘1` / `Ctrl+1` | Library | Global |
| `⌘2` | Matrix | Global |
| `⌘3` | Marketplace | Global |
| `⌘4` | Projects | Global |
| `⌘,` | Settings | Global |
| `/` | Focus search bar | Library, Marketplace |
| `Esc` | Close modal / clear search / back from detail | Global |
| `⌘K` | Command palette (V1.5 — defer) | Global |

**Implementation:** Single `<KeyboardHandler>` mounted in `App.tsx`. Uses `useEffect` to bind `keydown` on `window`. ~40 lines.

### 6.3 Visible-state requirements

- Active sidebar item highlighted (already done — keep)
- Detail views show breadcrumb back to parent (`Library / skill-name`)
- Active scenario shown in top bar of Library AND Matrix (Library has it; check Matrix)
- Loading: skeleton, not spinner
- Error: inline message with action ("Retry"), not silent failure
- Empty: friendly state with primary action ("Add a skill", "Add a project")

### 6.4 Recovery patterns

- Esc closes any modal — already in `Dialog`, must verify in `ConflictModal`
- Destructive actions (delete project, remove skill) confirmed via `Dialog`, not native `confirm()`
- Toasts for success (3.5s auto-dismiss), errors (manual dismiss only)

---

## 7. Empty states

Pattern (build it once, reuse):

```tsx
// src/components/EmptyState.tsx
interface Props {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}
```

Usage:

```tsx
<EmptyState
  icon={BookOpen}
  title="Your library is empty"
  description="Add skills from the Marketplace, paste a GitHub URL, or create one."
  action={{ label: "New skill", onClick: handleNewSkill }}
/>
```

---

## 8. Sonnet-friendly enforcement

These rules are mechanical — they should land via grep in `sonnet-polish-tasks.md`:

| Pattern to find | Replace with |
|---|---|
| `bg-white\b` | `bg-app` |
| `bg-gray-50` | `bg-surface-2` |
| `text-gray-900\b` (in markup) | `text-text-strong` |
| `text-gray-700` | `text-text-body` |
| `text-gray-500` | `text-text-muted` |
| `text-gray-400` | `text-text-faint` |
| `border-gray-200` | `border-border-subtle` |
| `border-gray-300` | `border-border-default` |
| `bg-blue-600` | `bg-accent` |
| `confirm(` (in routes/) | `await confirm({...})` from `ui/Dialog` |
| `prompt(` (in routes/) | `await prompt({...})` from `ui/Dialog` |
| `transition-colors` (without duration) | `transition-colors duration-150` |
| `focus:ring` | `focus-visible:ring` |

---

## 9. Pre-delivery checklist

Run before declaring polish done:

**Modifiability**
- [ ] Zero raw hex codes in `src/components/` and `src/routes/`
- [ ] Zero `bg-white` / `text-gray-*` / `border-gray-*` in markup
- [ ] All buttons go through `<Button>` primitive
- [ ] All modals go through `<Dialog>` primitive
- [ ] All status pills go through `<Badge>` primitive
- [ ] All native `alert/confirm/prompt` removed

**Navigability**
- [ ] Keyboard shortcuts ⌘1–4, ⌘,, /, Esc work globally
- [ ] All clickable elements have `cursor-pointer`
- [ ] All clickable elements have `focus-visible:ring-2`
- [ ] Tab order matches visual order on every screen
- [ ] Empty state present on Library, Matrix, Marketplace, Projects
- [ ] Loading state uses skeleton on Library and Matrix
- [ ] Error state inline (not console only) on every async call

**Visual**
- [ ] No emojis as icons (lucide-react only)
- [ ] No `hover:scale-*` on cards
- [ ] Light mode contrast ≥ 4.5:1
- [ ] Dark mode contrast ≥ 7:1
- [ ] All transitions are 150ms unless documented

---

*End of design system.*
