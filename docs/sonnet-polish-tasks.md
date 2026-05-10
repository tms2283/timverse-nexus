# Sonnet Polish Playbook

> **What this is:** Concrete, mechanical tasks Opus left for Sonnet. No design judgment required — just careful application of the design system in `docs/design-system.md`.
>
> **Foundation already in place:**
> - `tailwind.config.js` — semantic color, spacing, type tokens
> - `src/index.css` — reduced-motion, focus rings, scrollbar
> - `src/components/ui/` — Button, Input, Card, Badge, Skeleton, Dialog, EmptyState
> - `src/components/KeyboardHandler.tsx` — global shortcuts (mounted in App)
> - `src/App.tsx` — DialogHost mounted, KeyboardHandler mounted, route `/library/:skillPath` added
>
> **Process:** Work top-to-bottom. Each task has clear acceptance criteria. Run `npx tsc --noEmit` after every group to catch breakage early.

---

## Task 0 — Verify foundation (5 min)

```powershell
cd "L:\Projects\Skills App\ai-ide-hub"
npx tsc --noEmit                              # should be clean
.\dev.bat                                     # launch app
```

Window opens, sidebar visible, can navigate ⌘1 / ⌘2 / ⌘3 / ⌘4 / ⌘,. If any of these fail, STOP and fix before proceeding.

---

## Task 1 — Replace native dialogs (30 min)

5 sites use native `confirm()` / `prompt()`. Replace each with `confirm()` / `prompt()` from `components/ui/Dialog`.

### 1a. `src/App.tsx`
**Already done by Opus.** Migration uses `confirm({ title, message, confirmLabel: "Import", cancelLabel: "Skip" })`. Verify it compiles.

### 1b. `src/components/Sidebar.tsx`
Find `prompt("New scenario name:")` (~line 57). Replace:

```tsx
// OLD
const name = prompt("New scenario name:");
if (!name?.trim()) return;

// NEW
import { prompt as askPrompt } from "./ui";
// ...
const name = await askPrompt({
  title: "New scenario",
  label: "Name",
  placeholder: "e.g. Work, Focus, Experiments",
  validator: (v) => (!v.trim() ? "Required" : null),
});
if (!name) return;
```

(Aliasing avoids name collision with the global `prompt`.)

### 1c. `src/routes/Library.tsx`
Find `prompt("Skill name (will become the folder name):")`. Same pattern as 1b. Use `askPrompt`.

### 1d. `src/routes/Marketplace.tsx`
Find `confirm("Install to all detected IDEs now?")`. Replace:

```tsx
import { confirm as askConfirm } from "../components/ui";
// ...
const install = await askConfirm({
  title: "Install to IDEs?",
  message: `Install "${selectedSkill.name}" to all detected IDEs now?`,
  confirmLabel: "Install",
  cancelLabel: "Later",
});
```

### 1e. `src/routes/Projects.tsx`
Find the `confirm()` in `handleRemove`. Replace:

```tsx
const ok = await askConfirm({
  title: `Remove "${project.name}"?`,
  message: "This removes the project from the list. No files are deleted.",
  confirmLabel: "Remove",
  danger: true,
});
if (!ok) return;
```

### Acceptance
```powershell
# Should return zero hits in src/ except in components/ui/Dialog.tsx
Get-ChildItem -Path src -Recurse -Include *.tsx | Select-String -Pattern "\bconfirm\(|\bprompt\(|\balert\(" | Where-Object { $_.Path -notmatch "ui\\Dialog\.tsx$" }
```

---

## Task 2 — Token migration (60 min, the big one)

Replace raw color classes with semantic tokens across all `src/components/` and `src/routes/`. Tedious but mechanical. Run grep before each replacement to know how many sites you'll touch.

### 2a. Surfaces

| Find (regex)              | Replace with                          |
|---------------------------|---------------------------------------|
| `bg-white\b`              | `bg-app dark:bg-app-dark` (page bg) OR `bg-surface dark:bg-surface-dark` (cards/panels — usually the right one) |
| `bg-gray-50\b`            | `bg-surface-2 dark:bg-surface-2-dark` |
| `bg-gray-50/50\b`         | `bg-surface-2/50 dark:bg-surface-2-dark/50` |
| `bg-gray-100\b`           | `bg-hover dark:bg-hover-dark`         |
| `bg-gray-800\/50`         | `bg-surface-2-dark/50` (in dark-only contexts) |
| `bg-gray-800\b`           | `bg-surface-2-dark`                   |
| `bg-blue-50\b`            | `bg-active`                           |
| `bg-blue-900/30\b`        | `bg-active-dark` (drop the `dark:` prefix when paired) |
| `dark:bg-gray-900\b`      | `dark:bg-app-dark`                    |
| `dark:bg-gray-800/50\b`   | `dark:bg-surface-2-dark/50`           |
| `dark:bg-gray-800\b`      | `dark:bg-surface-dark`                |
| `dark:bg-gray-700\b`      | `dark:bg-hover-dark`                  |
| `dark:bg-gray-700/50\b`   | `dark:bg-hover-dark/50`               |

**Rule:** when you encounter `bg-white dark:bg-gray-800`, that's a card → use `bg-surface dark:bg-surface-dark`. When you encounter the outermost wrapper bg in `App.tsx` (already done) — `bg-app dark:bg-app-dark`. When in doubt, look at the surface hierarchy: app → surface → surface-2 → hover.

### 2b. Borders

| Find                          | Replace                                          |
|-------------------------------|--------------------------------------------------|
| `border-gray-200\b`           | `border-border-subtle dark:border-border-subtle-dark` |
| `border-gray-700\b`           | `border-border-subtle-dark` (drop the `dark:` prefix when paired) |
| `dark:border-gray-700\b`      | `dark:border-border-subtle-dark`                 |
| `border-gray-100\b`           | `border-border-subtle dark:border-border-subtle-dark` |
| `dark:border-gray-800\b`      | `dark:border-border-subtle-dark`                 |
| `border-gray-300\b`           | `border-border-default dark:border-border-default-dark` |
| `border-gray-600\b`           | `border-border-default-dark`                     |
| `dark:border-gray-600\b`      | `dark:border-border-default-dark`                |
| `border-blue-300\b`           | `border-accent`                                  |
| `dark:border-blue-600\b`      | `dark:border-accent-dark`                        |

### 2c. Text

| Find                          | Replace                                          |
|-------------------------------|--------------------------------------------------|
| `text-gray-900\b` (in markup) | `text-text-strong dark:text-text-strong-dark`    |
| `dark:text-white\b`           | `dark:text-text-strong-dark`                     |
| `dark:text-gray-100\b`        | `dark:text-text-strong-dark`                     |
| `text-gray-700\b`             | `text-text-body dark:text-text-body-dark`        |
| `dark:text-gray-200\b`        | `dark:text-text-body-dark`                       |
| `dark:text-gray-300\b`        | `dark:text-text-body-dark`                       |
| `text-gray-600\b`             | `text-text-body dark:text-text-body-dark`        |
| `text-gray-500\b`             | `text-text-muted dark:text-text-muted-dark`      |
| `dark:text-gray-400\b`        | `dark:text-text-muted-dark`                      |
| `dark:text-gray-500\b`        | `dark:text-text-muted-dark`                      |
| `text-gray-400\b`             | `text-text-faint dark:text-text-faint-dark`      |
| `dark:text-gray-600\b`        | `dark:text-text-faint-dark`                      |
| `text-gray-300\b`             | `text-text-faint dark:text-text-faint-dark`      |

### 2d. Accent / status

| Find                                                            | Replace                            |
|-----------------------------------------------------------------|------------------------------------|
| `bg-blue-600 hover:bg-blue-700`                                 | `bg-accent hover:bg-blue-700`      |
| `text-blue-600\b`                                               | `text-accent`                      |
| `text-blue-700\b`                                               | `text-accent`                      |
| `dark:text-blue-300\b`                                          | `dark:text-accent-dark`            |
| `dark:text-blue-400\b`                                          | `dark:text-accent-dark`            |
| `text-green-500\b`                                              | `text-status-ok`                   |
| `text-yellow-500\b`                                             | `text-status-warn`                 |
| `text-red-400\b`, `text-red-500\b`                              | `text-status-error`                |

### 2e. Acceptance — zero raw color in markup

```powershell
# Should return zero hits inside src/components/ and src/routes/
$paths = @("src\components", "src\routes")
foreach ($p in $paths) {
  Get-ChildItem -Path $p -Recurse -Include *.tsx | Select-String -Pattern '(bg|text|border)-(white|gray-\d|blue-\d|red-\d|green-\d|yellow-\d|amber-\d|teal-\d)' | Where-Object { $_.Path -notmatch "ui\\(Button|Card|Badge|Input|Skeleton|Dialog|EmptyState)\.tsx$" }
}
```

(The `ui/` primitives intentionally use raw classes in their internal `VARIANTS` maps — that's where the design lives. Routes and other components must use semantic tokens only.)

---

## Task 3 — Migrate to UI primitives (45 min)

For each route, replace inline button/input/card markup with the new primitives. This is the modifiability payoff — once done, a future redesign edits one file.

### 3a. Buttons

Find every `<button className="...">` in `src/routes/` and `src/components/Sidebar.tsx`. For each:

- If it has `bg-blue-600 ... text-white` → `<Button variant="primary">...</Button>`
- If it has `border ... hover:bg-...` → `<Button variant="secondary">...</Button>`
- If it's icon-only (`<button className="text-gray-400 hover:..."><X/></button>`) → `<Button variant="ghost" size="sm" leftIcon={<X size={13}/>} aria-label="Close" />`
- If it's a delete/destructive action → `<Button variant="danger">...</Button>`

Keep `disabled`, `onClick`, `title` props as-is. Drop className strings entirely (the primitive owns them).

### 3b. Inputs

Find every `<input type="text" className="...">`. Replace with `<Input>`. Examples:

```tsx
// OLD (Settings.tsx custom IDE add row)
<input value={...} onChange={...} placeholder="..." className="px-2 py-1.5 text-sm border ..." />

// NEW
<Input value={...} onChange={...} placeholder="..." size="sm" />

// OLD (Library.tsx top bar — has icon + clear button)
<div className="relative">
  <Search className="absolute ..." />
  <input ... className="..." />
  {query && <button onClick={...}><X/></button>}
</div>

// NEW
<Input
  value={query}
  onChange={(e) => setQuery(e.target.value)}
  leftIcon={<Search size={14} />}
  placeholder="Search or paste GitHub URL…"
  clearable
  onClear={() => setQuery("")}
  data-search-input="true"   {/* enables `/` shortcut */}
  className="w-72"
/>
```

**Important:** the `data-search-input="true"` attr makes the `/` keyboard shortcut work. Add it to Library and Marketplace search inputs.

### 3c. Cards

In `Library.tsx`, the skill card `<button>` becomes `<Card interactive onClick={...}>...</Card>`. Drop the className for the wrapper itself; keep the inner content.

### 3d. Badges

Anywhere you have a colored pill/chip (validation badge, source-type badge, scenario badge in top bars), use `<Badge variant="ok|warn|error|info|neutral">`. Examples:

```tsx
// Active scenario indicator (Library + Matrix top bar)
<Badge variant="info">{activeScenario}</Badge>

// Source type (Library card)
<Badge variant="neutral">{skill.source_type}</Badge>
```

The custom `ValidationBadge` component can be deleted after refactoring — `<Badge variant={status}>` covers it.

### 3e. Skeletons

Replace lone `<Loader2 className="animate-spin">` spinners on Library/Matrix initial loads with skeleton equivalents:

```tsx
// Library — replace the Loader2 fallback with:
<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 p-6">
  {Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)}
</div>

// Matrix — replace the loading state with:
<tbody>
  {Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} columns={detectedIdes.length} />)}
</tbody>
```

Inline operation spinners (e.g. inside a button after click) stay as `<Loader2 size={13} className="animate-spin" />` — they're already covered by the `Button loading` prop after migration.

### 3f. Empty states

Wherever there's a "your X is empty" block (Library, Matrix, Marketplace, Projects), use `<EmptyState>`:

```tsx
<EmptyState
  icon={BookOpen}
  title="Your library is empty"
  description="Add skills from the Marketplace, paste a GitHub URL, or create one."
  action={{ label: "New skill", onClick: handleNewSkill }}
/>
```

Delete the bespoke empty-state markup currently in each route.

---

## Task 4 — Search input wiring for `/` shortcut (5 min)

The `KeyboardHandler` listens for `/` and focuses any input with `data-search-input="true"`. Add this attribute to:

- `src/routes/Library.tsx` — main search/URL input
- `src/routes/Marketplace.tsx` — if you add a filter input later (skip if not present)

```tsx
<Input ... data-search-input="true" />
```

If using a raw `<input>` (you shouldn't be after Task 3), the same attribute works.

---

## Task 5 — Detail breadcrumb (10 min)

`SkillDetail.tsx` currently shows `<button onClick={navigate(-1)}><ArrowLeft/></button>` + skill name. Improve navigability with a small breadcrumb:

```tsx
<div className="flex items-center gap-2 text-small text-text-muted dark:text-text-muted-dark">
  <button
    onClick={() => navigate("/library")}
    className="hover:text-text-body dark:hover:text-text-body-dark cursor-pointer"
  >
    Library
  </button>
  <span>/</span>
  <span className="text-text-strong dark:text-text-strong-dark font-medium">{skillName}</span>
</div>
```

(Esc-to-go-back is a nice add: `useEffect` on Esc → `navigate("/library")`.)

---

## Task 6 — Scenario manager modal (20 min)

The Sidebar dropdown only supports CREATE. Add a small gear icon next to it that opens a `<Dialog>`-style modal listing each scenario with rename/delete buttons.

Suggested structure: a new `<ScenarioManager open={...} onClose={...} />` component. Inside, a list:

```tsx
{scenarios.map(name => (
  <div key={name} className="flex items-center gap-2 px-2 py-1.5 hover:bg-hover dark:hover:bg-hover-dark rounded-md">
    <span className="flex-1">{name}</span>
    {name !== "All Skills" && (
      <>
        <Button variant="ghost" size="sm" onClick={() => handleRename(name)}>Rename</Button>
        <Button variant="ghost" size="sm" onClick={() => handleDelete(name)}>Delete</Button>
      </>
    )}
  </div>
))}
```

`handleRename` calls `prompt({...})` then `renameScenario`. `handleDelete` calls `confirm({ danger: true })` then `deleteScenario`. Both refresh the scenarios list.

---

## Task 7 — Acceptance checklist run (15 min)

Run the design-system §9 checklist. Record any failures and fix.

- [ ] Zero `confirm(`/`prompt(`/`alert(` outside `components/ui/Dialog.tsx`
- [ ] Zero raw color classes (per Task 2e grep) outside `components/ui/`
- [ ] All buttons in routes go through `<Button>`
- [ ] Library and Matrix show skeletons on initial load
- [ ] All four routes have empty states
- [ ] ⌘1 / ⌘2 / ⌘3 / ⌘4 / ⌘, navigation works
- [ ] `/` focuses Library search
- [ ] Esc closes modals
- [ ] No `hover:scale-*` on cards (`Get-ChildItem ... | Select-String "hover:scale"` → 0)
- [ ] `cargo check` clean
- [ ] `npx tsc --noEmit` clean

---

## Task 8 — Commit and update HANDOFF (5 min)

```powershell
cd "L:\Projects\Skills App\ai-ide-hub"
git add -A
git commit -m "polish: design system applied — semantic tokens, UI primitives, keyboard shortcuts, dialog migration"
```

Update `HANDOFF.md` §5 to mark the polish phase done. Update §7 git log. Note any acceptance-criterion failures or deferred items at the bottom of §5.

---

## Notes / gotchas

- **Tailwind purges unused classes.** If a token isn't used anywhere yet, the class won't exist in production CSS. After Task 2, run `npm run build` to catch missing utilities (TypeScript won't catch them — they're strings).
- **Dialog Esc behavior:** `Dialog` already handles Esc internally. If you also add Esc-to-back in `SkillDetail`, make sure it doesn't fire while a Dialog is open. Easiest: check `document.querySelector('[role="dialog"]')` first.
- **ValidationBadge component:** can be deleted after migration to `<Badge>`. Don't forget to remove the file and its imports.
- **The `Card interactive` prop renders as a `<button>`.** That means `<Card interactive>` cannot contain another `<button>` (invalid HTML). For the Library card with hover-to-add buttons inside, either keep the outer as `<div>` with onClick + `cursor-pointer` + `tabIndex={0}` + `onKeyDown` for Enter, or split the click target.
- **For lucide-react icons inside Buttons:** use `size={13}` for `Button size="sm"`, `size={14}` for `size="md"`. Prevents icons from looking comically large.

---

*End of playbook.*
