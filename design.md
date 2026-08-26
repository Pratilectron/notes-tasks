# Notes & Tasks OS — design.md

Visual/UX spec for the **implemented** UI. Backend, API, and storage: `local_note.md`.

*Last updated: 2026-08-26*

---

## Source of truth

| What | Path |
|------|------|
| Shell / screens | `index.html` (`x-data="notesTasksApp()"`) |
| Tokens + Quill/context-menu CSS | `style.css` |
| Behavior / themes | `app.js` (`currentTheme`, `applyThemeClass`) |
| Tailwind runtime + theme bridge | `index.html` `<script> tailwind.config = …` |
| Icons | Phosphor (`assets/vendor/phosphor.js` + weight CSS) |
| PWA chrome | `manifest.json` (`theme_color` `#000000`, `background_color` `#0a0a0c`) |

Default document class: `html.vercel-dark`.

Product feel: flat tool UI (sidebar + board + notes), one accent (workspace color or theme text), monospace labels. Avoid decorative gradients, glass stacks, or marketing chrome.

---

## Color tokens

CSS variables on `:root` (light), `.dark` / `.vercel-dark`, `.system24`. Utility classes: `theme-bg-main|panel|card`, `theme-border`, `theme-text-main|sub|mute`, `theme-radius(-lg|-xl)`.

Tailwind aliases in config: `geist.foreground|background|secondary|tertiary|textSec|mute`, `edge`, `edgeHover`.

### Light (`:root` / `vercel-light`)

| Token | Value |
|-------|--------|
| `--bg-primary` | `#ffffff` |
| `--bg-secondary` | `#fafafa` |
| `--bg-tertiary` | `#f0f0f0` |
| `--border-color` | `#eaeaea` |
| `--border-hover` | `#cbcbcb` |
| `--text-primary` | `#000000` |
| `--text-secondary` | `#666666` |
| `--text-muted` | `#8e8e8e` |
| `--accent-color` | `#0070f3` |
| `--accent-text` | `#ffffff` |
| `--radius-base` | `8px` |

### Vercel dark (default)

| Token | Value |
|-------|--------|
| `--bg-primary` | `#000000` |
| `--bg-secondary` | `#0a0a0a` |
| `--bg-tertiary` | `#141414` |
| `--border-color` | `#1f1f1f` |
| `--text-primary` | `#ffffff` |
| `--text-secondary` | `#888888` |
| `--text-muted` | `#444444` |
| `--accent-color` | `#ffffff` |
| `--accent-text` | `#000000` |

### System24 (terminal)

| Token | Value |
|-------|--------|
| `--bg-primary` | `#030703` |
| `--border-color` | `#00ff00` |
| `--text-primary` | `#39ff14` |
| `--font-sans` | Fira Code |
| `--radius-*` | `0px` |
| Extra | `.crt-scanline` overlay, `.glow-text` |

User can override System24 phosphor via sidebar (`system24Config.color1/color2`, presets matrix/amber/vaporwave/cyberpunk/laser-blue). Injected as `#dynamic-sys24-styles`.

Workspace accent: per-workspace `color` on sidebar icon wells and some toasts — not a second global brand palette.

Danger: `.text-danger` `#ef4444` (System24 uses primary + underline instead).

Priority chips (Tailwind in markup): zinc / amber / orange / red at low opacity.

---

## Typography

| Role | Face |
|------|------|
| UI sans | `--font-sans`: Inter (Google Fonts `@import` in `style.css`), then system UI |
| Mono labels / IDs | `font-mono` → Fira Code, Courier New |
| System24 | Fira Code for `--font-sans` |

Scale used in chrome: `text-[8px]`–`text-[11px]` uppercase tracking for meta labels; `text-xs`/`text-sm` for body; task title `text-base` in drawer.

Phosphor: `.ph` / `.ph-duotone` ~`1.15rem`; `.sidebar-icon` `1.3rem`. Weights loaded: regular, thin, light, bold, fill, duotone.

---

## Layout tokens

- Full viewport app: `flex h-screen overflow-hidden`.
- Sidebar: desktop `w-64` / collapsed `w-16`; mobile `fixed w-64` drawer (`isMobile` = width `< 768`).
- Main: header + optional add-group strip + split **board | notes**.
- Notes pane width: `notesWidth` default **384px**, resize min **250px**, persisted `notes_os_pane_width`.
- Radius: `--radius-base` 8px (0 in System24).
- Overlays: dim `bg-black/70`–`/95`; task drawer slides from the right (`max-w-xl` full height).

### Z-index (implemented)

| Layer | z |
|-------|---|
| Context menu | `10000` (CSS) |
| System24 scanline | `9999` |
| Toasts | `160` |
| Boot splash | `120` |
| Login overlay | `100` |
| Onboarding | `95` |
| Account modal | `92` |
| Workspace / cleanup / task drawer / sidebar | `50` |

`[x-cloak] { display: none !important; }`

---

## Navigation / views

**Unauthenticated:** full-screen login/register card (`z-[100]`). Tabs LOG IN / SIGN UP; verify PIN step.

**Boot:** black splash until `auth.ready`.

**Authenticated chrome:**

1. **Sidebar** — workspaces list, add workspace, account, admin/superadmin blocks, theme switcher, System24 color tools, import, collapse.
2. **Top bar** — workspace name, global search, board/notes toggle (mobile), add column, urgent count.
3. **Board** (`viewMode === 'board'` or desktop) — Kanban columns (`groups`), cards, inline add-task, drag-drop.
4. **Notes** — list (filters **all / pinned / grouped**) + editor. Quill mount `#note-rt-editor-mount` stays in DOM (`x-show`); title/metadata `x-if="activeNote"`.
5. **Task drawer** — `editingTaskId`; metadata `x-if="editingTask"`; Quill `#task-rt-editor` stays mounted while drawer open.

**Modals:** new/edit workspace, account center (profile / security / admin / superadmin), onboarding, system cleanup, context menu (workspace, group, task, note, global).

Empty: “No Workspace Loaded” / “Workspace Required” until `workspaces.length > 0`.

---

## Component patterns

| Pattern | Implementation |
|---------|----------------|
| Buttons | Mono, small; primary often `bg-neutral-900` / inverted in dark |
| Inputs | Transparent or `theme-bg-main` + `theme-border`; focus `border-neutral-500` |
| Cards | `theme-bg-card` / panel; `.interactive-card` / `.note-list-card` slight translateY (disabled translate on System24 notes) |
| Toasts | Bottom-right, `theme-bg-card`, ~3.5s, `.animate-slide-up` |
| Context menu | `.context-menu-container` min 190px, 11px type, hover tertiary fill |
| Quill | Snow toolbar/container restyled to token borders/backgrounds |
| Scroll | `.custom-scroll` 6px; `.no-scrollbar` on dense lists |
| Drag | `.sortable-ghost` / `.sortable-drag` class names present |

Login card: dark, monospace, green active tab underline, white **INITIALIZE SYSTEM** CTA (as shipped).

---

## Responsive

| Break | Behavior |
|-------|----------|
| `< 768px` | `isMobile`; sidebar overlay + slide; `viewMode` board vs notes (not both) |
| `md+` | Persistent sidebar; board and notes side by side |

Header search dropdown `max-h-96`. Task drawer full-height from right on all sizes.

---

## Vendored / CDN assets

| Asset | Path |
|-------|------|
| Phosphor JS + fonts | `assets/vendor/phosphor.js`, `assets/vendor/phosphor/{weight}/` |
| Tailwind Play | `assets/vendor/tailwind.js` (console warns: not for production builds) |
| Quill | `assets/vendor/quill.js`, `assets/vendor/quill.snow.css` |
| Alpine | `assets/vendor/alpine.js` (defer) |
| Inter + Fira Code | Google Fonts `@import` in `style.css` (offline fallback: system / Courier) |
| App CSS | `style.css` |
| Icons | `icon.svg`, `icon-maskable.svg` |

Service worker precaches the `assets/vendor/` set (`notes-tasks-os-v7`). Network-first: `app.js`, `index.html`, `sw.js`.
