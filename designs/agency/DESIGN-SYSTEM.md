# GSP 3.0 design system: the specification for developers

> **Adopted from Nesil's repo on 15 Dec (Jovial):** this is the design specification for both prototypes. When a token, a component or a design rule changes here, update this file in the same commit.

This is the reference to build GSP 3.0 from. It covers, for every role and page of the prototype in `designs/agency/`:
- the foundations: type, colour, spacing, radius, sizes, elevation, motion and icons;
- the layout and grid;
- the page patterns;
- every shared component;
- the writing rules and accessibility.

Every value here is read from the code (5 Nov 2026). Where the code and this page disagree, **the code wins**; please report it so this page can be fixed. Section 12 lists the known gaps, each with its fix.

### How to use this page

- **Building a screen:** start from its role and page in section 8, follow the page pattern in section 4, then take each component's specs from section 5.
- **Looking up a value:** foundations are in section 2. Each colour table lists both light and dark values.
- **Each rule is written once.** Where a rule matters in more than one place, the other places point to it ("section 5.10").

### Keeping this page current

- **This file is the master copy.** The PDF (`docs/GSP-Design-System.pdf`) is made from it.
- **Change it in the same commit** whenever a token, a component or a design rule changes. That applies to designers, developers and Claude sessions alike.
- **Regenerate the PDF** after changing this file:
  1. once only: `pip install markdown` (Playwright's Chromium must also be installed, as for the browser tests);
  2. then, in `designs/agency`: `npm run build:design-pdf`.
- **Fixed gaps:** when a gap in section 12 is fixed, remove it and update the section it belongs to.
- **The Figma library** ([GSP Designs](https://www.figma.com/design/VvXKKKIZdxWwx9AuUEzBRL/GSP-Designs)) is built from the same code: the Color (Light and Dark) and Dimension variables, whose code syntax is the CSS variable; the text and effect styles; the 67 icons; the components with their variants; every role’s sidebar, notifications and announcements (Navigation); expandable pop-ups and confirmations (Overlays and Feedback); a Validation and Errors page (field states, messages, sign-in errors, banners, empty states); and an Inbox page (mail tags, the link or forward nudge). When a token, component, state or role changes here, change it there in the same task.

| Where | What |
| --- | --- |
| `src/styles/tokens.css` | Every design token, light and dark. **Use tokens, never raw values.** |
| `src/styles/base.css` | Reset, body type, focus ring, `.num`, `.vh`, the owner chip `.who` |
| `src/components/` | Shared components (section 5) |
| `src/shell/` | The app frame (`AppShell`) and the sign-in scene (`AuthScene`) |
| `README.md` | Every screen, state and control, page by page |
| `REVIEW.md` | Every agreed change, by page; open questions |
| `PLAN.md` | The numbered design decisions |

Open the prototype with `npm run build:artifact` and then open `dist-artifact/gsp-partner-portal.html`. Pick the role with **Role** at the bottom right. **Prototype** switches light and dark mode and the 390 px phone frame.

---

## Contents

1. [Principles](#1-principles)
2. [Foundations](#2-foundations): type, colour, spacing, radius, sizes, elevation, layers, motion, icons, glass
3. [Layout and grid](#3-layout-and-grid)
4. [Page anatomy](#4-page-anatomy)
5. [Components](#5-components)
6. [Patterns](#6-patterns): who has it, status, SLA, tiles, filters, tables, settings, confirmations, logs, mail threads
7. [Writing](#7-writing)
8. [Roles and pages](#8-roles-and-pages)
9. [Accessibility](#9-accessibility)
10. [Light and dark](#10-light-and-dark)
11. [Prototype-only: don't build](#11-prototype-only-dont-build)
12. [Known gaps to resolve](#12-known-gaps-to-resolve)

---

## 1. Principles

These come from the brief and the review meetings. Every screen follows them.

1. **Every screen says what to do now.** The summary and the next action come first; detail is one click away.
2. **Show who has it, in colour and words:**
   - amber is the agency (RP);
   - violet is GSP;
   - blue is the university.

   Colour never stands alone.
3. **The frame never changes with the state.** Tabs and sections stay in place; empty ones say so.
4. **People act, and the system moves the status.** There are no tickets to create.
5. **Warn, don't block.** Only hard rules stop an action, and every warning explains itself.
6. **Every automatic step is visible** in Logs, with who or what did it.
7. **Minimal for agencies.** No internal statuses or jargon.
8. **One component everywhere.** The same dropdown, pop-up, confirmation and table in every role (Decision 34).
9. **No tabs inside tabs** (a Decision). Record pages have **one** row of tabs.
10. **Every remove, delete, deactivate or unlink asks first.**

---

## 2. Foundations

### 2.1 Typeface

- **Family:** `--font-sans: "CircularXX TT", "Figtree", "Noto Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`.
  - **Production uses CircularXX TT**, which is licensed; add its `@font-face` files.
  - The prototype has no CircularXX files, so it shows **Figtree**, loaded from Google Fonts at weights 400, 500, 600 and 800, as a stand-in at the same sizes.
- **Tracking:** `--tracking: -0.01em` on the body and headings. Page titles tighten to `-0.022em`.
- **Weights:**
  - `--fw-book` 400: body text;
  - `--fw-medium` 500: labels, buttons, headings h1 to h4 by default;
  - `--fw-semi` 600: titles, emphasis, counts.

  Weight 800 is loaded but not used in the UI.
- **Numbers:** add class `.num` to every number in tables, counts, dates and money. It sets **lining figures at normal spacing** (`font-variant-numeric: lining-nums`), **never tabular figures** (Nesil, 20 Nov): CircularXX's tabular setting widens spaces, commas and full stops as well as digits, so "with no section below 18", "6.5" or "GBP 1,312.50" read with gaps between the words and figures. Don't use `tabular-nums` or `tnum` anywhere, except a box that holds one digit (the email code's boxes, a step number).
- **Body defaults** (`base.css`): `--t-body` on `--lh-body`, colour `--text-2`, antialiased, `text-rendering: optimizeLegibility`.
  - Headings use `text-wrap: balance`; paragraphs use `text-wrap: pretty`.

### 2.2 Type scale

| Token | Size / line height | px | Use |
| --- | --- | --- | --- |
| `--t-display` / `--lh-display` | 2rem / 2.5rem | 32 / 40 | Page title (h1). Drops to 1.625rem / 2rem (26 / 32) at a container width of 600 px or less |
| `--t-title` / `--lh-title` | 1.25rem / 1.75rem | 20 / 28 | Pop-up title, card title |
| `--t-subtitle` / `--lh-subtitle` | 1.0625rem / 1.5rem | 17 / 24 | Section and panel titles (h2), the one-line lead under the page title (line height 1.625rem), confirmation title |
| `--t-body` / `--lh-body` | 0.9375rem / 1.375rem | 15 / 22 | Body, buttons, nav items, switch and checkbox labels |
| `--t-input` / `--lh-input` | 1rem / 1.5rem | 16 / 24 | Text in inputs and dropdowns. **Keep it at 16 px so phones don't zoom.** |
| `--t-label` / `--lh-label` | 0.875rem / 1.25rem | 14 / 20 | Field labels, table cells, small buttons, chips, menus, facts |
| `--t-caption` / `--lh-caption` | 0.8125rem / 1.125rem | 13 / 18 | Hints, table headers, secondary lines in cells (`.cfg__sub`), notes |
| `--t-micro` / `--lh-micro` | 0.75rem / 1rem | 12 / 16 | Owner chips, document pills, group headers in lists (uppercase, `0.04em`) |

Other sizes in use:
- the record-page title is 1.625rem / 2.125rem (26 / 34), with `-0.015em` tracking, dropping to 1.375rem at 640 px or less;
- the numbers on tiles are 2rem / 2.25rem semibold with `-0.02em` tracking;
- the phone tab-bar labels are 0.6875rem / 0.875rem (11 / 14).

### 2.3 Colour: neutrals and brand

Each token has a light and a dark value; the app switches them by theme (section 10). Always use the token, never the hex code.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | `#F5F6F8` | `#0B0F17` | Page background |
| `--surface` | `#FFFFFF` | `#121823` | Cards, pop-ups, inputs |
| `--surface-2` | `#F0F2F5` | `#171F2C` | Sunk areas: table headers, pop-up footers, hovered rows, chip counts |
| `--surface-3` | `#E8EBF0` | `#1E2836` | Disabled primary buttons, pressed states |
| `--line` | `#E4E7EC` | `#232D3C` | Card borders, row dividers |
| `--line-strong` | `#CDD2DA` | `#364256` | Secondary-button and chip borders, decorative edges |
| `--line-input` | `#8A93A2` | `#5F6B80` | **Form control borders** (3.1:1 on white, WCAG 1.4.11) |
| `--text` | `#0B0F19` | `#F1F4F8` | Headings, values, strong text |
| `--text-2` | `#344054` | `#C9D0DA` | Body text, labels |
| `--text-3` | `#5D6676` | `#9AA4B4` | Meta text, hints, table headers (5.9:1 on white) |
| `--text-3-glass` | `#485061` | `#B4BDCA` | Meta text on glass (keeps 4.5:1 over the darkest glass) |
| `--placeholder` | `#6A7383` | `#7F899A` | Input placeholders, empty dropdowns |
| `--primary` | `#0E2C4C` | `#DCE8F7` | **Main buttons**, checked boxes, the current page in the pager. Navy, from the GSP logo blue. **In dark mode it turns light blue, so primary buttons invert** |
| `--primary-hover` | `#173F68` | `#FFFFFF` | Primary hover |
| `--primary-press` | `#0A2038` | `#C2D5EE` | Primary pressed |
| `--on-primary` | `#FFFFFF` | `#0B1F38` | Text on primary |
| `--primary-soft` | `#E8EFF7` | `#16263C` | Avatars, removable chips, ticked rows, inline actions |
| `--link` | `#1A4F86` | `#8EC0F2` | Links, link buttons, the active nav icon |
| `--focus` | `#2B7AB3` | `#6CA8E0` | Focus ring and focused input border |
| `--brand-red` | `#EE2C3C` | `#FF4A5A` | upGrad red: **the logo only** (and brand phrases) |
| `--brand-red-text` | `#BE2330` | `#FF7A86` | Red text at small sizes, such as the required `*` |
| `--logo-red` | `#FF0031` | `#FF2D4F` | From the official logo file |
| `--gsp-1…4` | `#AC225E` `#5E2D77` `#2B7AB3` `#04A5CB` | `#E0508C` `#A274E0` `#4FA3E0` `#36C9E6` | The GSP logo gradient. **Logo only:** keep it away from the owner chips |
| `--switch-on` | `#0E2C4C` | `#4F8FD6` | A switch that's on |
| `--switch-off` | `#E3E7ED` | `#263042` | A switch that's off (with `--switch-off-line` `#8A93A2` / `#5F6B80`) |
| `--scrim` | `rgba(11,15,25,.48)` | `rgba(3,6,12,.66)` | Behind pop-ups |

### 2.4 Colour: who has it (owner colours)

The brief's rule: **amber is the agency, violet is GSP, blue is the university.** Always pair the colour with words ("With you", "With GSP", "With the university"). Each owner colour has four tokens.

| Owner | Theme | Text `--x` | Background `--x-bg` | Line `--x-line` | Dot `--x-dot` |
| --- | --- | --- | --- | --- | --- |
| Agency / RP (`you`) | Light | `#8F4E00` | `#FFF1DB` | `#F2C27E` | `#E08A00` |
| | Dark | `#F6B95C` | `rgba(224,138,0,.16)` | `rgba(246,185,92,.36)` | `#F2A23A` |
| GSP (`gsp`) | Light | `#5B33A6` | `#F1EBFC` | `#D5C4F5` | `#7C4DDB` |
| | Dark | `#C2A6F6` | `rgba(124,77,219,.2)` | `rgba(194,166,246,.34)` | `#A27CEE` |
| University (`uni`) | Light | `#1A55AE` | `#E5EFFC` | `#BCD3F5` | `#2F74E0` |
| | Dark | `#8DBBF7` | `rgba(47,116,224,.2)` | `rgba(141,187,247,.34)` | `#5A97EE` |

How the four tokens are used:
- text sits on the `-bg`;
- the dot uses `-dot`;
- borders and selected tiles use `-line`.

Do not use amber or violet for anything else, such as warnings, decoration or AI. That's why "Due soon" pills are grey with a red dot.

### 2.5 Colour: status

| Status | Theme | Text | Background | Line | Dot |
| --- | --- | --- | --- | --- | --- |
| Done, OK, verified, on track (`ok`) | Light | `#17703F` | `#E3F4EA` | `#A9DABD` | `#2E9E5B` |
| | Dark | `#74D7A0` | `rgba(46,158,91,.18)` | `rgba(116,215,160,.34)` | `#4CC183` |
| Problem, breached, error, danger (`bad`) | Light | `#B4231B` | `#FDECEA` | `#F4B8B2` | `#E5483B` |
| | Dark | `#FF968C` | `rgba(229,72,59,.18)` | `rgba(255,150,140,.36)` | `#F26B5F` |
| Neutral, ended, paused, completed (`neutral`) | Light | `#5D6676` | `#EEF0F3` | | `--line-strong` |
| | Dark | `#A9B2C1` | `rgba(154,164,180,.14)` | | `--line-strong` |

Red is for errors, breaches and destructive actions. Green is for done, and for the "Mark as completed" action.

### 2.6 Colour: AI (GSP Assist)

AI has its own look, so it never reads as the brand navy or an owner colour. Always label it with text.

- **Gradient:** `--ai-grad` is `linear-gradient(120deg, s1, s2 38%, s3 72%, s4)` (magenta, plum, blue, cyan).

  | Token | Light | Dark |
  | --- | --- | --- |
  | `--ai-s1` … `--ai-s4` (gradient stops) | `#C2246B` `#7A2E91` `#2F6FD0` `#0AA6C9` | `#F05A9B` `#B07CF0` `#5AA2F5` `#3FD3EC` |
  | `--ai` (small text) | `#7E2470` | `#F0A6DB` |
  | `--ai-bg` | `#F8EEF6` | `rgba(194,36,107,.16)` |
  | `--ai-line` | `#E6C6E0` | `rgba(240,166,219,.3)` |

- **Gradient text:** `--ai-grad-text`.
- **Surfaces:** a pastel aurora (`--aur-*`, `--ai-base`) under light liquid glass (`--ai-glass*`).
- **The chat frame:** `--chat-bg`, `--chat-bezel`, `--chat-rim`, `--chat-glass`.
- **Working state:** show one for anything slower than about 400 ms ("Reading agreement…").

### 2.7 Spacing

The upGrad uG scale. Use only these values: `--sp-2` 2, `--sp-4` 4, `--sp-6` 6, `--sp-8` 8, `--sp-10` 10, `--sp-12` 12, `--sp-16` 16, `--sp-20` 20, `--sp-24` 24, `--sp-32` 32, `--sp-40` 40, `--sp-48` 48, `--sp-64` 64.

`--sp-14` is **not** defined. The code writes `var(--sp-14, 14px)` for table cells and chips. Either add the token or keep the fallback.

| Where | Spacing |
| --- | --- |
| Label to control, inside a field | 6 |
| Between fields in a form | 16 vertical, 16 to 20 horizontal |
| Inside a card or section | 20 to 24 (16 on phones) |
| Between cards and sections on a page | 16 to 24 (section 3.5) |
| Page title to its lead | 6 |
| Buttons in a row | 8 to 12 |

### 2.8 Radius

| Token | Value | Use |
| --- | --- | --- |
| `--r-ctl` | 12 px | Inputs, dropdown fields |
| `--r-sm` | 12 px | Small cards, tiles, dropdown lists, multi-select panels |
| `--r-card` | 16 px | Cards, menus |
| `--r-lg` | 24 px | Pop-ups, confirmations, the sidebar, flyouts |
| `--r-pill` | 999 px | Buttons, chips, pills, tabs, nav items, the tab bar |

Smaller fixed radii also appear:
- 10 px on menu items, pager buttons and toast icons;
- 6 px on dropdown options and inline actions;
- 5 px on checkboxes;
- 14 px on toasts and the record-head mark;
- 28 px on the top corners of bottom sheets;
- 32 px on the sign-in panel.

### 2.9 Sizes

| Token | Value | Use |
| --- | --- | --- |
| `--h-input` | 48 px | Text inputs, dropdowns, multi-selects (44 px inside filter bars and tables) |
| `--h-btn` | 44 px | Buttons |
| `--h-btn-sm` | 36 px | Small buttons |
| `--sidebar-w` | 272 px | The sidebar |

Other sizes:
- icon buttons are 32 px, with a 44 px tap target;
- nav items are 42 px;
- chips are 36 px (40 in view switchers, 44 in toolbars);
- tabs are 40 px;
- pager buttons are at least 36 px;
- checkboxes are 20 px;
- the switch is 38 × 22;
- avatars are 36 px;
- the phone tab bar is 56 px.

### 2.10 Elevation

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--shadow-xs` | `0 1px 2px rgba(9,30,66,.06), 0 2px 6px rgba(9,30,66,.04)` | `0 1px 2px rgba(0,0,0,.4)` | Cards, tiles, the theme-toggle thumb |
| `--shadow-card` | `0 2px 4px rgba(9,30,66,.04), 0 12px 32px rgba(9,30,66,.06)` | `0 1px 2px rgba(0,0,0,.3), 0 12px 32px rgba(0,0,0,.28)` | Selected tiles, raised cards |
| `--shadow-pop` | `0 18px 48px rgba(9,30,66,.16), 0 2px 8px rgba(9,30,66,.06)` | `0 18px 48px rgba(0,0,0,.5), 0 2px 8px rgba(0,0,0,.3)` | Pop-ups, menus, dropdown lists, confirmations |
| `--input-glow` | `0 0 0 4px rgba(43,122,179,.14)` | `0 0 0 4px rgba(108,168,224,.2)` | Focused input (red version `0 0 0 4px var(--bad-bg)` when invalid) |

Light shadows are navy-tinted and soft; dark ones are black and stronger. The primary button's hover adds `0 8px 24px rgba(14,44,76,.18)`.

### 2.11 Layers (z-index)

| Layer | z-index |
| --- | --- |
| Shell content | 0 to 8 |
| Phone top bar, tab bar | 20 |
| Inline combobox lists (country, city, search pick) | 30 |
| **The overlay layer `#layer`** (pop-ups, dropdown lists, menus, flyouts) | 60 |
| Confirmation (inside `#layer`, above pop-ups) | 2 within the layer |
| Toast | 70 |
| Multi-select panel | 80 |
| Skip link | 100 |
| Prototype controls (don't build) | 200 |

**Pop-ups, dropdown lists, menus and the multi-select panel render into `#layer`,** a `position: fixed; inset: 0` element at the end of the app. That way they're never clipped by a card or a scrolling table.

### 2.12 Motion

From the animation library: fast and calm, transform and opacity only, built with `motion/react`.

- **Tokens:**
  - durations: `--dur-1` 120 ms, `--dur-2` 200 ms, `--dur-3` 320 ms;
  - easing: `--ease-out` `cubic-bezier(.2,.8,.2,1)` is the default; also `--ease-in` `(.4,0,1,1)` and `--ease-in-out` `(.65,0,.35,1)`.
- **Values used in code:**

  | What moves | Duration | How |
  | --- | --- | --- |
  | Page (route) change | 0.28 s | scale 0.995 |
  | Section change | 0.22 s | y 8 → exit y −4 |
  | Pop-up | 0.32 s | side panel from x 40; centred from y 12 at scale 0.97; modal from y 18; phone from y 48 |
  | Pop-up scrim | 0.24 s | fade |
  | Confirmation | 0.2 s | scrim 0.18 s |
  | Menus, flyouts | 0.18 s | exit 0.12 s |
  | Toast | 0.22 s | from x −12 at scale 0.98 |
  | Dropdown list | `--dur-2` | from y −4 at scale 0.99 |
  | Nav and tab lens | spring | stiffness 520, damping 40 to 42 |
  | Switch knob | 420 ms | spring `cubic-bezier(.3,1.5,.5,1)` |

- **Reduced motion is respected everywhere:**
  - `useReducedMotion()` switches to opacity only, or duration 0;
  - `base.css` cuts every CSS animation and transition to 1 ms under `prefers-reduced-motion`.
- **Peaks** (submitted, offer, enrolled, payout) get one considered moment (`Celebrate`). Everything else stays quiet.

### 2.13 Icons

- One set, in `components/Icon.tsx` (`<Icon name size />`):
  - 24 px viewBox, 1.6 stroke, round caps, `currentColor`;
  - 20 px by default (14 to 18 in small buttons, 22 in the tab bar);
  - always `aria-hidden`; the button or link carries the words.
- **The 67 names:** check, checkCircle, lock, chevronDown, chevronRight, sort, arrowRight, arrowLeft, mail, phone, chat, info, alert, close, search, file, building, user, clock, shield, edit, refresh, sun, moon, monitor, mobile, sliders, upload, globe, wallet, people, home, doc, share, copy, cap, eye, eyeOff, key, partner, logout, capslock, plus, folder, download, minus, trash, image, grip, external, expand, collapse, more, attach, pin, calendar, award, star, briefcase, bell, tag, inbox, archive, reply, forward, send, megaphone.
- **Common uses:**
  - plus: Add or Create;
  - edit: Edit;
  - close: remove or close;
  - more: the ⋯ menu;
  - check: My work, Save Changes;
  - download: CSV;
  - bell: notifications;
  - megaphone: announcements.

### 2.14 Liquid Glass

Glass is used in the **frame only**:
- sign-in and registration;
- the sidebar;
- the phone top bar and tab bar;
- the bell and megaphone circles;
- the account menu;
- GSP · Admin's flyout;
- the dashboard filter card on Overview, Admissions and Sales (7 Dec, Nesil): the control layer over the page, so it fits PLAN decision 9. It uses the `.glass` recipe with a lighter tint and a faint blue-to-rose cast (light `rgba(255,255,255,.58)` → `rgba(236,240,255,.4)` → `rgba(255,236,241,.44)`), radius 28 and a `GlassRim`. The fields in it are translucent pills (white 78% → 44%, a white top edge and a 1px ring at `rgba(80,90,150,.26)`) with **no blur of their own** (no glass on glass). Under reduced transparency or more contrast, the card and its fields turn solid.

Content areas stay solid white cards.

- **Spec** (`components/glass.css`):
  - tint `rgba(255,255,255,.78)` with `blur(28px) saturate(1.6) brightness(1.1)` (the sidebar uses `.5` with `blur(24px) saturate(1.8)`);
  - a 1.5 px gradient rim (`GlassRim`);
  - dark tint `rgba(18,24,36,.66)`.
  - `.glass--clear` is for use over photos only.
- **Fallback:** a solid `--surface` with a `--line-strong` ring under `prefers-reduced-transparency`, `prefers-contrast: more`, or when a browser has no `backdrop-filter`.
- Glass overrides `--text-3` with `--text-3-glass` to keep contrast.

---

## 3. Layout and grid

### 3.1 The frame (`AppShell`)

**Wide** (container wider than 900 px):
- **Grid:** `calc(var(--sidebar-w) + var(--sp-12)) minmax(0, 1fr)`, so a 284 px column plus the page.
- **Sidebar:**
  - a glass panel, 272 px wide;
  - sticky at top 12, height `calc(100dvh - 24px)`, margin `12px 0 12px 12px`;
  - padding `24px 16px 16px`, radius 24.
- **Inside the sidebar, top to bottom:**
  1. the brand lockup (34 px high), with the role's label beside the logo;
  2. a divider;
  3. the nav, with 2 px between items. Each item is 42 px high, with 12 px padding, a pill shape, `--t-body` text and a 20 px icon. The current page sits on a sliding glass "lens", with its icon in `--link`. In every role **Students comes before Applications** (11 Nov);
  4. the account menu and the theme toggle at the foot.
- **Top strip:** the bell and megaphone in their own 44 px glass circles at the top right.
  - Padding `16px 40px 8px 32px`, so the strip is 68 px high.
  - **The page scrolls under the strip, not behind it,** fading at its top edge (`mask-image: linear-gradient(to bottom, transparent, #000 16px)`).
- **Page padding** (`.shell__scroll`): top 16, bottom 64, left 32, right 40, with safe-area insets.

**Narrow** (container 900 px or less; phones and tablets):
- The sidebar and strip are hidden.
- **Top bar:** sticky, glass, about 60 px high, with a 28 px lockup and the bell and megaphone at 36 px.
- **Page padding:** top 20, bottom 24, sides 16.
- **Tab bar:** floating glass at the bottom, 12 px in from the edges, pill-shaped.
  - It always holds **five** tabs, each 56 px high, with a 22 px icon and an 11 px label.
  - Each role's five are listed in section 8.

**Responsive rules use container queries** (`@container app (max-width: …)`) on `.app`, so the layout follows the app's width rather than the window's. **Keep `.app { container: app / inline-size }`.** In the prototype it lives in `proto/stage.css`; move it into the product CSS.

### 3.2 Page widths

| Max width | Pages |
| --- | --- |
| 760 px | RP Admin's simple sections (`.page`) |
| 1160 px | Home, Students, Find courses, the student record (`.home`, `.stu`, `.find`, `.record`) |
| 1240 px | Applications, the application page, and every GSP · Institution, Admin and RP Ops page (`.apps`, `.aapp`, `.ipage`) |
| None | RP Admin's Profile (`.page--full`), Inbox (`.mbx`) |

### 3.3 Breakpoints

**Container breakpoints** (the main ones, measured on the app's width):

| ≤ width | What changes |
| --- | --- |
| 1420 | Students and Applications tables tighten; the application side column narrows to 290 px |
| 1360 | Course facts go to 3 columns |
| 1280 | The application row's destination becomes a flag only |
| 1180 | Application tools go to 3 columns; the application body and header stack |
| 1100 | Home grid → 1 column; Find courses filters move into a bottom sheet; the student record goes to 1 column (its side nav becomes horizontal); config grids → 1 column |
| **900** | **Phone frame: top bar and tab bar; pop-ups become bottom sheets; the toast moves** |
| 760 | Students table → cards; owner tiles → 2 columns; filters → 2 columns; the record header reflows |
| 700 | Simple tables become blocks; 2-column forms in tables → 1 column |
| 600 | Titles shrink to 26/32; 2-column forms → 1 column; confirmations dock at the bottom with buttons sharing the width; 3-up tiles → 1 column |

**Viewport (`@media`) breakpoints:**
- 480, 560 and 640 px: small components;
- 600 px: Admin's Work forms;
- 900 px: My work tiles → 1 column;
- 1100 px: wide tables get a `min-width` and scroll sideways.

A few `@media` rules follow the window, not the phone frame (section 12).

### 3.4 Grids

- **Two-column forms:** `repeat(2, minmax(0, 1fr))`, going to one column on phones.

  | Class | Gap | One column at |
  | --- | --- | --- |
  | `.grid2` | 20 / 16 | 600 |
  | `.iform__grid` | 16 | 640 |
  | `.wk-form` | 16 / 20 | 600 |
  | `.ops-form--2` | 16 / 20 | |

  A full-width field spans both columns (`.wk-form__wide`, `grid-column: 1 / -1`).
- **Page with a side column:** Home `1fr 320px` (gap 24); Announcements `1fr 320px`; the student record `276px 1fr` (gap 20).
- **Tiles:**
  - owner tiles: `repeat(4, 1fr)`, gap 12;
  - status tiles: `repeat(auto-fit, minmax(180px, 1fr))`;
  - My work tiles: `repeat(3, 1fr)`, gap 16.
- **Facts (label and value):** `repeat(auto-fill, minmax(min(100%, 240px), 1fr))`, gap 12 / 20.
- **Card lists:** `auto-fill minmax(...)`, from 180 px (types) up to 400 px (files).

### 3.5 Vertical rhythm

| Between | Spacing |
| --- | --- |
| Blocks on a list page (`.stu`, `.find`, `.ipage`, `.mbx`) | 20 |
| Blocks on a record or settings page (`.irecord`, `.record`, `.cfg`, `.irpanel`) | 16 |
| Blocks on an RP section page (`.page`) | 24 |
| Home: head to content | 32 (24 at 900 or less) |
| Home: main column | 24 (20 at 600 or less) |
| Home: side column | 16 |
| Page head: title to lead | 6 |
| Page head: titles to actions | 16 / 24 |

### 3.6 Card padding

- `.card` itself has no padding. Its parts set it:
  - surface background, 1 px `--line` border, radius 16, `--shadow-xs`.
- **24:** onboarding cards, the agreement card, confirmations, pop-up bodies.
- **20 / 24:** sections (`.irsec`), record heads (`.irhead`), the home summary.
- **20:** settings panels (`.cfg__panel`).
- **16:** small tiles and stats.
- **Phones:** 16 to 20.
- **Tables:**
  - the toolbar is 16 / 20 / 12;
  - cells are 14 / 12, with 20 on the first and last columns;
  - headers are 10 / 12 on `--surface-2`;
  - the pager bar is 12 / 20.

---

## 4. Page anatomy

### 4.1 The page head (every page)

`PageHead({ title, lead, children })`, in `institution/records/parts.tsx`:

```
[ h1 Title                          ]          [ Secondary ] [ + Main action ]
[ One-line lead, what the page is for ]
```

- **Title:** `.page__title`, `--t-display`, semibold, `-0.022em`.
- **Lead:** `.stu__lead`, `--t-subtitle`, line height 1.625rem, `--text-2`, at most 60ch. It's **one line**, never a paragraph.
- **Actions:** on the right (`margin-left: auto`), with 8 px between them. **The main action comes last** and is a primary button with an icon, such as "+ Create Queue".
- **Layout:** the head uses flex with `align-items: flex-end`.

### 4.2 List pages

Example: Recruitment partners, Applications, Students, My work. Top to bottom:

1. The page head.
2. **Tiles** that count and filter: `Tiles` / `.atiles`. They are toggle buttons with `aria-pressed`; clicking the active tile again clears it.
3. **One card** (`.card.stable`, padding 0) holding:
   - **the toolbar** (`.stools`):
     - a search box (`.ssearch`, 200 to 300 px);
     - filters, each a `Filter` / `MultiPick`, 44 px high, 130 to 190 px wide;
     - on the right, "Export as CSV" where the list is exported;
     - a count ("N partners").
   - **the table** (`.itab`, section 5.17);
   - **the pager:** **20 rows a page**, "Showing 1–20 of N", the first and last pages, the current page ±1, and the current page in navy.
4. **No results:** `NoMatch`, "No {things} match" with a **Clear filters** button.

### 4.3 Record pages

Example: a partner, university, course, recruitment partner or Master Partner.

1. A **back link** (`.rback`).
2. The **header card** (`RecordHead`, `.irhead`):
   - a 52 px mark;
   - the name (26 / 34);
   - key facts;
   - the status pill and "Last updated by … on …" on the right.
   - a status action may sit beside the pill (14 Dec, `.ops-suspend`): a small secondary button, its label and icon in `--bad` when it takes something away (Suspend RP, `lock`), plain when it puts it back (Make active again, `refresh`); each asks first with `Confirm` (red for Suspend). Shown only to the role that may do it (feature `rp.suspend`, GSP · Admin).
3. **One row of tabs** (`RecordTabs`, section 5.14). **Never tabs inside tabs.**
   - When a page holds several pages that have tabs of their own (a role's **Dashboard**, 14 Dec), pick between them with a labelled `SelectMenu` above the page (`.rdash__pick`: the label, a 260 px dropdown, then the access in caption grey with an eye or pencil), never a second row of tabs.
4. The tab's **sections** (`Section`, `.card.irsec`), each with an h2 title, a note and an action on the right.
5. Each section reads as **Facts** until **Edit** (section 6.7).
6. **Logs** is the last tab or a fold: a timeline of who did what and when.

### 4.4 Settings pages (GSP · Admin)

1. The page head, in Title Case.
2. **Panels** (`Panel`, `.card.cfg__panel`): a title (subtitle size, semibold), a note (`--t-label`, `--text-3`), and an action on the right.
3. **The panel is read-only until Edit** (the rule is in section 6.7; the component is `EditActions` in `admin/config/parts.tsx`).
4. Under the panel, **Logs (N)**: a fold with the last 10 changes (section 6.9).

### 4.5 Pop-ups

**Every pop-up is a `Sheet`, almost always centred.** Its rules, sizes and behaviour are in **section 5.10**, and confirmations are in **section 5.11**. On a page, a pop-up opens from the button that names it ("Create Queue", "Edit", "Assign").

### 4.6 Empty states

- **Nothing yet:**
  - a short title ("Nothing assigned to you");
  - a line saying where things come from ("New tasks appear here when a task rule fires.");
  - centred, padded 40 / 20 to 24.
- **No match:** "No {things} match" and **Clear filters** (`NoMatch`, `.snone`).
- **First run** (Applications): a path of owner-coloured stops explaining the stages (`.aempty`).
- **Empty sections stay in place** and say so; never hide them.

---

## 5. Components

All of these live in `src/components/` unless a path is given. CSS class prefixes follow each name.

### 5.1 Button: `Button` (`button.css`, `.btn`)

- **Props:** `variant` (`primary` by default, `secondary`, `ghost`, `link`), `size` (`md`, `sm`), `loading`, `block`, `iconLeft`, `iconRight`. The `type` defaults to `button`.
- **Base:**
  - height `--h-btn` 44, padding `0 24px`, radius pill, 1 px transparent border;
  - `--t-body` medium text, 8 px gap to the icon;
  - pressing scales it to 0.98.
- **Small:** 36 high, padding `0 16px`, `--t-label`.
- **Block:** full width.

| Variant | Background | Text | Border | Hover | Disabled |
| --- | --- | --- | --- | --- | --- |
| **primary** | `--primary` | `--on-primary` | none | `--primary-hover` + shadow | `--surface-3` / `--text-3` |
| **secondary** | `--surface` | `--text` | `--line-strong` | border `--text-3`, bg `--surface-2` | text `--text-3` |
| **ghost** | transparent | `--text` | none | bg `--surface-2` | text `--text-3` |
| **link** | none, auto height, padding `2px 0` | `--link` | none | underline at `currentColor` | |

- **Loading:** the button is disabled with `aria-busy`, and a 16 px spinner (700 ms) replaces the left icon.
- **Rules:**
  - **one primary button per area**;
  - Cancel is always secondary;
  - destructive confirmations say what they do ("Delete Queue"), not "OK".
- **Icon-only button (`.icon-btn`):** 32 × 32, pill, `--text-3`.
  - Hover: `--surface-2` background with `--text`.
  - It has a **44 px tap target** (`::after inset -6px`) and needs an `aria-label`.
- **Table headers are in sentence case** (21 Dec: the Documents table's File name, Added by, Added on), like every other label.
- **Row actions in tables:** link buttons (Edit, Reassign, Assign). Admin's simple lists (Course Tags, Program Levels and Study Areas, Grade Conversion; 21 Dec, as Nesil's) end each row with its actions as words in the last cell (`LinkActs` in `admin/config/parts.tsx`, `.cfg__linkacts` / `.cfg__linkbtn`): Rename or Edit, then Deactivate in `--bad` (Reactivate in link blue); each button's accessible name adds the row (“Rename Major city”). Tables with more than two actions keep the ⋯ menu.
  - "Mark as completed" is a link button in **`--ok` green**.
  - When there are two actions, they stack on two lines, aligned right.

### 5.2 Field: `Field` (`forms.tsx` / `forms.css`, `.field`)

- **Props:** `id`, `label`, `optional`, `required`, `hint`, `error`, `success`.
- **Layout:** a grid with 6 px between the label, the control and the message.
- **Label:** `--t-label` medium, `--text-2`.
  - Required fields add a `*` in `--brand-red-text`, plus a visually hidden "(required)".
- **Hint or message:** `--t-caption`, `--text-3`.
  - An error is `--bad` with the alert icon and `role="alert"`.
  - Success is `--ok` with the checkCircle icon.
- **Ids:** `${id}-hint` and `${id}-error`, wired through `aria-describedby` (the `describedBy()` helper).
- **Errors show after the first submit,** not while the person is typing.

### 5.3 Text input: `TextInput` (`.control`)

- **Box:** 48 high, `--surface` background, 1 px `--line-input` border, radius 12.
- **Input:** padding `0 16px`, `--t-input` (16 px), `--text`, placeholder in `--placeholder`.
- **Optional parts:** a leading icon (`--text-3`) and trailing items, such as `.inline-action` (36 high, `--primary-soft`, `--link`) or a copy button.

| State | Look |
| --- | --- |
| Hover | border `--text-3` |
| **Focus** | border `--focus` + `--input-glow` |
| Invalid | border `--bad-dot`; when focused, a glow of `--bad-bg` |
| Valid | border `--ok-dot` |
| Disabled, read-only | `--surface-2` background; disabled uses a `--line` border and `--text-3` text |

- **There's no shared Textarea:** use `.control` with `height: auto`, a `min-height` of 84 px and `resize: vertical`.

### 5.4 Dropdown: `SelectInput`, `Dropdown`, `SelectMenu` (`SelectMenu.tsx`, `combobox.css`, `.smenu` / `.cbx__*`)

**Never use the browser's own select list.**

- **API:** `SelectInput` is written like a native select (`<option>`, `<optgroup>`, `value`, `onChange(e)`).
  - It renders a button, plus a hidden native `<select class="dd__native">` that holds the id, the value and the change event.
  - The visible button's id is `#<id>-field`.
- **Field:** like `.control`, 48 high, `--t-input`, a chevron on the right (12 px in), `--placeholder` when empty.
  - When open: a `--focus` border with the glow, and the chevron rotated 180°.
- **List:**
  - a white panel, padding 6, 1 px `--line` border, radius 12, `--shadow-pop`;
  - at most 300 to 320 px high;
  - as wide as the field, and at least 200 px;
  - it drops from the field, and opens upward when there's under 220 px below.
- **Options:** at least 40 high, padding `0 10px`, radius 6.
  - The highlighted option is `--surface-2`.
  - The picked one is medium weight with a `--link` tick.
  - Group headers are uppercase `--t-micro` in `--text-3`.
- **Keyboard:**
  - ↓, ↑, Enter or Space opens it;
  - arrows move, skipping disabled options;
  - Home and End jump;
  - typing jumps to a match;
  - Enter picks;
  - **Escape closes the list only** (it never closes the pop-up behind it);
  - Tab or a click outside closes it.
- **It renders into `#layer`.**
- **Long lists** use the searchable version: `CountryCombobox`, `CityCombobox`, `SearchPick`.

### 5.5 Searchable pickers: `CountryCombobox`, `CityCombobox`, `SearchPick` (`.cbx`)

All three are editable comboboxes (ARIA 1.2). Typing filters the list; arrow keys move; Enter or a click picks; **Escape puts back the last pick**.

- **Country:** the main markets first, then every country in groups. It also matches dial codes.
- **City:** lists the country's cities with their state, and picking one fills the state. A city that isn't listed can still be kept ("Use '…'").
- **SearchPick:** a generic `{ value, label, note }` list. Prefix matches come first. It's used for picking a person, for example to assign a task.
- **The list is inline** (absolute, z 30), not in `#layer`. Give the pop-up enough room: an assign pop-up's body has a minimum height of 340 px.

### 5.6 Multi-select: `MultiPick` (`multipick.css`, `.imp`)

Use it wherever several values can be picked: filters, members, countries.

- **Props:** `id`, `label`, `value[]`, `options[]`, `onChange`, `empty` (what an empty field shows, such as "All queues" or "Anyone"), `search`, `all`; since 14 Dec `labels` and `notes` (maps by value) when the values are IDs: a row shows its label, with the note in `--text-3` caption on the right (the Inbox's Link list: "Priya Raman · Deakin University" … GSP-24102), the field sums up by value (the IDs), and the search matches all three; `invalid` and `describedBy` as on `SelectMenu`.
- **Field:** a `.control`, at least 48 high (44 in filter bars), the value in `--t-label`. It reads "A, B" or "A, B and N more", and shows `empty` in `--placeholder` when nothing is picked.
- **Panel:**
  - fixed position, z 80, at least 260 wide;
  - padding 10, 1 px `--line-strong` border, radius 12;
  - an optional search box (36 high);
  - checkbox rows, each at least 34 high, with a list at most 220 px high;
  - footer links **Clear** and **Done**.
- **Behaviour:** renders into `#layer`. Escape closes it and returns focus. Unticking doesn't ask first.

### 5.7 Switch: `Switch` (`.switch`)

- A `role="switch"` button.
- The label is on the left (`--t-body`, `--text-2`) and the switch on the right.
- **Track:** 38 × 22, pill-shaped.
  - Off: `--switch-off` with a `--switch-off-line` ring.
  - On: `--switch-on` (navy).
- **Knob:** 18 px, white, sliding 16 px on a 420 ms spring.
- **Tap target:** 44 × 32.
- **Use it for on and off** (a task rule, a setting). It saves straight away and logs the change.

### 5.8 Checkbox: `Checkbox` (`.check`)

- The native input is visually hidden.
- **Box:** 20 × 20, radius 5, a 1.5 px `--line-input` border.
  - Checked: `--primary` with a `--on-primary` tick.
- **Label:** `--t-body`, `--text-2`, 12 px from the box. An optional hint sits under it in `--t-caption`.
- **In tables** it's the first column (52 px wide), with an empty label and a visually hidden "Tick …".
  - The header checkbox ticks **every open row shown, across pages**.
  - Ticked rows turn `--primary-soft`.

**Radio buttons** have no shared component yet: use 18 px native inputs with `accent-color: var(--primary)` (`.cfg__radios`).

### 5.9 Phone number: `PhoneInput` (`phone.css`)

One `.control` holding:
- a dial-code dropdown, with a list at least 300 wide grouped into "Where most partners are" and "All countries"; its button shows the country's flag (3 Dec: an emoji from the ISO code, 18 px) before the code, and a shared code shows its most likely country (+1 the United States, +44 the United Kingdom);
- a number field (`type="tel"`, digits, spaces and dashes only).

### 5.10 Pop-up: `Sheet` (`sheet.css`, `.sheet`)

- **One at a time** (3 Dec, `popStack.ts`, `usePopLayer`): sheets and confirmations open on a stack; only the top one shows. One opened from another hides it (`.is-covered`: `visibility: hidden`, still open, its form kept); closing the top one shows the one under it with focus back where it was. Esc closes only the top one.
- **Props:**
  - required: `open`, `onClose`, `title`;
  - content slots: `sub`, `lead`, `band`, `nav`, `footer`;
  - layout flags: `center`, `modal`, `wide`, `expandable`, `keepCentre`;
  - `className`.

| Variant | Width | Use |
| --- | --- | --- |
| `center` (default choice) | `min(720px, 100%)`; forms often set `min(680px, 100%)` | **Almost every pop-up** |
| `modal` | `min(1040px, 100%)`; scrolls as one, close button pinned | The course dialog, large forms |
| `expandable` (13 Nov: **on by default, on every pop-up**, side panels too; `expandable={false}` to leave it out) | a button beside Close (expand icon; “Expand to full page”, then “Back to normal size”) fills the window less its margin, and back | Every pop-up; not confirmations |
| default (side panel) | `min(480px, 100% − 24px)`, 12 px from the edges, radius 24 | Find courses filters, document panels |
| `wide` | 640 px side panel | |

- **Head:** padding `24px 24px 16px`, bottom border `--line`.
  - Title: `--t-title` semibold.
  - Sub: `--t-label`, `--text-3`.
  - Close icon at the top right.
- **Body:** padding `20px 24px 24px`; it scrolls.
- **Foot:** padding `16px 24px 20px`, `--surface-2` background, top border.
  - Buttons sit at the right with 12 px between them, **Cancel first and the main action last**.
  - A note can fill the left.
- **The rules for every pop-up:**
  - the title is at the top left;
  - a **close icon** sits in the **top-right corner**;
  - the **buttons sit at the bottom right**: Cancel (secondary) first, the main action last;
  - **"\* Required"** sits above the form when any field is required;
  - **hints** are one short line under the field;
  - use `center` unless the form is long (`modal`). Every pop-up can expand to the window (13 Nov). The side panel is only for filters and document panels.
- **Phones** (container 900 px or less; 600 with `keepCentre`): a bottom sheet.
  - It's at most 90% high, with radius `28px 28px 0 0` and a 40 × 5 grabber.
  - Padding becomes 12 / 16 / 20, with the safe area at the bottom.
  - The buttons share the width.
- **Behaviour:**
  - it renders into `#layer`, with `role="dialog"` and `aria-modal`;
  - focus moves to the close button and is trapped;
  - Escape or the scrim closes it, and focus returns to the opener;
  - the shell behind it is `inert`.

### 5.11 Confirmation: `ConfirmDialog` / `useConfirm()` (`confirm.css`, `.confirm`)

Use it for **every remove, delete, deactivate or unlink of something saved**, and (3 Dec) **every verify or accept**: a document, a signed agreement, an invoice. A verify's confirm button says Verify (or Accept), in the primary colour, not red; the body says what it means ("You’ve checked the file and it’s right…"). Once verified, the item has **Edit** to change it to sent back, with a reason.

- **How to write it:**
  - the title is the question ("Delete Nepal Admissions?");
  - the body says what happens next ("Its 4 kinds of work go to the Admin queue…");
  - the confirm button uses the action's own words ("Delete Queue"), never "OK".
- **Props:** `open`, `title`, `children` (what happens), `confirm` (the action word), `cancel` ("Cancel", or "Keep" in GSP · Admin), `onConfirm`, `onCancel`.
- **Box:** `min(440px, 100%)`, padding 24, radius 24, `--shadow-pop`.
  - Title: `--t-subtitle` semibold.
  - Text: `--t-label`, `--text-2`.
  - A close icon sits at the top right.
  - Buttons sit at the right: Cancel (secondary), then confirm (primary).
- **Phones** (600 or less): it docks at the bottom, with the buttons in two columns.
- **Behaviour:** `role="alertdialog"`. **Cancel gets focus first.** Escape or the scrim cancels.
- **Doesn't need to ask:** removing a file just picked in a form before it's saved, unticking in a multi-select, unstarring a course, or taking a person out of a list being edited.

### 5.12 The ⋯ menu: `MoreMenu` (`menu.css`, `.mmore` / `.mmenu`)

- **Props:** `id`, `label` (an accessible name, such as "More for India Admissions"), `items: { id, label, icon, danger, checked, onPick }[]`.
- **Trigger:** a 40 × 40 circle. Variants: a word, a small button, a 44 px tool.
- **Menu:**
  - at least 220 wide, padding 6, radius 16, `--shadow-pop`;
  - items 42 high, radius 10, `--t-label` medium, icons in `--text-3`;
  - a danger item is `--bad`.
- **Behaviour:**
  - it renders into `#layer`, aligned right, and opens above when there's no room below;
  - arrows wrap, and Home and End jump;
  - Escape closes it and returns focus.
- **A menu has no close icon:** a click outside closes it.
- **Order:** Edit first, destructive actions last.

### 5.13 Chips: `.ichip` (`institution/institution.css`)

A toggle button (`aria-pressed`) for views and filters, such as "Assigned to me 5".

- **Base:** 36 high, padding `0 14px`, pill, 1 px `--line-strong` border, `--surface` background, `--t-label` medium, `--text-2`.
- **Pressed:** inverted, with `--text` background and border and `--surface` text.
- **Count badge:** a 20 px pill in `--surface-2` (`--t-micro`).
- **Height:** 40 in view switchers; 44 in toolbars.
- **Chips are filters, not tabs.**

**Removable chip:** `.cfg__chip`, 28 high, `--primary-soft`, `--link`, with an × button.

### 5.14 Tabs: `RecordTabs` + `TabPanel` (`.atabs` / `.itabs`)

- **Track:** a pill-shaped `--surface-2` track, padding 4, 4 px between tabs. It scrolls sideways on phones.
- **Tab:** 40 high, padding `0 16px`, `--t-label` medium.
  - The selected tab sits on a white lens with a soft shadow, sliding on a spring.
  - An optional count (`--text-3`, with thousands separators: "1,715", 3 Dec) or badge (a 20 px pill) follows the label.
- **Behaviour:** `role="tablist"` with a roving tabindex. Left and right arrows wrap; Home and End jump.
- **Rules:**
  - **one row per page**;
  - labels follow the role's case (Title Case in GSP · Admin);
  - empty tabs stay and say so.

### 5.15 Pills and status tags

| Class / component | Size | Use |
| --- | --- | --- |
| `.who` (`base.css`) | 20 high, `--t-micro` medium, 6 px dot | **Who has it:** `--you`, `--gsp`, `--uni`, `--ok`, `--end` |
| `Pill({ tone })` / `.dpill` | 24 high, `--t-micro` medium, 6 px dot | Record and document status. Tones: ok (Live, Verified), gsp (Checking, Setting up), you (Missing, Paused), bad, uni, grey (Ended, Hidden) |
| `.cfg__state` | 26 high, `--t-caption` semibold, 7 px dot | Active or inactive in settings; `.is-on` is green |
| `.cfg__tag` | 22 high, `--t-caption` medium | Labels; `--soft` is navy-soft; `--dl` is violet |
| SLA pill (`.mw-pill`, `.gw-pill`…) | 26 high, `--t-caption` semibold, 7 px dot | On track (green), Due soon (grey with a red dot), Breached (red), Paused and Completed (grey) |
| `RankTag` / `.arank` (`components/RankTag.tsx`, 6 Nov) | 22 high, `--t-caption` medium | An application's rank for its student: **Primary** (`--primary-soft`, `--link`, a 12 px filled star) or **Additional** (11 Nov, was Secondary; `.arank--additional`: `--surface-2`, `--text-2`, a 1 px `--line` ring). Under the student's name in applications lists (`.arow__rank`) and on the application page (`AppRank`, `.ahead__rank`), where GSP · Admin and GSP · Admissions get a **Mark as Primary** link (`--t-caption` medium, `--link`), asked first |
| `.tpill` (`screens/portal/portal.css`) | `--t-caption`, a capsule | The RP Admin's team table: **Invited** (`--wait`, `--you-bg`/`--you`) and **Expired** (`--bad`, `--bad-bg`/`--bad`; 22 Dec, R893), with "Sent … · expires …" as a `.ttable__sub` line under it. RP Ops and Master Partner users use `Pill` tones gsp (Invited, Invitation sent) and bad (Expired) |
| `.astat` + `.smeter` | | Application status in tables: the owner word with a dot, the status, and a 9 × 6 segment stage meter |

Every pill has a dot **and** a word. Labels (`.cfg__tag`, `.arank`) are a word only.

### 5.16 Tiles

- **Owner tiles** (`.atiles` / `.atile`): **4 across**, gap 12; 2 across at 760 px or less.
  - Each tile is a button, padding `16px 16px 14px 20px`, 1 px `--line` border, radius 16, `--shadow-xs`.
  - A **4 px coloured bar** runs down the left (`--tone`).
  - The number is 2rem semibold; the label is `--t-label` semibold.
  - Pressed: a `--tone-line` border, a gradient from `--tone-bg`, and `--shadow-card`.
- **Status tiles** (`Tiles` in `institution/records/parts.tsx`, `.itiles`):
  - `auto-fit minmax(180px, 1fr)`;
  - tones ok, you, gsp, bad, uni, grey;
  - a sub line in `--t-caption`;
  - clicking the pressed tile again clears it.
- **Count tiles** (My work):
  - 3 across, gap 16 (1 across at 900 px or less);
  - padding `20px 24px`;
  - the number is `--t-display` semibold, with the label and sub line under it.
  - The number turns `--bad` when there's something breached.

### 5.17 Tables: `.itab` (+ `.cfg__tab` in GSP · Admin)

- **Column lines, in every role (23 Nov):** on a portal page every list table is shown as a grid with a light 1 px `--line` between its columns, 12 px either side of each line and 20 px at both ends; columns fit their content and share the leftover width equally; cells are centred vertically. This overrides the widths, paddings and fixed layouts below (see "Tables with column lines" in 5.22). Form tables and tables in pop-ups keep the rules below.
- **Table:** full width, collapsed borders, `--t-label`.
- **Header:** padding `10px 12px`, `--surface-2` background, bottom border, `--t-caption` medium, `--text-3`, no wrapping.
- **Cell:** padding `14px 12px`, bottom border `--line`, `--text`, aligned to the top when cells hold two lines.
- **First and last columns** are padded 20.
  - The first column is at least 240 px (180 in settings). **Set `min-width: 0` when the first column is a tick box.**
- **Two lines in a cell:** the main value in `.cfg__strong` / `.gw-strong`, and a sub line in `.cfg__sub` (`--t-caption`, `--text-3`).
- **Clickable rows** (`.irow`): a light hover, and the name underlined on hover.
- **Actions** sit in the last column, aligned right, 1% wide.
- **Wide tables** use `table-layout: fixed` with pixel widths on the side columns, so the main column gets the rest.
  - Under 1,100 px they keep a `min-width` and scroll inside `.stab-wrap` (`overflow-x: auto`).
- **Long words** (emails) wrap: `overflow-wrap: anywhere`.
- **Numbers** use `.num` and don't wrap.
- **Rows:** `.is-off` is grey with a line through the name; `.is-changed` is navy-soft while it's being edited.
- **The commission lines table** (21 Dec, `LinesTable`, `.cln-tab`): one component for Finance's Commission lines and the RP's and Master Partner's Commission page. Columns: tick · Line (ID, its type and study period under; the RP reads its own words for the type; 22 Dec, R883: on Finance's university side a promotion's Extra commission tag reads "Extra commission · {promotion}", `typeLabel`) · Student (application ID under) · who (Finance: University and course, or RP and course; RP: University and course; MP: RP and university) · invoice (Finance: Invoice or RP invoice; RP: Your invoice, **Preview**) · Amount (GST and notes under) · Due and dated · Status (`StatusPill`, `rpView` for the RP; the why on an (i)) · ⋯. Ids `<prefix>-all`, `<prefix>-t-<ID>`, `<prefix>-m-<ID>` (`clines`, `cearn`). Ticking shows the bulk bar (`.cln-bulk`: "n ticked · totals" and the side's actions). Under 760 px each row is a card (5.17's phone layout in `lines-n.css`). The RP never sees GSP's rate, working or bill number; the line ID is text, not a link into GSP's record.
  - **Short rows** (22 Dec, Jovial, R871): each row two text lines where it can, at 1,440 and 390. **Line**: the ID chip, then one short line: the study period alone for the side's first line type (Course commission, `LINE_TYPES[side][0]`), any other type's `.cln-tag` (no wrap) before it; the full type and what it's for in the tip. **Amount**: the amount, then "on a fee of NZD 18,650" (caption) where the line has a fee; no sentence in the cell: "Expected, can change until GSP is paid", "GSP has been paid: this amount stands", a reduction and earlier amounts go to the status's (i) (`notes`). **Due** (RP): the date, then a short line ("From the university"; the sentence, "Due from University of Waikato; paid once it pays GSP", in the (i)); words that aren't a date wrap (`.cln-when`), dates don't. **Who**: the course on one line with an ellipsis and its tip (in full on a phone). The RP's **Your invoice** is a link (`.cln-linkbtn.ern-invlink`, eye icon, Preview), never a button wider than its column. Cells 10 apart (first 20); widths in `lines-n.css` (`.cln-tab--rpview` for the RP's view). A status's (i) drops under its pill when the column is narrow (`.cln-st` wraps).

### 5.18 Pager: `Pager` / `usePaged` (`.ipager`, `.cfg__pager`)

- **20 rows a page** (`PER_PAGE = 20`); 40 on logs.
- **Behaviour:**
  - hidden when there's only one page;
  - it goes back to page 1 when a filter changes;
  - it shows the first and last pages, the current page ±1, and "…" gaps.
- **Bar:** space-between, padding `12px 20px`, top border, with "Showing 1–20 of N {things}" in `--t-label`.
- **Buttons:** at least 36 × 36, 1 px `--line` border, radius 10, `--t-label` medium.
  - The current page is `--primary` with `--on-primary` text.
  - Disabled buttons drop to 0.4 opacity.
- There are two copies of the same logic (section 12).

### 5.19 Cards and sections

| Component | Classes | Spec |
| --- | --- | --- |
| `.card` | | `--surface`, 1 px `--line`, radius 16, `--shadow-xs`, no padding |
| `Section` | `.card.irsec` | Padding 20 / 24 (16 at 640 or less); h2 at `--t-subtitle` semibold; note at `--t-caption`, max 72ch; action on the right |
| `Panel` (Admin) | `.card.cfg__panel` | Padding 20, gap 16. `flush` puts a table edge to edge, with the head padded `20px 20px 16px` and a bottom border |
| `Fold` | `details.card.ifold` | A head at least 60 px high, a 24 px count pill, a rotating chevron |
| `Facts` | `.ifacts` | Label `--t-caption` `--text-3`; value `--t-label` `--text`. "Not added" shows in grey |

- **A card that can grow scrolls inside itself** (11 Nov): the application page's Key details (`.acard--keys .cdl`) stops at 400 px high and scrolls (`overflow-y: auto`, `overscroll-behavior: contain`, `scrollbar-gutter: stable`); the list takes focus (`tabIndex 0`, `aria-label`), with a 2 px focus ring, so it scrolls by keyboard too.
- **Read-only from another page** (11 Nov): a recruitment partner's and a university's Commission tab show what GSP · Finance set in Commission Setup as `Facts` in `Section`s, with the note "Changes are made there" and a secondary **Preview** button (eye icon) for each PDF, opening `PreviewSheet`. A partner's notices are a list (`.rpc-notices`): name and status pill, then period, what it applies to and benefit on one sub-line, the file under it, Preview on the right.
- **Rows for exceptions to a default** (11 Nov): Courses › Fees by region keeps the default in the form (Full course fee: all countries) and lists exceptions in an `.itab--form` table under an `iblock` heading (countries `MultiPick`, the fee, Remove), with **Add a region fee** below, as Academic's rules.

### 5.20 Toast: `Toast` (`toast.css`)

- **Where:** **the bottom left**, beside the sidebar: fixed, z 70, `left: calc(sidebar + 36px)`, bottom 24, at most 420 wide.
  - On phones: left 16, bottom 150.
- **Card:** padding 12, radius 14, 1 px `--line` border, a soft drop shadow. The icon, the words and × are **centred on one line**, whether the message has one line or two.
  - A 34 px icon tile: grey, green (`ok`) or amber (`star`).
  - The title is `--t-label` semibold; an optional line sits under it in `--t-caption`.
  - An optional link, and a × button.
- **Behaviour:** it goes after 6 seconds. `aria-live="polite"`.
- **Say what happened, in past tense:** "Nepal Admissions deleted."

### 5.21 Frame components

- **`AppShell`** (`shell/`): section 3.1. Props: `sidebar`, `footer`, `topEnd`, `corner`, `tabbar`, `inert`, `brand`.
- **`AuthScene`:** sign-in and registration.
  - A crossfading photo on the left and a glass panel on the right.
  - Panel width `clamp(420px, 34cqw, 500px)`; registration uses `clamp(500px, 40cqw, 600px)`.
  - Radius 32. The panel padding is `clamp(32px, 3.9cqw, 56px)`, and its top and bottom bars are 52 px.
  - Narrow (900 px or less): the photo becomes a 360 px band on top (196 px for registration) and the panel stacks below.
- **`AccountMenu`:** at the sidebar foot.
  - A 36 px avatar with initials, the name and role.
  - It opens a glass menu upward: "Signed in as", the email, and Sign out.
- **`ThemeToggle`:** a pill-shaped radio group, Light (sun) and Dark (moon), with a sliding thumb. The choice is remembered (`gsp-theme`).
- **The bell and megaphone:** 44 px glass circles with an unread count. Each opens a glass panel that also has a close icon.
- **A menu group's flyout** (`components/Flyout.tsx`, `.pfly`, styles in `components/flyout.css`; GSP · Admin's groups, and GSP · Finance's **Commissions** since 10 Nov):
  - the group is a menu item with an arrow (`.pnav__group`); the group holding the page on screen wears the lens;
  - choosing a menu group opens a glass menu 10 px to the right of the sidebar, level with the group;
  - at least 260 wide, padding 8, radius 24;
  - items 42 high, radius 12;
  - `role="menu"`; Escape or ← closes it.

### 5.22 Other shared pieces

- `DocView`: Preview and Download icon buttons (32 px) and a paper preview pop-up.
- **`DocList`** (22 Dec, R912, `finance/commission/parts.tsx`, `.cdocs` with the `.ced__agrdoc` rows of the IP agreement list on University terms): a list of documents, one row each on `--surface-2` (radius `--r-sm`, padding 8 × 12): the file icon, the file name as a link that opens `PreviewSheet` (no footer Close), and under it what the document is, its size and a status (`.ced__docs`, caption, `--text-3`); eye (Preview) and download icon buttons on the right. A row with no file reads **No document yet.** in `--text-3`, without buttons. Used for the **Documents** section of an RP's and a Master Partner's Commission tab.
- `FilePick` (23 Nov): a file chosen in a form. Before: a dashed 48 px button ("Choose a file", or the field's own words such as "Upload a template"). After: a solid 48 px row with the file icon, the name (cut short, full on hover) and `DocView`'s 32 px Preview, Replace and Delete (red) buttons; Delete doesn't ask, as nothing is saved until the form is. Used by an institution partner's documents and GSP · Admin's document rules.
- **MultiPick in a form** (23 Nov): `.imp` has `min-width: 0`, so a long summary ("Postgraduate diploma, Bachelor's degree and 2 more") is cut short with an ellipsis instead of widening its grid column.
- **A block form** (23 Nov, Territory, `.iblockform`): three columns (country, state, city; program levels, study areas; from, to), then the add button, then each block as a bordered row with its place in medium weight and when in a grey caption, × to remove.
- **Threads** (23 Nov, `src/rpops/records/Threads.tsx`, `.thr`, `.orp-split`; on Recruitment Partners, Master Partners, Institution Partners, Universities and Courses through `useRecordThreads`, each with its own categories, `THREAD_CATEGORIES`; popping out and back glides with a shared `layoutId`, position only, a spring of 260/32): a tab of its own before Logs (`.thr--tab`, full width); its header's pop-out icon (`external`; `collapse` to put it back) moves it to a right-hand column beside the record (`.orp-split.is-popped`, 400 px, sticky; one column under 1,180 px), holding GSP Assist's chat frame (`.achat`): a header ("For GSP's team only", Threads and its count, a topic filter), the threads (32 px initials, name · when, a card with the category chip, the note with @mentions on `--primary-soft`, replies indented on a 2 px line, Reply), and at the foot a hint and **Add thread**, which opens a bottom sheet inside the frame over a scrim (a grab bar, "Add a thread" with ×, the category dropdown, a note box with an @ list under it, Cancel and Add thread). The title "Threads" alone is in **Pacifico** (Nesil, 23 Nov; the one exception to the single typeface).
- **The Inbox list's heading** (23 Nov, `.mbx__count`): 64 px high, over an illustrated scene (`src/assets/inbox-scene.svg`, `cover`, right-aligned) with two fades in `--surface`: from the left (solid to 30%, then light) and up from the bottom, so it suits both themes; the count on a pill of 80% `--surface`.
- **A request's template** (23 Nov, `.nrow__tpl`): under a document request's reason, a small grey box: "Template", the file icon and name, and `DocView`'s Preview and Download; the request's own Upload stays on the right.
- **Tables with column lines, in every role** (23 Nov: GSP · Admin, then every role; `AppShell lined`, on by default, `src/shell/lined.css`): every list table on a portal page (`.itab` but form tables, `.stab`, `.atab`, `.ttable`) becomes a grid with one column per header cell (`--ncol`, set by AppShell); each row is a subgrid with a 1 px `--line` rule; a 1 px `--line` between columns with 12 px either side, 20 px at both ends; columns fit their content and share the leftover width equally; cells centre their content vertically; a colgroup is ignored; a `colspan` cell spans that many columns.
- **A table with column lines** (23 Nov, GSP · Admin's Application Documents, `table.cfg__grid`): the table is a grid whose rows are subgrids; a 1 px `--line` between columns, 12 px either side of each line, 20 px at both ends; the one long text column takes the space left over and wraps, the others fit their content (headers may wrap). A missing file reads "Not available" in `--text-3`.
- `CodeInput`: the email code at registration.
- `EmailCodeSignIn` (23 Nov): signing in in every role, with no passwords. The email and Send code; then Check your email (the masked address, `CodeInput`, whose six boxes share the panel's width, `.ev__panel--signin`), Send a new code after 30 seconds and Change email; five wrong codes pause sign-in for 15 minutes; an unknown email is told the same as a known one. Props: the lead, label and placeholder (GSP's roles: "GSP email", name@gsp.upgrad.com), the account lookup, the welcome line and what sits below (Become a GSP partner, or who gives access). `refuse` (21 Dec): checked after the right code; when it returns a reason (removed from the RP's team, GSP access turned off), a red banner with a lock takes the boxes' place, nobody is signed in and no try is counted; Send a new code is off and Change email clears it.
- `RangeSlider`.
- `CounsellorPicker`.
- `ContactCard`.
- `BrandLockup`: the logo plus the role label, 34 px high (28 on phones).
- `Celebrate`: peak moments.
- `ErrorBoundary`.

---

## 6. Patterns

### 6.1 Who has it, and the 8 stages

- **The stages:** New → Pre-screening → Application → Offer → Verification → Acceptance → Visa → Enrolment (`STAGES`, `data/applications.ts`).
- **Every status** has one owner (`you`, `gsp` or `uni`, or `done` or `end`) and plain words.
- **In tables:** the owner word with its dot, then the status, then the stage meter (`.astat`, `.smeter`).
- **On the application page:** the header names the next step and who has it. The chat shows the same.
- **Agencies never see internal statuses or staff checks.**

### 6.2 SLA status (My work, every GSP role)

| Status | Pill | Line under it |
| --- | --- | --- |
| On track | green | "Due in N working hours" (today) or "Due Fri 6 Nov" |
| Due soon (within a working day) | grey with a red dot | "Due in N working hours" or "Due today" |
| Breached | red | "Late by N working days" |
| Paused (GSP · Admissions) | grey | "Paused while the RP answers: {what was asked}" |
| Completed | grey | "Done in time", or "Done N late" |

- **Times count working time** on the record's calendar (the seeded working calendars; no page edits them in Phase 1, R900), always in IST.
- **Short forms in tables:** `wh` (working hours), `wd` (working days), `days` (calendar days).
- **Escalated tasks** add "· Escalated to {queue}" under the task.

### 6.3 Filters

- Every filter is a dropdown, or a **multi-select** where several values fit.
- Filters sit in the toolbar, left to right, after the search.
- The empty value names the whole set: "All queues", "Any SLA status", "Anyone".
- **"Clear filters"** (a link button) appears once any filter is set.
- Ticks and pagers reset when the filters change.

### 6.4 Bulk actions

- A tick box is the first column, and the header box ticks every open row shown.
- Once anything is ticked, a bar appears above the table: "**N** ticked", then **Assign N** (a small primary button), then **Clear**.
- The bulk pop-up is titled "Assign N tasks" and says "To one person. Only these tasks move."

### 6.5 Assigning people

- Pick from the people in the task's queue, with a searchable list (`SearchPick`).
- Mark the leader "(leader)" and yourself "(you)".
- The main button reads **Assign** or **Reassign**, and stays off until someone new is picked.

### 6.6 Forms

- Ask only what's needed now, and prefill what's known.
- Use two columns on wide screens and one on phones. A full-width field spans both columns.
- Validate on submit, show messages under the field, and keep **Save** on while errors show.
- Use **number steppers** (− and +, 168 px wide, 36 px round buttons) for small whole numbers, such as an SLA or escalation days.
- Use time fields for times, in IST.

### 6.7 Read-only until Edit

- Settings and record sections show **Facts** until **Edit** (secondary, with the edit icon).
- While editing, the panel shows **Cancel** and **Save Changes**, which is off until something changes.
- **One Edit per section, never one for the whole page** (12 Nov): each section has its own Edit at its top right (`EditActions` in the `Panel`'s action, with `what` naming the section for screen readers: “Edit Send-back Reasons”), and Cancel and Save Changes for that section alone. The panel head keeps its actions at the top right (`.cfg__pt` gives way; actions `margin-left: auto`).
- **A table of rules edits each row in a pop-up** (12 Nov, Document Configuration's Application Documents): a pencil icon button (`.icon-btn`, `aria-label` “Edit {document}”) ends each row and opens the rule in a centred `Sheet` with the same fields as Add, plus Status (a switch); Save Changes is off until something changes; **Delete Rule** (red link, asked first) sits on the footer's left. Add Rule stays at the table's top right.
- **Changing a person in Key details** (23 Nov, GSP · Admissions' Assigned to and BDM): the name with the same small pencil button as the census date and fee (`.gedit__pen`), opening a centred `Sheet`: the person now on a grey panel (`.grea__now`: a caption, the name semi-bold), a required select of everyone else ("Pick a person"), Cancel and Continue; then a confirm step titled "Replace {now} with {new}?" with "{now} → {new}", a line on what changes, Back and **Confirm change**. The change goes in Logs.
- **Contract details** (14 Dec, RP Admin, an enrolled student): a third Key details tab, read only, rows as the other two. With three tabs the labels shorten to Course, Additional, Contract (the rest in a `vh` span) and don't wrap.
- **Commission tab, RP Admin** (14 Dec, `AppCommission` in `screens/applications`, `.rpc*`): shown only when enrolled and not for a seat. Cards 16 apart: **Your commission by kind** (a three-column table, Kind · Earned · Paid, Total semi-bold); **Your terms** (a one-line summary beside the title, then the facts in two columns; always open, no Show all / Hide); **GSP → RP** (title, lead, Total you earn and Paid so far, then a list grid `.rpc-line`: What it's for · When · Amount · Status 128 px, the head on `--surface-2`). Every column left-aligned; under 760 px each line stacks. No sideways scrolling.
- **Key details** (23 Nov, `KeyDetails`, every role's application page): the card's title, then a small segmented tab pair (`.sseg`, 32 high: **Course details**, **Additional details**) above the `dl`; a value GSP can change has the pencil (`.gedit__pen`): text and dates edit in place (a field, Save, Cancel; Escape cancels, focus back on the pencil), people open the change pop-up; the RP and view-only roles get no pencils. "Not added yet" in grey where there's no value.
- **Re-assigning several at once** (23 Nov, GSP · Admissions' Applications list): **Re-assign applications** (secondary, people icon) in the page head turns on ticking: a `Checkbox` at the left of the Application cell, the ID and "Started …" stacked beside it (a row click ticks it, without opening; the table takes a 1,240 px minimum and scrolls sideways), and a bar above the table on `--primary-soft` ("3 selected", Tick all as a link, Cancel and **Re-assign (3)**, off with none ticked). The pop-up: which role as two pill radios (`.grea__opt`), who takes over (a required select), the ticked IDs in a line; then a confirm step titled "Re-assign 3 applications to {name}?" listing each application (ID, student · course) with "{now} → {new}" (`.grea__list`, scrolling past 320), Back and **Confirm re-assign**.
- **Downloading a list as CSV with chosen columns** (23 Nov, `AppDownload`, every role's Applications list, the same pop-up as Find courses' comparison CSV, `.cdown`): title "Download applications · 9 applications", a line under it; **Columns · n of m** with **Select all** and **Clear** on the right; the columns as tick tiles in four columns (`.cdown__col`, the list's own ticked to begin with); **Preview** of the first 6 rows as a table; Close and **Download CSV** (off with no column ticked). The file is UTF-8 with a byte-order mark, Excel-ready.
- **New chat messages on a list row** (23 Nov, Applications list, RP Admin and GSP · Admissions): a ninth, 36 px column 12 after Status holds a 36 px round `--surface-2` chip with the chat icon (20) and a 10 px red dot (`--bad-dot`, a 2 px ring in the surface colour) at its top right; the count is in its title and for screen readers ("2 new messages in the chat"). Empty when there's nothing new; on phones it sits at the card's bottom right.
- **Applications list columns** (23 Nov): equal margins (20) left and right and equal gaps between every column, the chat column included; a cell's text never pushes its column wider than it can be: the student, course (at most 170 px, the width of "MSc Financial Technology"), university and counsellor stay on one line and end in … (the whole in `title`, shown on hover), the status 170 to 180 wide, on at most two lines, wrapping where the width ends ("Document re-upload / pending").
- **A commission line's record** (18 Dec, `LineRecord`): tabs Overview, RP invoice (RP and MP lines only, 21 Dec: the invoice now with Approve, Send back and Preview; Approve opens an inline confirm with a required **Payment due date**, today + the agreement's Pay within, editable; then **Earlier uploads**, newest first, each with its state, dates and why it went back. 22 Dec (R873): each invoice reads its file name (semi-bold), then one line (`.lw-rpinv__meta`): its state as a `Pill` (`RP_INVOICE_TONE`: To check `gsp`, Approved `ok`, Sent back `bad`) and "Sent 6 Nov 2026 by Manish Gupta · Approved 22 Dec 2026 by Rhythm Jain · To pay by 21 Jan 2027" (`--text-2`, parts joined by " · "; Sent back adds its reason)), Documents, Terms, Application, Log. Each frame that can change (Overview's **The line**, Application's **Commission details**, `.cfr`) has **one Edit** (secondary, small, edit icon) at its top right (`.cfr__head`); Edit turns the whole frame into its fields at once, with Cancel and Save at the bottom (`.cfr__acts`), no second card, title or close inside it. No pencils on single rows there. Every other action on the line (raise invoice, mark paid, credit note, clawback, not payable, send back) opens as a centred pop-up over the record.
- **The application page's Contract details** (18 Dec, `FeesFrame bare`): the same frame inside the Key details tab, without a card or title (the tab names it), with its one Edit at the top right; the Base commission row sits inside it. No pencil per row.
- **Edit in the same rows** (18 Dec): in a frame with one Edit, each editable row turns into its field in place, label on the left where the row's name was and the box (with its hint) on the right where the value was; rows Edit can't change stay as rows below; Cancel and Save at the bottom. Edit, Cancel and Save keep the frame's top where it was on screen (`useKeepTop`), so the page doesn't jump. Below 760 px the label sits above the box. Not in Key details' narrow column (`.cfr--bare`).
- **A number with a fixed prefix** (18 Dec): an invoice number box shows the Settings prefix (`INV-`) fixed before the typed part, using `TextInput`'s `leading`; the number is saved as prefix plus what was typed.
- An edited row is tinted navy-soft.
- Saving logs who changed what, and when.

### 6.8 Confirmations

**Every remove, delete, deactivate or unlink of something saved asks first, and so does every verify or accept** (3 Dec). How to write and build the confirmation, and what doesn't need one, is in **section 5.11**.

### 6.9 Logs

- "Change log" and "Activity" are both called **Logs**.
- Every record and setting has one: a timeline of who did what and when, the newest first, with 40 shown before "Show N older" (10 in settings folds).
- Automatic steps name the system as the actor.

### 6.10 Mail threads (Inbox, every GSP role)

- **In the list:** a thread's row names who wrote, in order (“me” once you've replied), and a count pill after the subject (`.mbx__n-msgs`, 18 px, `--surface-3`).
- **Reading it:**
  - the subject, with an “N messages” tag (`--primary-soft`, `--link`);
  - the actions (Reply, Reply all, Forward, Archive, Mark as unread, Summarise) act on the thread;
  - the earlier messages, **oldest first**, each **folded to one line** in a bordered card (`.mbx__msg`, radius 12): avatar, who, the first words, an attachment icon, when. A click opens it, with a chevron to fold it again;
  - **Expand all** / **Collapse all** (a link button) over the list;
  - the **Latest** message last, always open, with a stronger border and `--shadow-xs`.
- **Replying:** a reply joins the thread as its latest message (a copy goes to Sent). A forward starts a new mail.
- **Quoted text** under a reply isn't shown in the thread; each message shows only its own words.

### 6.11 Notifications and announcements

- **The bell:** System, Chat and Mail notifications.
- **The megaphone:** universities' announcements (Intakes, Courses, Scholarships, Entry).
- Both sit at the top right on every page, with unread counts and a glass panel.
- A notification about another role's action also shows as a toast.

### 6.12 Mail categories (Inbox, every GSP role)

- **GSP sorts each mail as it arrives** into one of four categories:
  - **Not linked:** GSP couldn't place it. It waits for someone to link it or forward it;
  - **Linked to an application:** matched to one, or linked by hand. The mail shows the application's card;
  - **Forwarded:** sent on to another of GSP's inboxes;
  - **Others:** miscellaneous, not about an application (training, finance runs, invites, course data).
- **Picking one:** a **Category** dropdown in the toolbar, after the email group: All categories, then the four, each with its count in the current folder, group and search. Neither dropdown shows a label above it; the value says what it is (the label is there for screen readers). The count sits before the arrow, never under it. The list's heading adds the category ("Inbox · All inboxes · Not linked").
- **In the list:** a **Not linked** tag (`--you-bg`, `--you`: it's with you), the application's number on a linked mail, and a forward icon with the inbox on a forwarded one.
- **The nudge** on a Not linked mail, above its text (`.mbx__nudge`, radius 14, `--you-line` border on a `--you-bg` wash):
  - an icon, **Not linked to an application**, one line on what to do, and a **close** (×) on the right (11 Nov): asked first ("Move this mail to Others?", **Move to Others**), the mail goes to Others;
  - **Link it to an application:** a **search and pick** of applications (`SearchPick`, 11 Nov: student · university, the number as its note, "named in the mail" on those the mail names, which come first) and **Link** (primary, with the attach icon);
  - an **“or” divider** between the two (a line with “OR” in a small pill, `--you-line`), so it reads as one choice, not two fields to fill;
  - **Forward it to another inbox:** a dropdown of GSP's other inboxes and **Forward** (secondary, with the forward icon);
  - **both buttons are 128 px**, so both dropdowns are the same width. Stacked, with the divider across; side by side, with the divider standing between them, from 900 px; under 480 px each button goes under its dropdown, full width;
  - pressing Link or Forward with nothing chosen shows the field's error ("Choose the application this mail is about.").
- **After linking:** the nudge goes, the application's card shows, and the mail moves to Linked to an application. **After forwarding:** a grey note says where it went and who sent it ("Forwarded to GSP Commission by you, 2:14 pm"); the inbox it went to gets a copy, unread and Not linked, with a note saying where it came from.

---

## 7. Writing

- **Plain, short words, in UK spelling:** colour, organise, enrolment.
- **Curly apostrophes and quotes in UI copy:** ’ “ ”.
- **Every word on a page comes from a defined data field.** Don't add decorative copy.
- **One-line leads** under page titles. **One-line hints** under fields.
- **Case:**
  - **GSP · Admin's own pages use Title Case** for page titles, the menu, pop-up titles, tabs and every button: "Create Queue", "Save Changes", "Mark as Completed".
  - **Every other role uses sentence case:** "Create queue", "Mark as completed", "My work".
  - Pages GSP · Admin borrows from GSP · Institution keep sentence case.
- **Buttons say what they do:** "Delete Queue", "Send agreement", "Assign 3". Use **Cancel** for leaving a form and **Keep** for declining a delete (GSP · Admin).
- **Words fixed by review:**
  - **"Pending on you"**, not "Pending from you";
  - **"Program Level"** and **"Study Area"**;
  - **"entry requirements"**, never "assessment criteria";
  - **Logs**.
- **Never guess pronouns.** Use the name, or they/them.
- **Dates:** "Fri 6 Nov", "5 Nov 2026". **Times:** "9:30 am IST".

---

## 8. Roles and pages

Twelve roles share the same tokens, frame and components, plus a reference copy of RP Admin (below). Only the content, the menu and the text case differ. A change for one role never reaches the others unless the change says "every role".

| Role (code key) | For | Signed in as | Label by the logo | Folder | Case |
| --- | --- | --- | --- | --- | --- |
| **RP Admin** (`rp-admin`) | The agency's admin | Asha Menon, BrightPath Overseas | Partner Portal | `src/screens` | sentence |
| **RP Admin (Backup - not for Engineering)** (`rp-admin-backup`, 6 Nov) | A reference copy of RP Admin as it stood on 6 Nov; **don't build from it** | Asha Menon | Partner Portal | `src/screens` (the same portal) | sentence |
| **RP Branch Manager** (`rp-branch`, 6 Nov) | An agency branch's manager | Meghna Rao (Mumbai branch) | Partner Portal | `src/screens` (RP Admin's portal, `seat`) | sentence |
| **RP Counsellor** (`rp-counsellor`, 6 Nov) | An agency counsellor | Karthik Nair | Partner Portal | `src/screens` (RP Admin's portal, `seat`) | sentence |
| **GSP · Admissions** (`gsp-team`) | GSP's admissions officers | Freddy Forrest | GSP Admissions | `src/gsp` | sentence |
| **GSP · Institution** (`institution-partner`) | GSP's Institution Team | Raj Shamani | Institution Team | `src/institution` | sentence |
| **GSP · Admin** (`gsp-admin`) | GSP's admins | Ishaan Verma | GSP Admin | `src/admin` | **Title Case** |
| **GSP · RP Ops** (`rp-ops`) | GSP's team for recruitment partners | Rohan Desai | GSP RP Ops | `src/rpops` | sentence |
| **GSP · Finance** (`gsp-finance`) | GSP's Finance team | Rhythm Jain | GSP Finance | `src/finance` | sentence |
| **GSP · Global Ops** (`gsp-globalops`) | GSP's Global Ops team | Neha Kulkarni | GSP Global Ops | `src/globalops` | sentence |
| **GSP · Recruitment** (`gsp-recruitment`) | GSP's Recruitment team | Aditya Rao | GSP Recruitment | `src/recruitment` | sentence |
| **GSP · Institution Ops** (`gsp-instops`) | GSP's Institution Ops team | Riya Sen | GSP Institution Ops | `src/instops` | sentence |
| **GSP · View Only** (`gsp-view`) | GSP people who only need to look | Tanvi Kapoor | GSP View Only | `src/institution` (with `viewOnly`) | sentence |

### 8.1 RP Admin (the agency portal)

**Menu:** Home, Find courses, Applications\*, Students\*, Commission\* (called Earnings until 14 Dec), Profile.
- The starred items are locked until GSP verifies the agency: a lock icon, and a locked page that says when they open.
- **Phone tabs:** Home, Find courses, Applications, Students, Commission.

| Page | Patterns |
| --- | --- |
| Sign in, Become a partner, Check your email | `AuthScene`: photo and glass panel; sign in with the email and a code (`EmailCodeSignIn`, 23 Nov: no passwords, no forgotten password); email code (`CodeInput`). Become a partner (20 Nov, `.signup--short`): the title, then four fields in one column (Business name, Country, Mobile number, Email), 16 apart, no sections or hints; terms, Continue, "Next, we'll email you a code". It never scrolls: under 820 px high the gaps tighten to 10, the edge fade goes and the note under Continue is hidden |
| Home while registering | Setup steps (`.sstep` / `.scard`), verification track (`.vtrack`), document list (`.ldoc`), partner agreement (`.agr`), the GSP contact |
| Home once verified | Summary: 4 KPI tiles (`.hkpi`), to-do rows, stage bar |
| Find courses | One forgiving search (`.fsearch`); sticky filters (a bottom sheet at 1,100 px or less; 20 Nov: the ticks are the eight course tags, then Shortlisted only); course cards (20 Nov: up to two `.tag`s, then a `+n` tag button, semi-bold, that opens the rest in a small white pop-over above it, `.tagmore__pop`, on hover, focus-and-Enter or a click; no icons); compare; shortlist; Student view hides earnings; course dialog (`modal`, `expandable`) with tabs Eligibility and documents, Costs, University (20 Nov: Overview hidden). Under the name, **View in Institution** (a link-style button with the external icon). Eligibility and documents: the country `SelectMenu` (no All countries), then three `Box`es: **Academic requirements** (a table running to the box's edges: country and board semi-bold, the grading scale as a green pill `--ok-bg`/`--ok`, the minimum as a blue pill `--uni-bg`/`--uni`, "See notes" a pill button opening a notes row under it), **English requirements** (`.eng`, two columns, one on phones: the test name, then a grey card `--surface-2` with Overall, the need in `--uni` semi-bold, the line under it, white chips for who and how long, notes) and **Documents to collect**. Costs opens with Scholarships. The results count reads "x courses from y universities" |
| Applications | Page head; 4 owner tiles; toolbar; application table (`.astat`) |
| Application | Header (`.ahead`) with stages and next step; tabs Chat, Documents, Logs; side column; GSP Assist |
| New application | Centred, expandable pop-up with an eligibility check |
| Students | Page head; empty state; table (cards at 760 px or less) |
| Student record | Header (`.rhead`); side nav (Personal details, Documents, Applications) |
| Add a student | Centred, expandable pop-up; passport autofill; duplicate check |
| Dashboards › Overview (3 Dec, GSP · Admin, `DashOverview`, `admin/dashboards`, `.dov*`) | Page head; a filter card (`.dov__filters`): each row on one line at desktop width. The first: four `Filter`s (Intakes, Destinations, Universities, Source countries; each grows from 160 to 220 px), then **Advanced filters** (`aadv__toggle`, a count when set; the dates count as one) and **Clear filters** (a link button with a close icon, pushed to the row's right end; always shown, `--text-3` and disabled until a filter is set; 4 Dec). Advanced opens a row under a line: four `Filter`s that size to their text (Sales regions, Regional managers, Application BDMs, RPs), then **Received** with two 148 px date fields; it wraps below 1,280 px. A bad range shows its error under the row, on the right. `RecordTabs` **All, Live, Closed** with counts. Then **the journey** (`.dov__flow`, one card, padded 8): a column per step (`.dov__step`, a button: its name `--t-label` medium `--text-2`, the number 28 px semi-bold `.num`, one line `--t-caption` `--text-3`; a 1 px `--line` between columns; on hover `--surface-2` and a chevron); under the text, each column's slice of one band (`.dov__band`, 72 high, an SVG that runs flat then curves to the next step's height, so the slices join into one shape). The band's height is the square root of the step's share of all (at least 6 of 100), so late steps stay visible; its fill steps from `--uni-bg` to `--uni-dot` along the journey, `--uni` on hover. Outside Closed, an idle line closes the card (`.dov__idle`, a 1 px top line: a clock in a `--you-bg` circle, the count in `--you` semi-bold, "live applications haven’t moved in 5+ days", the share of live on the right). A card opens a centred `Sheet` (`.dov-sheet`, up to 1,080 wide): the count and "oldest status change first" under the title; six columns, the ID, destination and status in `--t-caption` `--text-3` under their cell (a closed one's status in `--bad`), so nothing scrolls sideways; 20 a page; **Download CSV** (every column) and **Done**. Then **Students** (`.dov__people`, one card, h2 `--t-title` semi-bold): three parts divided by 1 px `--line`: **Unique applicants** (40 px semi-bold, "from n applications"); a 14 px bar split by count into Safe `--ok`, WIP `--uni-dot` and Drop `--bad` (4 px rounded, 2 apart, at least 6 wide), with a key of three buttons under it (a 10 px dot, the name, the count in `--t-title`, "2.3% · visa granted"); and a 76 px ring (`--uni-dot` on `--surface-2`) for Reached tuition or deposit paid, "205 students" and its share. Each opens the same pop-up, its sub reading "n applications from m students"; below 1,100 px the parts stack. Then the **Application Funnel** (`.dov__funnel`, one card, h2 and a line): a header row in `--t-caption` `--text-3` over a 1 px line, then a row per stage (a button, rows divided by 1 px `--line`, `--surface-2` on hover): the name in `--t-body`, then (no bars; the journey band shows the shape) the count semi-bold, the share `--text-2`, the step `--text-2`, left-aligned; the lowest step (from a stage of 10 or more) in `--you` semi-bold with a **Biggest drop** pill (`--you-bg`) after it. Below 900 px Share hides. Then **Where applications are stuck** (`.dov__stuck`): the h2 and a line, a key of the six ranges (12 px swatches, `--t-caption`); a row per stage (`.dov__age`, rows 1 px `--line` apart): the name in `--t-body` with "n live" under it, a bar 32 high on one scale (the fullest stage fills the track) split into parts 2 apart (buttons, rounded 8 at the ends, 3 inside) filled by age: `--you-dot` at 22, 42 and 66% over `--surface`, `--you-dot`, a mix towards `--bad-dot`, then `--bad`; the two reddest carry white text; a part shows its count (`--t-caption` semi-bold) when it's at least 7% of the track; hover lifts it 18% with a dark tip ("31+ days · 129"). The average on the right, "31 days" semi-bold on one line with "average" under it. Below 760 px the bar takes its own line. Then **Top universities** (`.dov__unis`): the h2 and a line, **Show all** / **Show top 10** (secondary, small) on the right; a table (`.dov__utab`, fixed layout): rank in a 24 px `--surface-2` circle, the name with its destination under it in `--t-caption` `--text-3`, then Applications, Offers and Deposits as link buttons (`.dov__nlink`, `--uni` semi-bold, underlined on hover) and Application to offer in `--text-2`; rows 1 px `--line` apart, `--surface-2` on hover. **One column rhythm** for the funnel and this table (`--dov-col`): the first column flexible, every number column 170 px (120 below 1,100, 76 below 760), the headers and figures left-aligned, cells padded 12 inside the card's 24, a light 1 px `--line` between columns, so the gaps between columns are equal and both tables share their edges. Then **Applications** and **Deposits** (`TimeBars`, `.dov__chart`): two cards side by side (one column below 1,100 px), each an h2, a line in `--t-label` `--text-3`, two `.sseg` controls (Per period / Running total; Day / Week / Month), then bars 200 high: each bar a button, filled `--uni-dot` with 4 px rounded tops (1 px by day), 2 apart (touching by day); hovered or focused, `--uni` with a dark tip above (`--text` on `--surface`, "Week of 14 Sept 2026 · 55"); a round top on the y axis (1, 2, 2.5 or 5 × 10ⁿ) with a line at half; month labels under it, about six, the year on the first and on January. A click opens the applications in the same pop-up |
| Dashboards › Admissions (4 Dec, GSP · Admin, `DashAdmissions`, `admin/dashboards`, `.dad*` with `.dov*`) | The Overview's filters and pop-ups, shared from `shared.tsx` (`useDashFilters`, `DashFilters`, `ListSheet`, `AppSheet`, `Seg`). Advanced filters drop the Received dates and gain a line of their own under a 1 px `--line`: **Count by**, a 260 px `SelectMenu` (Date received, Date of the status change, Intake), then the From and To date fields that count on that date (hidden for Intake), then **Data as of**, a 160 px date field (168 px date fields; today by default; an earlier day counts as an advanced filter). Under the filters, always, "Applications" and a `.sseg` All / Live / Closed (the page's tabs are its sections, so the view is a switch: no tabs inside tabs), what it's counted by and "Data as of …" on the right in `--t-caption` `--text-3`, then a 28 px round pencil button (`.dad__edit`, `--text-2`, `--surface-2` on hover) that opens Advanced filters and focuses Count by. `RecordTabs` with nine sections, padded 12 so all nine fit one line at 1,440 (narrower, the row scrolls). **Total cards** (`.dad__stat`, buttons in a grid, six across, three below 1,100, two on phones): a 4 px left edge in the measure's colour (`--uni-dot` stepping lighter for offers and deposits, `--ok` mixes for confirmation letters and enrolments, `--you-dot` for aged, `--line-strong` for deferred), the label `--t-caption` `--text-2`, the number `--t-title` semi-bold (×1.35 in a row of three), one line `--t-caption` `--text-3`; hover a stronger line and a soft shadow. **University performance** (`.dov__utab.dad__utab`, scrolls sideways under 860 px): the name with its country under it, number columns 10% and the slab column 14%, counts as `.dov__nlink`, shares under them in `--t-caption`; **Needed for top slab** as a pill: "n more" `--you-bg`/`--you`, Reached a 14% `--ok` mix/`--ok`, No tiers `--surface-2`/`--text-3`, "of n deposits" under it. **Pipeline & ageing**: a controls card (Ageing on, Aged), three total cards, the stage bars of Overview's stuck card with an aged column (84 px) before the average, then the who-to-chase table (`.dad__ctab`: two-line cells so nothing scrolls at 1,440; Days semi-bold, `--you` over 10, `--bad` over 30). **Pre-submission**: three total cards (No documents uploaded edged `--bad`), then two cards side by side (`.dad__two`, one column below 1,100): **By status** (`.dad__flow`, a row per status 1 px `--line` apart: a 24 px `--uni-bg` circle with its number, the status with its stage under it, the count `--t-title` as `.dov__nlink`, then the average documents and an idle pill, `.dad__idlebtn`, a clock with "n idle 5+ days" in `--you` on `--you-bg`) and **Documents uploaded** (`.dad__bins`, a button per range 1 px `--line` apart: a 32 px rounded `--uni-bg` square with the `doc` icon (the same on every line), the label, the count semi-bold `--uni` (the same for 0) and the share `--t-caption` `--text-3`; no bars; `--surface-2` on hover). **Post-submission**: four total cards (`.dad__stats--4`, two across below 1,100; the median card is not a button, `.is-static`), then two cards: **Time between steps** (`.dad__gaps`, a row per step: the from stage, then an arrow and the to stage in `--text-2`; the median in `--t-title` semi-bold with "median" under it; then Average, 90th percentile and the applications in `--t-caption`; the slowest median in `--you` with a `--you-bg` **Slowest** pill in `--t-micro`) and **Universities sitting on applications** (`.dov__utab.dad__stab`: University with its country, Awaiting offer, 5+ days as `.dov__nlink`, Oldest as `.dad__days`). Each card's **Download CSV** (secondary, small) sits top right. **An application ID** (`.dov__idlink`, `--t-caption` `--uni`, underlined on hover) opens **the application** (`AppSheet`, the same centred `Sheet`): a two-column list of facts (`.dov__facts`, label `--t-caption` `--text-3`, value `--t-body`; one column on phones), then its history (`.dov__hist`: Date, Stage, Status, Days there; a closed status in `--bad`); opened from a list, it takes the list's place and Done goes back to the list **Offers**: five cards (`.dad__stats--5`, the figure a step larger; three across below 1,100, two below 640), then **Offer conversion** (`.dad__otab`, seven columns, no sideways scroll at 1,440): a `.sseg` By destination / university / sales region / application BDM next to Download CSV; each count a link with its rate from the step before under it in `--t-caption` `--text-2`, so rates need no columns of their own; Application → offer as plain semi-bold text; Closed after submission with "n deferred" under it as a link (`.dad__sublink`, `--uni`) or "none deferred". Row names and cells top-aligned. **Confirmation letter**: four cards (`.dad__stats--4`), then the Offers table pattern (`.dad__otab`, a `.sseg` to group by, seven columns): shares under counts say what they are of ("14.0% of offers"); Not received has "n for 5+ days" under it as a `.dad__sublink`; the median offer → issued as semi-bold text in days, "–" when none issued. **Deposit to visa**: six cards (`.dad__stats--6`, three across below 1,100); the five places add up to the deposits. A card with a second count inside it (`.dad__stat--split`: the card is a div, its main part a button, `.dad__statmain`, and the second count a `.dad__sublink` under the line) when a total has a part worth opening on its own (Closed after deposit, visa refused). The group table follows the Offers pattern; the Visa chasing list (`.dad__vtab`) follows Who to chase, with the deposit date and Days since (`.dad__days`, never wrapping). **Interview tracker**: two cards side by side (`.dad__two`), each with four outcome tiles (`.dad__ivtile`: a dot in the outcome colour, Ongoing `--uni-dot`, Passed `--ok`, Resit `--you-dot`, Failed `--bad`; the count a step larger; its share under); a resit reads in `--you` in the list. **Reports**: a `.sseg` picks the report (Decision: no tabs inside tabs). Reason tiles (`.dad__whygrid`, five across) above the analysis; reasons in a row as pills (`.dad__why`, a count in a `--uni-bg` badge) instead of a column per reason, so the table never scrolls sideways. Course availability groups its headers (Courses, Intakes of live courses) over two header rows. Catalogue counts are not links (they are courses, not applications). |
| Column tips (9 Dec, GSP · Admin › Dashboards › Finance, `.dfi__tip`) | An info mark (14 px, `--text-3`) after a column heading, on the same line as its last word; hover or focus shows a dark box (260 wide, caption size, `--text` on `--surface`) with what the column counts. Every Finance money heading says "(AUD)" and has one. |
| Headline tiles (7 Dec, GSP · Admin › Admissions: University tracker, then Pipeline & ageing, Pre-submission, Post-submission, Offers, Confirmation letter and Deposit to visa; Sales: RP tracker, Potential to earn, Conversions and App generation; Finance (9 Dec), `TileCards` in `admin/dashboards/StatCards.tsx`, `.dst`) | Six to a row (three under 1100, two under 640), radius 28, at least 212 high. Each tile takes one hue (`--h`): Applications `--uni-dot`, Offers `--gsp-dot`, Deposits `--gsp-4`, Confirmation letters `--ok-dot`, Enrolments `--ok`, Deferred `--you-dot`, as a soft wash (a radial glow top right over a 16%→6% mix with `--surface`) and an 18% border, always with its label: never the GSP Assist gradient, which stays for AI. Inside: the label (label size, medium), a 32 round arrow (turns 45° on hover), a thin line drawing (1px strokes at 70% of the hue, its own per metric), the number at 1.05× display in book weight, and its line in caption `--text-3`. Hover lifts 2px with a hue-tinted shadow (none under reduced motion); the whole tile is the button and opens its applications. No change chip (Nesil, 7 Dec). Three, four, five or six to a row (`.dst--3` to `.dst--6`); in a row of five the line under the number keeps two lines, and in a row of six the label keeps three, so the numbers and drawings line up. Hues by meaning (`hue-*`): blue the whole set (applications, live, pre-submission, submitted), violet offers and waiting on the university, cyan deposits, mint confirmation letters, green enrolled or granted, amber deferred, orange aged or idle, red missing (no documents), slate closed. Drawings by meaning (`art`): pulse for live, clock for aged and idle, fanned documents for pre-submission, a dashed empty page for no documents, a paper plane for submitted, an hourglass for waiting, a ruler with a span for a median, a rosette for unconditional, a funnel for application to offer, a passport for the visa decision, a stamp for granted, a struck circle for closed (or last active more than 90 days ago), a pause sign for idle students, a rising line for a trend or a 30-day count, three people for RPs. A tile can show a rate or days in place of the count (the unit at half size after a space), or money (AUD at half size **before** the number, so a large amount stays on one line; Finance), carry a link of its own under its line (Closed after deposit's visa refused: the tile is then a box with its main part the button), or open nothing (`still`: no arrow, as for a median). |
| Dashboards › Leadership (9 Dec, GSP · Admin, `DashLeadership`, `admin/dashboards/Leadership.tsx`, data in `leadership.ts`, `.dle*` with `.dad*` and `.dov*`) | The counted page frame (`useCounted('intake')`, `CountedFilters` with ids `dle-`), then **one toolbar row** (`.dle__bar`): `RecordTabs` on the left (`#dle-tab`), and on the right (`.dle__tools`) the financial year as a `SelectMenu`, Quarterly or Monthly as a `Seg` (Year too on Targets by level), a quarter `SelectMenu` in a monthly view, and the Targets version `SelectMenu` with its note in caption `--text-3` ("From Targets in use" or "Picked here: overrides Targets in use"); it wraps under the tabs when it doesn't fit. A choice inside a tab (the level, the sales region, the projection, the weeks) is a `SelectMenu` with its label to the left, never tabs inside tabs. **Period tables** (`PTable`, `.dle__tab` on `.dov__utab`): the name column 22%, then a column per period and the year, even and left-aligned with light lines; **no sideways scroll**: a monthly view shows one quarter's three months and the year, and a week grid (`.dle__tab--compact`) has narrow columns. A period heading carries a dotted underline and a tip (`.dle__ph`, "Apr–Jun 26" → "Q1 FY27"). Each cell is the number on top (a count is a link that opens its records) and what it's made of under it in `.dov__sub`: a share with "5 of 9" (both links), actual / target with "72% · Forecast 7", or a quarter target under the quarter's first month ("Jul–Sep 26 target 57"). **Empty values**: "—" when nothing can be counted (no course starts in the period, or no denominator), "0" for a counted zero, "No target" in `--text-3`. A rate whose period hasn't fully started is muted (`td.is-muted`, `--text-3`) with "in progress"; a rate at or above its target is semibold (`td.is-met`), never coloured. Every card has Download CSV. A forecast card (`.dle__fc`) leads with two figures (`.dle__sum`: expected enrolments and the country manager's projection, title size, semibold, their labels in caption) over its stage table; forecasts stack one under the other. |
| Dashboards › Targets (10 Dec, GSP · Admin, `DashTargets`, `admin/dashboards/Targets.tsx`, store in `targets.ts`, `.dtg*` on `.dov*`) | Header actions: Download template (secondary) and Upload targets (primary). **A how-it-works strip** (`.dtg__how`): three steps side by side on `--surface-2` tiles, each a round icon, "Step 1" in caption, a semibold title and a line, a chevron between them; Hide remembers per viewer and leaves a ghost "How targets work" in the header. **A pick-per-row list** (`.dtg__levels`): two columns of rows, the name semibold with a caption line under it, a `SelectMenu` 250 wide on the right, light lines between. **Master and detail**: a list table of versions (the name a link, its status pill after it: Draft `pill--gsp`, In use `pill--ok`, Published `pill--neutral`; the picked row on `--surface-2`), and the picked one opens in its own card under it. A detail card has its actions top right, then a **state note** (`.dtg__lock`: a lock on `--surface-2` for what can't change, a pencil on `--gsp-bg` for a draft), the filters as `SelectMenu`s, **total tiles** (`.dtg__tiles`: an outlined tile, the label in caption, the number at title size, the change on what it was made from under it), and the table: the name once a run (`tr.is-more`), left-aligned, no column lines. **Inline change**: a row's ghost Change turns its numbers into inputs on `--surface-2` with Cancel and Save; Enter saves, Escape cancels. **Logs** (`.dtg__log`): the date and time in a 170 column, then "**Who** did what." as a sentence; a `Seg` picks this version or every version. **Upload**: a dashed drop zone, then the file row and a report (`.dtg__report`, what was read and the lines left out, each with its line number). |
| Dashboards › Dashboard settings (10 Dec, GSP · Admin, `DashSettingsPage`, `admin/dashboards/Settings.tsx`, store in `settings.ts`, `.dse*`) | A blue info bar (`.dse__access`, `--uni-bg`) with a key icon and a secondary button that goes to another page. **A settings page**: a sticky section index on the left (210, ghost buttons; the section in view on `--surface` with a 3px `--gsp-dot` rule on its left and `--shadow-xs`, `aria-current`; a `--gsp-dot` dot where something is unsaved) and cards on the right. **A setting row** (`.dse__row`): two columns, the left the name (semibold), what it does (label, `--text-2`) and "Used on …" (caption, `--text-3`); the right the control: a number box 110 wide with its unit or currency beside it in `--text-3` (out of range: the error under it, the last good value kept); **number chips** (`.dse__chip`, pill on `--surface-2` with ×, kept in order, an Add box that takes Enter; the last can't be removed); **tick chips** (`.dse__tog`, outlined pills, ticked on `--gsp-bg` with a check; one stays); a `SelectMenu` 260 wide; a read-only value with a lock on `--surface-2`. **A band bar** (`.dse__bands`): the bands from each start ("0–2 … 31+"), even segments from pale to strong `--gsp-dot` mixed into the surface. A changed row has a 3px `--gsp-dot` rule on its left. **An unsaved bar** (`.dse__bar`): sticky at the bottom, `--shadow-pop`, the count on the left, Discard and Save on the right. The log says each change in words: "Idle after: 7 → 5 days". |
| Permission Roles › Dashboards (10 Dec, GSP · Admin, `DashAccess`, `admin/config/DashAccess.tsx`, store in `admin/dashboards/access.ts`, `.cfg__dacc*`, `.cfg__dmatrix`) | Permission Roles gains `RecordTabs` (Permissions, Dashboards). The role picker and Edit as on Permissions. **An access list**: a row per dashboard, a 40px icon tile (`--gsp-bg`, grey when no access), the name and a caption line, the access on the right as the level pill (`.cfg__lv`, 120 wide) or, in Edit, a `Seg` (No access, View, View and Edit where it can be changed). Under it, **tab chips** (`.cfg__tabchip`): shown on `--gsp-bg` with a check, hidden outlined in `--text-3` with an eye-off; in Edit they're toggle buttons (`aria-pressed`), the last one disabled. These toggle, they don't open, so there are no tabs inside tabs. **A role matrix**: roles by dashboards, left-aligned with light lines, a dot (`--uni-dot` View, `--ok-dot` Edit) with the word, "—" for none, "6 of 9 tabs" in caption under it; the role's name is a link that opens it. |
| Dashboards › Sales (4 Dec, GSP · Admin, `DashSales`, `admin/dashboards`, `.dsa` with `.dad*` and `.dov*`) | The counted page frame, shared with Admissions from `frame.tsx`: `useCounted()` (the sample as of Data as of, the filters with Count by, All / Live / Closed) and `CountedFilters` (the filter card, ids prefixed per page: `dad-`, `dsa-`). Six sections as `RecordTabs` (`#dsa-tab`); a section not built yet is a `.dash-blank` card saying it comes next. Every counted dashboard page starts from this frame. Its tables (`.dsa__stab`, `.dsa__rtab`, `.dsa__etab`, `.dsa__ctab`, on `.dov__utab`) keep the dashboard rhythm: a wide name column, even number columns, left-aligned, light lines, the count on top and its rate or note under in `.dov__sub`. A parent row with children under it (a regional manager over their BDMs) is `.dsa__mgr`: `--surface-2`, the name and counts semibold; children (`.dsa__bdm`) are indented 24. An activity pill (`.dsa__act`): This month `--ok`, M-1 `--uni`, M-2 `--you`, Older `--neutral`, always with its word. A what-if amount (`.dsa__amount`) is a 44-high field with the currency before the number, not saved. Rupees use Indian grouping (`toLocaleString('en-IN')`), estimates start with ≈ and round to the nearest thousand. A day grid (`.dsa__dtab`, App generation's last 14 days) has a narrow column a day, an **All** column on `--surface-2` and a **Total** row under a `--line-strong` rule, both semibold. A preview picker (An RP's view) is a `SelectMenu` with its label to the left; the previewed party's totals sit in one card as `.dad__ivtile` tiles. `TimeBars` takes an `end` date, so a chart follows Data as of. A change on the period before (`.dsa__chg`) says it in words with its tone: up `--ok`, down `--bad` (inverted where lower is better, as for idle), level `--text-3`; a difference between rates is in points ("+2.4 pts"). Two short lists sit side by side in `.dsa__pair` (one column under 1100). |
| Commission, was Earnings (14 Dec, Nesil's recording; 21 Dec, engineering walkthrough) | Menu and title **Commission**; **Statement** (secondary, download icon) in the page head opens a `Sheet`: a month select, Paid / Asked / Expected, Download CSV. Two tabs: **Overview** and **Commission lines (n)** (Invoices to send and the student cards are gone, 21 Dec). Commission lines: title, a lead (how many lines GSP asked to invoice; the dispute email), what the RP sees early, any sent-back notes (`.ern-back`); Finance's toolbar (`.cln-tools`: search, Universities, Statuses in the RP's words, RPs for an MP, Clear filters; the count and totals line); the bulk bar on ticked lines (**Upload invoice**, **Download GSP's invoice**, Clear); then `LinesTable` (5.17). Only lines GSP asked for (or sent back) can be ticked; their ⋯ has Upload invoice (again), Download GSP's invoice, Preview your invoice, Open application. **Upload invoice**: no invoice number; **Sent before** (`.cup-earlier`) lists invoices GSP sent back for these lines with why and Preview; the file, Invoice date, GST when registered, and the lines it covers (the row's or the ticked ones pre-ticked). Debit notes from GSP sit under the table. Overview's chart: a y-axis of round ticks with grid lines (`.ern-chart__axis`, `__grid`), To invoice in `--you-dot`; a notice folds on **What it gives you** (`details.ern-gives`). |
| Earnings (17 Nov, `EarningsPage`, `Overview.tsx`, `.ern-*`, `screens/earnings`) | Locked until the agreement is accepted. Page head (lead: "… In each university's currency."), then `RecordTabs` **Overview, Invoices to send (n), Commission lines (n)**, 16 apart; it opens on Invoices to send while there are some. **Overview**: three quarter cards (`.ern-tile`: "Last quarter · Jul to Sept 2026", the amount, a grey line; this quarter outlined 2 px in `--text`); the next band (`.ern-unlock`, an `irsec` card: "14 more enrolments to reach 80%", what's counted, the green bar and coupons of Tiers to unlock with **Currently**, the retrospective line, each bonus); **Your terms** (`.ern-terms`: name, then its dates in `--text-2`, an earlier agreement's in `--text-3`, rows divided by a line); **Month by month** (`.ern-chart`: 12 columns 200 high, expected `--line-strong` stacked on paid `--primary`, this month's label semi-bold; two `.sseg` segmented controls, currency and Month / Quarter; a key with the highest amount). **Invoices to send**: title, lead, **Download GSP's invoice** and **Upload invoice** on the right; each line: student · university, IDs ("sent back: send a new invoice"), amount on the right. **Commission lines**: **Your students** (`.ern-cards`, auto-fill 230 px: name, university · course, a 6 px green progress bar, "1 of 2 paid · GBP … of GBP …", "Next: …, due …"; picked: outlined 2 px, the lines' lead says whose and **Every student**), then the lines card: search 2fr, **Every university**, **Every status** (Not yet ready, In progress, Paid) in a grid, 8 apart · Transaction (ID, type) · Application · What it's for ("Study period 1 commission", wraps at 130) · Due ("About …" for an estimate) · Amount, right-aligned, its tip "To question an amount, email commissions.gsp@upgrad.com with the transaction ID.", "Estimate, can change until GSP is paid" under an estimate (150 wide) · Status (what the RP reads, with a line under it) · Invoice (**Preview**). Cells padded 10, first and last 20; no scrolling at 1,440. **GSP's invoice** (`.ern-paper`, 940 wide, expandable): Invoice, number and date; From and Bill to; Transaction ID, GSP ID, Student, University, Course, Intake, Study period, Amount; Total per currency; three notes; a signature line "Signed for …"; no GST. **Upload invoice**: the file (PDF, JPG or PNG, up to 10 MB) and the lines it covers, all ticked, Send to GSP |
| Profile | Tabs Business details (Facts), Documents, Branches and team (table + 520 px pop-up), Email preferences |

### 8.1a RP Branch Manager and RP Counsellor

The agency's own people (Nesil, 6 Nov, from the access sheet; the two columns are the same): RP Admin's portal with a **seat**.

- **Menu:** Home, Find courses, Applications, Students. No Earnings (commission –), no agency Profile (the initials open the person's account), no My work, Mail or GSP pages.
- **E:** Find courses (**commission –**: no Base commission, commission sort, Compare row or Student view switch), Students (list, record, documents), Applications (list, record, **Chat**, **Documents**). **–:** an application's Mail and Submission (RP Admin has neither) and commission (no Base commission).
- **Whose:** the Branch Manager sees the students (and their applications) whose counsellor is in their branch; the Counsellor, only their own.
- **Code:** `Seat` in `src/screens/portal/Portal.tsx` (`kind`, `member`, `title`); the seats are set in `App.tsx`.

### 8.2 GSP · Admissions

**Menu** (6 Nov, Nesil's access sheet): Home, Inbox, **My work**, Find courses, Applications, Students, **Recruitment partners**, **Universities**, **Courses**. No Earnings, no agency Profile (the initials open the officer's account), no Master Partners, Institution partners or Announcements.
- **Phone tabs:** Home, Inbox, Find courses, Applications, Students.

| Page | Patterns |
| --- | --- |
| Home | Greeting, tiles |
| Inbox | `MailInbox` (`.mbx`): shared GSP mailboxes, list and reading pane |
| **My work** (`src/gsp/work`, prefix `gw-`) | 3 count tiles; views Assigned to me, My team, Waiting on others; SLA status and Assigned to filters; tick to assign; Reassign above a green Mark as completed; the record is the application (GSP number, university · region); paused SLAs |
| Applications, Application | As RP Admin, plus the status pop-up with reasons, document review (accept, or send back with a reason), mail to universities, Submission, census and fees, document requests; tabs Chat, Mail, Documents, Submission, Logs |
| Find courses, Students | As RP Admin; **no commission** in Find courses (cards, pop-up, Compare, sort, no Student view switch) |
| **Recruitment partners** (RP Ops' page) | View only: list and record (Overview and Logs); no Documents and agreements, Branches, Team, commission statements email or Master Partner |
| **Universities**, **Courses** (GSP · Institution's pages) | View only, every tab (Scholarships, Territory, Submission and contacts; Academic, English); no Update QS ranking |

- **Access, by the 6 Nov sheet:** E for My work, Mail, Find courses, Students (list, record, documents) and Applications (list, record, Chat, Mail, Documents, Submission); V for Recruitment partners, Universities and Courses; commission – everywhere (no Base commission on an application). The view-only pages carry the line "View only: Admissions can look at this page, not change it."

- **Change status** (11 Nov; `institution/applications/StatusDialog.tsx`, shared by every GSP role): "* Required" above the fields; Stage* and Status* (`SelectMenu`); under a line, what the status needs: the university reference ID or No reference ID; the letter as an **Upload the …** button (pill, 44 high, `--surface-2`, a 1 px `--line-strong` border; a file can be dropped on it), with "PDF, JPG or PNG · up to 20 MB" under it; who lodges the visa (radios); Visa granted's **Course start date***; the footer note on the left, Cancel and Change status on the right.
- **Request document** in the chat (shared by every GSP role since 22 Dec, `screens/applications/RequestDocs.tsx`, `.greqs` in `request.css`): each row a grid of the number (28) · the type (`SelectMenu` of GSP · Admin's Request Categories, then the documents Admin's document rules name, then Other (type its name)), or Other with its name on the line under it) · remove (32, kept empty when there's one row); Add another document (secondary, small), What's needed and Due (224) line up with the fields, 36 in from the left and 40 from the right, a 1 px `--line` above What's needed (as wide as the fields); Cancel then Send request on the right. Errors: Select a document for each row; Type the name of each other document; {document} is asked for twice; Say what's needed.
- **Request card** (22 Dec, `.areq--docs`): one message per request. A request of one is the usual `.areq` card (title, note, due, With RP pill). Several: the kicker "Document request · n documents", GSP's note and due once, then `.areq__docs` (a 1 px `--line` above), a row per document: its name (file icon, a check once uploaded) and its pill (`who--you` With RP / Uploaded, to check; `dpill--checking` Pending review; `dpill--verified` Verified), the file with Preview and Download once in. On the RP's side each row has its own Upload (primary, small) and template instead of the pill; Sent to GSP once uploaded. The card turns `is-done` (green) when every document is in.

### 8.3 GSP · Institution

**Menu:** Home, Inbox, **My work**, Students, Applications, Course search, Recruitment partners, **Master Partners** (6 Nov), Institution partners, Universities, Courses, Announcements.
- **Phone tabs:** Home, Applications, Universities, Courses, Institution partners.
- **Access, by the 6 Nov sheet:** E for My work, Course search (commission –), Institution partners (Documents, Commission), Universities (Update QS ranking, Scholarships, Territory, Submission and contacts); V for **Mail**, **Students** (list, record, documents), **Applications** (list, record, Chat, Mail, Submission; Documents and commission –), **Recruitment partners** (RP Ops' page: Documents, Agreement, Branches, Team; commission –), **Master Partners** (Documents and Commission –), **Courses** (Academic, English) and **Announcements**. The view-only pages carry "View only: the Institution Team can look at this page, not change it." GSP · View Only has the same menu, all view only but Course search, without the sheet's hidden items.

| Page | Patterns |
| --- | --- |
| Home | Overview (23 Nov, `Overview`, `.iover`): four stat cards (an icon and label, the count, a breakdown line, warn and bad parts coloured; each opens its page), then the work queue: Tiles, Filter, table, Pager |
| **My work** (`src/institution/work`, `iw-`) | As Admissions; the Institution queue; the record is the institution partner; Queues filter |
| Students, Applications | List page with Pager (20 a page) |
| Recruitment partners | RP Ops' page since 6 Nov, view only: Overview (with Branches and Team), Documents (with agreements), Logs |
| Master Partners | RP Ops' page, view only: Overview, RPs, Logs |
| Institution partners | List; record tabs Overview, Universities, Documents, Commission, Contacts, Logs (23 Nov). Documents are added and edited in a centred pop-up (the chosen file in `FilePick`; the list's files have Preview and Download below the name, their icons in line with the file icon); a New agreement or a Renewal has a Perpetual checkbox under Ends that disables it (23 Nov; Renewal 25 Nov) |
| Universities | List + CSV import; record tabs Overview, Campuses, Images, Courses, Scholarships, Territory, Submission, Logs. A scholarship card (`.isch`): amount, name, then facts Students from, Program levels, Study areas, **Expires** (14 Dec; a grey Expired pill once past), the description, Edit and Remove; its pop-up has a required **Expiry date** (half width, after Amount range) |
| Courses | List; record tabs Basics, Intakes, Fees, Academic, English, Logs, each read-only until Edit |
| Announcements | List; form with preview (`.ianbody`, `1fr 320px`), System info and Logs folds |

### 8.4 GSP · Admin

**Menu:**
- Home, Inbox and **My Work** on their own.
- Then **9 groups**, each opening a flyout:
  - **Dashboards** (3 Dec, `chart` icon): Overview, Admissions, Sales, Finance, Leadership, Targets, Dashboard Settings (blank pages for now: the title and an empty card, `.dash-blank`);
  - **User Modules:** Course Search, Students, Applications;
  - **Partners** (11 Nov; was Institution): Recruitment Partners, Master Partners, Institution Partners, Universities, Courses, Announcements;
  - **User Roles:** Create Roles, Sales Regions, Permission Roles (each page from Nesil's sheet a band that opens and closes, its parts as rows; a page with no parts one band with its level, `.cfg__grouprow--single`; every level pill `.cfg__lv` 120 × 26, No Access on a band on white with a 1 px line), Emails;
  - **Work:** Queues, SLA and Escalation; Task Rules;
  - **Recruitment:** BDM Assignment;
  - **Course Configuration:** Currency Exchange, Living Costs and Fees, Course Tags, Program Level Configuration, Grade Conversion, English Test Equivalence;
  - **Application Configuration:** Application Routing, Document Configuration;
  - **Other Configurations:** Logs.

The group holding the current page wears the lens.
- **Phone tabs:** Home, Applications, Universities, Application Routing, Logs.

| Page | Patterns |
| --- | --- |
| My Work (`src/admin/config/MyWork.tsx`, `mw-`) | Tiles; views Assigned to me, All work, Waiting on others; multi-select Queues, SLA status, Assigned to; tick to assign; Reassign above a green Mark as Completed |
| User Modules, Partners | GSP · Institution's own pages (sentence case); Recruitment and Master Partners are RP Ops' |
| Every configuration page (`src/admin/config/*`) | Page head, `Panel`, table, `EditActions` (Edit → Cancel and Save Changes), Logs fold, Pager, confirmations |
| Sales Regions | Tabs Sales Regions and Nationality Map |
| Queues | One table (no type groups; Create and Edit Queue pop-ups listing members; Shared by: Fewest open, Record owner, To the leader). Working Days has no page in Phase 1 (R900): the calendars are seeded settings that SLAs use |
| Task Rules | 11 Nov: 15 rules in five areas (Applications, RPs, IPs, Unis, Courses, Email, Commission), with the reference's codes; area chips (filters); a table per area (#, when and task, goes to, starts after, SLA, RP reminded, On switch, Edit); short Edit pop-up with time fields (working hours, working days or calendar days); Requests People Can Raise |
| Logs | Table with Source, Role and Sales region filters; CSV |

### 8.5 GSP · RP Ops

**Menu:** Home, Inbox, **My work**, Applications, Students, Course search, Recruitment partners, Master Partners, **Institution partners** (6 Nov).
- **Phone tabs:** Home, Inbox, Applications, Recruitment partners, Master Partners.
- **Access, by the 6 Nov sheet:** E for My work, Course search (commission –), Recruitment partners (record, **Commission**, Documents, Agreement, Branches, Team), Master Partners (Documents, Commission) and **Institution partners** (Documents, Commission); V for **Mail** (the Inbox reads and searches), **Students** (list, record, documents) and **Applications** (list, record, Chat, Documents); – for an application's Mail, Submission and commission, Universities, Courses, Announcements. The view-only pages carry "View only: RP Ops can look at this page, not change it."

| Page | Patterns |
| --- | --- |
| Home | Queue: Tiles, filters, table |
| **My work** (`src/rpops/work`, `rw-`) | As Institution's; the RP Ops queue; the record is RP and its region |
| Applications, Students, Course search | GSP · Institution's pages |
| Recruitment partners | Toolbar (`.ops-tools`); record head; tabs Overview, Documents (Verify, or Reject and send back with a note), Agreement (send, then accept or send back the signed copy, with versions), Logs |
| Master Partners | List; New Master Partner; tabs Overview, RPs (Link an RP), Documents, Commission terms, Logs |
| Recruitment partners › Documents (14 Dec, `Docs.tsx`) | A `.sseg` switch (`.ops-docseg`, 36 high, a count in `--text-3` beside each) under the record tabs: **Onboarding**, **Others**; a switch, not a second row of tabs. **History button** (`.ops-hist-btn`): a 36 px round outlined button with the clock icon, a "History" tooltip, before Preview on each onboarding document and in the agreements table's last column. **History pop-up** (`HistorySheet`, centred `Sheet`): summary chips (`.ops-hist__fact`: uploads, "Sent back twice" on `--you-bg`, Now with the state's pill), then a timeline (`.ops-tl`), newest first: a 28 px dot per step tinted by who acted (upload `--uni`, sent `--gsp`, sent back `--you`, verified or accepted `--ok`), a 2 px `--line` joining them; "Sent back by **name**" and the date on one line; the reason on `--you-bg` with a 3 px `--you-dot` left rule; a file card (name, size, **Current** or **Earlier**, Preview and Download); Preview shows the file in the same pop-up with "Back to the history". **Others** (`OtherDocs`): a `MultiPick` (All categories) and the count; a table File name (30%, wraps after `_` and `-`) · Category · Sub-category · Added by (an **Old platform** grey pill) · Added on · five 34 px icon buttons (eye, download, edit, refresh for Replace, trash, red on hover), each with a tooltip; **Upload a document** (primary) in the section head. Upload, Edit details and Replace share one pop-up: Required note, the file (`FileDrop`), Category, then Sub-category once a category is picked ("Filed under …" as the subtitle when editing). |
| Institution partners | GSP · Institution's page, to use (6 Nov) |

### 8.6 GSP · View Only

**Menu:** GSP · Institution's, as it is: Home, Inbox, My work, Students, Applications, Course search, Recruitment partners, Institution partners, Universities, Courses, Announcements.

- **Everything is view only except Course search.** Pages show what's there; every way to change something is left out: add, edit, delete, status changes, assign, send, upload, link, forward, archive, connect. Looking, searching, filtering, sorting, opening records and tabs, previewing and downloading stay.
- **The view-only line** at the top of every page but Course search: `.iviewonly` (the eye icon, `--surface-2`, caption text), "View only: you can look at everything here. Course search is the one page you can use."
- **What goes, by place:**
  - list pages: Add, Import CSV, Update QS ranking, New announcement;
  - records: status actions (Go live, Pause, Resume, Publish, Hide, Change status), Edit, Edit profile, Add/Remove in each section, the territory, image and submission editors, the partner and counsellor pickers (the counsellor shows as a name);
  - forms that open from a record (an announcement) show locked, without the formatting bar; an empty student section reads instead of opening for editing;
  - applications: Change status, Review, Accept/Reject, Request, Upload, Withdraw, the editable dates; Chat shows its messages with "View only: you can read this chat, not write in it." in place of the message box;
  - My work: no tick column and no actions column;
  - Inbox: read and search only; no New mail, Connect inboxes, Reply, Forward, Archive, Mark as unread or the link-or-forward nudge; a draft opens to read.
- **Course search** works as in GSP · Institution, Apply included; an application started there opens its form, and then reads like the rest.
- **Code:** `ViewOnlyProvider`, `useViewOnly` and `EditOnly` (`src/proto/viewOnly.tsx`). The portal turns it on for every page but Course search; a control that changes something is wrapped in `<EditOnly>` or reads `useViewOnly()`. Every other role is outside the provider, so nothing changes for them.

### 8.7 GSP · Finance

**Menu:** Home, Inbox, My work, **Commissions** (a group, 10 Nov: Commission Lines, Commission Setup, in the flyout; 10 Dec: Setup reworked, shared with GSP · Admin's Commissions › Setup), Students, Applications, Course search, Recruitment partners, **Master Partners**, Institution partners, Universities, Courses. No Announcements. Recruitment partners and Master Partners are RP Ops' pages. The phone tab bar: Home, Inbox, My work, Commission (Lines), Applications.

| Page | Access |
| --- | --- |
| Inbox, My work (`src/finance/work`: the Finance queue's commission claims, invoices, remittances and payouts) | Use |
| Commission Lines, Commission Setup (`src/finance/commission`) | Use |
| Students | Use; a student's **Documents** view only |
| Course search | Use, **without commission** (no Base commission on cards, in the pop-up or in Compare, no commission sort, no Student view switch) |
| Applications | View. The application page has only **Commission** (can be changed) and **Logs**: no Chat, Mail, Documents or Submission, and no document banners |
| Recruitment partners | View (Overview with branches and team, Documents with the agreements, Logs); a **Commission** tab (can be changed) |
| Master Partners | View; the **Commission** tab can be changed |
| Institution partners, Courses | View |
| Universities | View, without QS ranking, Scholarships, Territory, or Submission and contacts |

- **The view-only line** on every page Finance only looks at: "View only, except commission: Inbox, My work, Commissions, Students and Course search are yours to use."
- **Commission Lines** (10 Nov, `CommissionLines`, `.cl*`, `finance/commission/commission.css`):
  - Page head (title, lead, **Export CSV**), then `RecordTabs` **Universities** and **Recruitment partners** with counts, 16 below the head and 16 above the card.
  - In the card's tools, 12 apart: **stage chips** (`.ichip`, 40 high: All, Estimate, In progress, Paid, each with its count after the other filters), with **Clear filters** at the row's right once a filter is set; a **filter row** on a 6-column grid (search 1.5fr, then University or Partner, Regions, Types, Statuses as `Filter` multi-selects, then **Advanced filters**, the toggle Applications uses (`.aadv__toggle`, with a count); all 44 high, 8 apart; 2 columns under 1,100 px, 1 on phones). **Advanced filters** opens a grey panel (`.aadv`) with **Due between** two dates and "Clear these". No count line (10 Nov).
  - **Table** (`.itab.cl__tab`, fixed layout, cells padded 10, first and last 20, top-aligned, everything left-aligned): tick 52 · Transaction 124 (ID, type) · Commission item (University → GSP or GSP → Partner, how it was worked out) · Application (the ID as a link that opens the application page; student; course) · University or Partner 156 (with the invoice, or "Not invoiced yet"; the partner's university) · Due 124 (one line, `.cl__date` doesn't wrap; red when overdue; "Not set"; Paid date) · Amount 128 (Overridden under it) · Status 150 (pill: Expected grey, Ready to invoice / Ready to pay orange, Invoiced blue, Overdue red, Held violet, Paid green, Not payable grey; the hold reason under it) · menu 60.
  - Rows sort by what needs doing: Overdue, Ready, Invoiced, Held, Expected, Paid, Not payable; then by due date. 20 a page.
  - **Row menu** (`MoreMenu`): the next step (Raise Invoice, Record Payment or Mark as Paid), **Override**, **History**. Only lines with a next step can be ticked; ticked lines get a bar above the table (`.cl__bulk`, primary-soft) with each step and its count.
  - **Pop-ups** (`Sheet center`, 620 wide, fields on a 2-column grid 16 × 20): **Raise Invoice** (invoice date, due in days, with the due date as the hint; one invoice for each university and currency), **Record Payment** (received on), **Mark as Paid** (paid on); **Override** (amount and due date, each with its worked-out value as the hint; Hold Yes or No; Reason, required; "Change the amount, due date or hold first" in the footer; a paid line keeps its amount and the difference becomes an **Adjustment** line); **History** (date column 112, then what happened and who, oldest first).
- **The partners' tab** (10 Nov, after Nesil's reference): a partner line is its share of GSP's commission, named with the agreement ("Study period 1: 70% of GSP's GBP 1,554 (Standard agreement 2024)"); the Partner column has the partner's region under it. Its statuses: Expected → **Invoice requested** (blue; the university paid, GSP asked the partner for its invoice; under it "Invoice to check" or "Waiting on the partner") → **Ready to pay** (once GSP accepts the invoice) → Paid; plus Held and Not payable. A paid partner line's menu has **History only**, no Override. Every line's menu ends with **Open Application**.
  - **Invoices to Check** (`.cl-inv`), above the lines when any wait: a card in its own colour (`--you-bg`, `--you-line` border), title with the count, a lead, then each invoice on white (`--surface`, radius 12, padding 12 × 16): a 40 px document tile, the file name, "Partner · lines · amount · sent date", and **Preview** (`PreviewSheet`), **Send Back** (asks what needs fixing; its lines wait for a new invoice) and **Accept** (its lines become Ready to pay).
- **Commission lines, 17 Nov** (`LinesTodo.tsx`): `RecordTabs` To do, All lines, Tiers to unlock. To do: ten `.atile.itile` tiles in a five-column grid (`.clt-tiles`; tone `you` with something to do, `bad` for overdue, `grey` at none), then work lists as cards (`.clt-block`: title with its count in grey, a line under it, rows `.clt-row`: a round icon, a title, a meta line, actions on the right). Tiers to unlock: a head card with a university filter, then a card per tier or scheme (`.clt-tier`: kicker, title, line, an 8 px progress bar, band coupons `.clt-band` (17 Nov, later: the rate on the left in `--t-subtitle`, a 2 px dashed tear line with 16 px notches top and bottom in the card colour, the students and where it stands on the right; `--surface-2`, the current band `--ok-bg` with `--ok` text and **Currently**, reached ones at 70% opacity; 220 to 300 px wide), a green progress bar (`--ok-dot`), and counts by level, region, country and course in a four-column list, each “Name (n)”). Students to confirm shows three rows, then **Show all n** (a link button); each row has **Not continuing** (secondary, asked first in a small pop-up) before **Confirm continuing**.
- **Commission lines' statuses and actions, 17 Nov** (Nesil's tables; `STATUS_TONE` in `data.ts`, actions in `LinesActs.tsx`): one tone map for every status, shared by Commission lines and an application's Commission tab. `grey` Expected, Not payable; `you` (orange, GSP's move) Ready to invoice, Ready to request, To recover; `gsp` (blue) Invoiced, Invoice in review, Approved; `uni` (purple, waiting on the other side) Waiting for university, Invoice pending (was Invoice requested, 21 Dec); `bad` (red) Overdue, Part paid, Held, Re-upload invoice (was Sent back, 21 Dec), Overdue to pay, On hold; `ok` (green) Paid, Recovered. Under each pill, a grey line says what it means for the line (Reminders: due, +7, +14; Chased 10 Nov; GBP 500 paid · Rate dispute; A credit: goes on the next invoice). Rows sort Overdue, Overdue to pay, Part paid, then GSP's moves, then what waits on others, then Expected, Paid, Recovered, Not payable.
- **Commission lines, reworked 14 Dec** (`Lines.tsx`, `LineRecord.tsx`, `LinesExport.tsx`; `.cln-*` list, `.clr-*` record, `.cle-*` pop-ups): `PageHead` with **Upload withdrawals** (secondary) and **Export** (`MoreMenu` with `word`), then `RecordTabs` Universities | RPs. **Pipeline** (`.cln-pipe`): four stage buttons in a grid, 12 apart, with no arrows between them (Nesil, 14 Dec), and All set apart by a line; each a 12-radius card: a dot in the stage's tone (grey, `--you-dot`, `--uni-dot`, `--ok-dot`; All `--primary`), the label, the count at 24 px semi-bold, a 4 px bar of its share; picked: `--primary` border and inset ring on `--primary-soft`. Filters in one grid (search 1.6fr, three filters, More filters); **More filters** is a pop-over card (`--shadow-pop`, 560 wide) with filters two across, Due between and Done. The table fits the card (`table-layout: fixed`, percentage columns, no sideways scroll): the line ID as a chip (`.cln-id`, 24 high, `--surface-2`, 8 radius; a button that opens the record), a type other than course commission as a blue tag, subtexts at caption size 4 apart; a not payable row struck through in `--text-3`; the info mark (`.cln-info`, 24 round) shows its tip on hover or focus. Totals: pills under the table (`.cln-tot`). Ticked bar (`.cln-bulk`) on `--primary-soft`: "n ticked · totals" left, actions right (first primary), the reason on its own line. **Record** (`.clr`): a back link, a kicker (ID chip, side, To review or Verified in `--ok`), the title (type · study period), the route; actions right (Mark verified secondary, one primary, More). **Hero** card: the amount at 34 px left of a divider, the path beside it. **Overview** is the record's first tab (Nesil, 14 Dec): the RP's invoice to check (when there is one), then a **Who pays whom** card, then **The line** card with the facts in three columns (two under 1100 px). Who pays whom: five equal columns (nodes 1fr, legs 0.8fr, at least 140), 16 apart, stacking under 1100 px, as three nodes (32 px round icon, a kicker and the name; this side's node tinted `--uni-bg` or `--you-bg`, the other dashed) joined by legs (the amount over a 2 px arrow, solid `--primary` for this line, dashed for the other); the path as dots joined by equal 2 px lines (done filled `--primary` with a tick, current ringed), in its own panel (Nesil, 14 Dec): 1 px `--line` border, 12 radius, a wash from `--surface` to `--primary-soft`, a 14 px dot grid fading in from the right and a faint ring top right; the first dot sits under the panel's title, its label left-aligned, the last label right-aligned at the panel's edge; facts in six columns under a line. Panels inside the record (`.clr-panel`) open above the tabs with a 3 px `--primary` edge, fields three across, scroll into view and focus their first field. **How it was worked out**: the sum as three boxes (`.clr-sum`, the result in `--primary-soft`) with × and =, then numbered steps. **Log**: a timeline (12 px ringed dots on a 2 px line). Export CSV: columns grouped in cards with counts, a sticky preview of four rows and the file line; Export for Xero: two file cards (Sales blue, Bills orange), the reference format on `--surface-2`, earlier exports as a small table.
  - **Actions** (menu items and the ticked-lines bar, sentence case): Raise invoice, Record payment (Record the rest on Part paid), Request invoice, Mark paid; Chase, Write off the rest, Edit invoice number, Confirm continuing, Fix the terms, Fix key details. An action is for one university or one RP in one currency: with others ticked, its button is disabled and the bar says why (`.cl__bulknote`). A credit has no tick box. 21 Dec: Raise invoice and Mark paid are disabled until verified, with "Mark verified first" (menu `note`, record header `.clr-head__hint`, bulk bar `.cln-bulk__why`, caption size, `--text-2`). 22 Dec (R860): verified **per line**: each line's menu has Mark verified (Back to To review once marked) right after Open; the record's header keeps its Mark verified (secondary) for that line; the ticked-lines bar adds a secondary **Mark verified** for the ticked lines not verified yet, beside the why, which names the line (or how many ticked lines wait). A line already invoiced or paid counts as verified (kicker "Verified: already invoiced" or "paid", no button). Credit note has a Type (Less, More, Less (clawback); clawback only on a paid line) in place of Record clawback. 22 Dec (R862): **Add line** (sheet) has both sides; on Commission lines its Application field is optional, a searchable single-select dropdown (`Pick`, 23 Dec, R938) with a No application link to clear it, and with none it asks University or RP and Currency (selects, from data); an application's Commission tab has no Add line (23 Dec, R937). A changed amount confirms in a small pop-up with a required Reason. Line types come from `LINE_TYPES` (university: Course commission, Volume tier, Extra commission, IP commission; RP: Course commission, Notice).
  - **Confirm pop-ups** open with a summary (`.cl-sum`: a bordered list, label 11rem and value, rows divided by a line; one column on phones): Invoice total, Credits on it, Sent to, Reminders; Owed; Invoice total, Recoveries with it, Reminders; Approved, Recoveries set off, **To pay** (semi-bold). Record payment lists each line on `--surface-2` (`.cl-pay__row`: the line and what's owed, Received, and Why it's short once less is entered; three columns, one on phones). **GSP's invoice** (`InvoicePreview`, wide): the date, due and sender as a `.cl-sum`, the lines (Line, For, Amount, amounts on one line), a Total row; Close and **Download**. Write off the rest and Record clawback are small form pop-ups with a reason.
  - **RP Admin's Earnings** reads `rpReadOf`: Estimate `grey`, To invoice `you`, Invoice in review `gsp`, Sent back `bad`, Approved `gsp` (to be paid by its date), Paid `ok`, To recover `you`, Recovered `ok`; lines the RP isn't shown are left out.
- **Setup, reworked 10 Dec** (`Setup.tsx`, `SetupEdit.tsx`, `.cset*` in `finance/commission/commission.css`; replaces the page, the lists and the record, agreement and notice pop-ups described below; the university terms, IP terms and settings pop-ups stay):
  - **Layout** (14 Dec, Nesil: tabs, as on every other page): page head (title, lead, the tab's Add button, or **Edit settings**), then `RecordTabs` (RP records, Agreements, Notices, Master partners, University terms, Institution partners, Settings, with counts) 16 below, then the tab: a one-line lead in `--text-2`, its note, its card and its Logs, 16 apart.
  - **Note** (`.cset-note`): what's missing, in `--you-bg` with a `--you-line` border, an info icon and a secondary small **Show them** (pressed while showing them). Calm amber, never red.
  - **Tables** (`.itab.cset-tab`): top-aligned, headers may wrap, first column at least 170; a sub-line in `--t-caption` `--text-3` under a value. A number that has records behind it is a link button (RPs on it).
  - **Split bar** (`SplitBar`, `.cset-split`): a 10 px bar of GSP's commission, segments 2 apart: RP `--gsp`, MP `--uni`, GSP `--line-strong`; a key under it (8 px dots, the % semi-bold). **Share steps** (`ShareSteps`, `.cset-steps`): a 22 × 30 bar per band, filled in `--gsp` by its share, the % under it and the first enrolment ("15+") in `--t-micro`. **Time bar** (`.cset-time`): 4 px, 120 wide, `--ok-dot`, an active notice's time gone. **Rates** (`.cset-rate`): `--surface-2` chips, the rate semi-bold then its levels; the layers on top as grey "+ Tiers" words under them.
  - **% or amount** (16 Dec, reverted the same day: `UnitInput` in `finance/commission/parts.tsx`, `.cunitw`): one field (`.cunit`, the input height) with the number on the left and a small switch inside it on the right (`.cunit__seg` on `--surface-2`, 2 px padding, 9 px radius): **%** and the currency code (**Amount** when there's no single currency; then a caption under says "In each university's own currency"); the picked option is `--surface` with a soft shadow. A % over 100 turns the field `--bad` with a caption error under it. A value that can only be a % shows the unit with no switch.
  - **Extra commission** (16 Dec, `ExtrasEditor` in `finance/commission/editors.tsx`): one `RuleCard` per item in a `RuleList` ("Add extra commission"), fields on the card's grid: Name (wide); With the base rate, Paid for and Pays on one row, each with its one-line hint; Earned and How GSP is paid when it's on top for every student; At student number, or the count bands, when it's counted; Counted per, then Retrospective and Counted per country as `Toggle`s, then Country by; Study mode and the conditions (wide). The same card on University and IP terms (IP: no With the base rate).
  - **Intake condition** (16 Dec, `IntakeRange`, `.ccond__range`): two selects, From (required) "to" To (optional, "No end"), months from this month to 12 ahead; To offers only months from From on.
  - **Editors** (`Sheet`, centred, 720 wide, `.cset-sheet`): numbered parts (`.cset-part`: a 26 px grey circle with the number, title, a line; the body indented 38; parts divided by a line, 20 apart). A versioned one opens with `.cset-ver` (`--gsp-bg`, `--gsp-line`): v1 → v2 chips, "Saving makes version 2. Intakes before its date keep version 1; lines already invoiced never change.", and **Applies to intakes from**; its button reads **Save version**, an in-place one **Save**, a new one **Add …**. Yes/no is a `Switch` with a grey line under it that says what the current state does. A segmented control (`Seg`) for two or three choices; its line follows the choice. 22 Dec (R870): each option one short word or two (Less, More, Clawback), never a sentence; an option's label never wraps (`.sseg__label` is `nowrap`; a group too wide for its place wraps whole options); what the chosen option means is one line under the control (`--text-2`, label size), from the same data as the options (Credit note: `CREDIT_NOTE_TYPES`). A preview (`.cset-peek`, `--surface-2`) pictures the share or split live. Every list picker has its name above it (`.cset-lab`). A notice ends with a green summary (`.cset-sum`).
- **Setup, 17 Nov** (Nesil's reference; `SetupMore.tsx`): pop-ups are built from **sections** (`Sect`: a `.csu-sect__title` heading, a line under it, fields two to a row in `.cl__grid`, a line between sections) and **parts** (`Part`, a smaller heading inside a section, `.csu-part__title`); a list inside one (rate rows, promotions, additional commission, bonus schemes, GST destinations, region groups) is a grey card each (`.csu-mile`: its name and a ×) with **Add …** (secondary, small) under it; bands are a From / To / Rate grid (`.csu-nband`); a rate per program level is a three-column grid (`.csu-levels`); **conditions** (`.csu-cond`: the kind, a `MultiPick` or one month, ×) with **Add a condition** as a dropdown of the kinds left. Fields in these forms never push their column wider (`.cl__form .field` columns `minmax(0, 1fr)`; a long multi-select value ellipses). Settings shows **read-only cards** (`.csu-scard`: title, line, a four-column `dl`, `.csu-sfacts`, wide rows spanning) with **Edit settings** in the page head.
- **Setup** (13 Nov, Nesil's screens, which replace older lines below where they differ): the page is titled **Setup** ("Every RP's and every university's commission terms, the agreements GSP issues, its notices, university groups and the settings."), tabs in sentence case **RP records, Agreements, Notices, University terms, Groups, Settings**, "RP" in place of "partner" throughout, a count under each search ("8 records", "4 agreements"). RP records' columns: RP · Sales region · Agreement · Notices · **Own terms** ("78% flat" or —) · From. **Add RP record**: one section, **The RP and its agreement** (`.csu-sect__title`: RP, Agreement, From); no own terms or tax (13 Nov, later). **Add Agreement** in five sections: **The agreement** (Name); **The RP's share** (Share type Flat or Tiered by enrolments; the share or the bands; **Counted per** always, Financial year, Calendar year, Academic year, Intake or Two intakes, its hint saying what the period is; Retrospective); **Payment** (Pay within, filled from Settings; **The RP can claim for (months)**, Settings' months as its placeholder; Additional commission passed on; 13 Nov, later: no hints under Retrospective, the claim period or additional commission, and no note under The RP's share); **Bonus** (name, amount, when: Every enrolment or At an enrolment number, ×, in one row, the enrolment number under "when"; no currency: the amount is in each enrolment's university currency; **Add bonus**); **Details and document** ("Anything else the agreement says"; Choose a file). **Groups**: university groups (Group, its universities, Note; Add Group; Edit, Delete asked first). **Settings**: a card read only until Edit: the RP can claim for (months, 12), pay within for a new agreement (days, 30), GSP's financial year (1 April to the end of March). Form grids use `minmax(0, 1fr)` columns so a row never pushes the pop-up wider. **Notices** (13 Nov, later): a count under the search; Benefit text without a currency; status pill **Waiting for RP Ops to issue** (`you`, orange). **Add Notice** (`sub`: "An offer to RPs for a time, on top of or instead of their agreement."), four sections: The notice (Name; Document type; Notice document; Starts; Ends with a `Checkbox` **No end date** under it that disables Ends); Who it's for (RPs `MultiPick` and a paste row, `.csu-paste`: input and Add); Which enrolments (Destinations, Universities, Program levels, Intake months, `MultiPick`s, "Every …"); What the RP gets (Benefit; With the RP's own share beside it for the share kinds; then the kind's fields: amount; share; bands as a From / To ("and above") / Share (%) grid with ×, `.csu-nband`, and Retrospective; milestone cards `.csu-mile` on `--surface-2` with Milestone N, ×, two fields, and Add milestone). **No hints under its fields** (Nesil).
- **Commission Setup** (10 Nov, `CommissionSetup`, `.csu-*`, after Nesil's reference): page head (its button follows the tab: **Add RP Record**, **Add Agreement**), `RecordTabs` **RP Records, Agreements, Notices, University Terms** with counts, then a line on what the tab holds (`.csu-lead`), its cards 16 apart, and **Logs** last (`Fold`, every change, newest first).
  - **RP Records**: a `Tiles` tile "RPs without a record" (orange; pressed, the list shows those partners with **Add Record**); a search card (420 wide) and the table: RP (name, RP ID) · Sales region · Agreement ("Retired" under it) · Notices · Bank currency ("Not added yet") · From · menu (**Edit**, **Open RP**).
  - **Add / Edit RP Record** (`Sheet center`): RP (`SearchPick`, or fixed text on Edit) · Agreement (active ones; "Not in the list? Add it in Agreements first." opens Add Agreement) · From (date) · Registered for tax (GST, VAT) No/Yes. Edit adds the partner's details read only on a grey panel, 3 across: business name, RP ID, sales region, bank account (last four), bank currency, payee name.
  - **Agreements**: search; Agreement (name, document) · Share ("70% flat", "75% to 85%, by enrolments") · Counted per · Retrospective · RPs · Status (Active green, Retired grey) · menu (**Edit**, **Retire** in red, asked first: "RPs on it keep it. New RP records can't pick it."; Reactivate on a retired one).
  - **Add / Edit Agreement** (680 wide; Edit's note "Applies to commission items made after you save…"): Name · Share type (Flat, By enrolments) · the share (%) or Counted per, with **bands** (from N enrolments, share %; Add Band) · Retrospective · Pay within (days) · Additional commission passed on (%) · **Bonus** (a section under a line: name, amount, currency, then when, on a second row; Add Bonus) · Agreement details (text area) · Agreement document (a dashed file row).
  - **Notices** ("Offers for a time, to the partners listed on each"; **Add Notice** in the head): search (notice or its file); Notice (name, document) · Period ("1 Jan 2026 to 31 Dec 2026", one line) · Applies to (destinations, universities, program levels; "Every course") · Benefit ("GBP 300 bonus per enrolment", "Share 85%") · RPs · Status (Active green, Upcoming blue, Ended grey) · menu (**Edit**, **RPs**, **End Now** in red on an active one, asked first: "Enrolments after today don't get it. Earlier ones keep it.").
  - **Add / Edit Notice** (680 wide): Name · Notice document (required, a dashed file row) · Starts and Ends (the hint: enrolments with a census or enrolment date in the period count) · Destinations, Universities (searched; only the chosen destinations'), Program levels (`MultiPick`, "Every …"; "Empty: every course.") · Benefit (Bonus per enrolment: amount and currency; Share: %) · RPs (`MultiPick` of the records, "Name (AG-1003)").
  - **A notice's RPs** pop-up ("UK Promotion 2026: RPs", "2 RPs may use it."): the document (name, size, **Preview**) in a bordered card; the partners in a bordered list (partner icon, name, RP ID, **Remove** in red); under a line, **Add RPs** (`MultiPick`, "No RPs yet") and "Or paste RP IDs, like AG-1003, AG-1007" with **Add** (an ID without a record says so); the footer's **Add RPs** waits for one.
  - **University Terms** ("What each university pays GSP. Entered before the university goes live."; **Add University Terms** in the head): a tile "Universities without terms" (orange; pressed, the list shows only those); search (university or partner); one list by destination, then name: University (name, its institution partner) · Currency · Rates ("Foundation 15%, …", a fixed amount as "Master's degree NZD 2,500") · Trigger (one line) · Instalments · Pay within · Status (Entered green, **Missing** orange with "—" across) · menu (**Edit**; **Add University Terms** on a Missing one).
  - **Add / Edit University Terms** (680 wide; Edit's note "Applies to transactions made after you save; earlier ones keep their amounts unless overridden."): University (`SearchPick` of those without terms, the country on the right; fixed text on Edit) and Currency (its country's, read only) · **Rates by program level (%)**: all six levels, 3 across, each optional · Fee basis (before or after scholarship) · Trigger (Census date, Enrolment confirmed, Tuition paid) · Instalments · Pay within (days) · Cap per student · **Fixed amount instead, per level** (six fields) and **Tier bands** (From, To "and above", Rate %; Add Band) · **Additional commission** (name, Amount or %, value, On enrolment or With study period 1) · **Bonus** (name, amount, students, year) · **Contract** (required, a dashed file row) · Notes. Sections sit under a line, 16 apart.
- **Commission, on an application, 17 Nov** (Nesil's reference): four cards, 16 apart. **Terms** (`.apc-terms`): the title, the summary in `--text-2` on the same line, **Show all / Hide** (link, chevron) on the right; open: a lead, then a two-column `dl` (label caption `--text-3`, value label size), one column on phones. **Tiers** (`.apc-tiers`): title, "GSP's view only. The RP never sees this.", then the tier and window on the left and "Student n of N · band b · r%" on the right. The two line tables: Transaction (ID on one line, type under it, at least 112) · **How it's worked out** (what it is, how in grey, a grey pill "Not shown to the RP" when hidden, then **Every step**, a small primary link with a chevron that turns) · Due (an estimate's: "About: an estimate" under the date) · Amount (the email tip on the RP table; "Estimate, can change until GSP is paid" under, 150 wide) · Status (pill on one line; "Paid 10 Nov 2025" or "Waiting for Finance to confirm the student continues") · on the RP table an eye `icon-btn` for the invoice. **Every step** opens a row across the table: a numbered list on `--surface-2` (`.apc-steps__list`: a 20 px round number, the step name semi-bold 128 wide, the text in `--text-2`).
- **Commission, on an application** (10 Nov, `AppCommission`, `.apc*`, read from Commission Lines through `LinesCtx`): **University → GSP** (what the university pays GSP: Total expected, Received so far) and **GSP → RP** (what GSP pays the partner: Total the RP earns, Paid so far), each a card with its title, lead, totals and a table: Transaction (ID, type under it) · What it's for ("Study period 1", how it was worked out under it in grey) · Due · Amount · Status (Paid with its date) · and for the partner, Invoice (the same small **Preview** button as Earnings). Cells padded 10, first and last 20; no scrolling at 1,440. "No commission yet" before the student enrols. **No commission lines yet** (22 Dec, Jovial, R874; `NoLinesYet` in `tabs.tsx`, `.apc-none*`): one card. Header: a 40 px wallet circle, the title, a line (GSP: "Finance makes this application's lines once, from {Settings' trigger status} with the Contract details."; RP: "Your commission lines show here once GSP makes them…"; triggered with none applying: says so) and a state pill on the right (Ready to trigger `you`, Not ready yet / Not made yet / Triggered `grey`). Two **figure tiles** (`.apc-none__tile`: `--surface-2`, 1 px `--line`, radius 16, padding 16 20; the key in label `--text-2`, the figure 28 px semi-bold, "On the first-year fee" in caption `--text-3`): "GSP expects from {university}" and "{RP} can expect" (the RP: "You can expect" only), from the Find courses estimate. "Worked out from …" as a caption note with an info icon. GSP roles: a **checklist** ("Before the lines are made": the trigger status reached, with the application's status when not; Contract details complete, or "Contract details: add the …" naming what's missing), a 20 px circle each, filled `--ok-dot` with a check when done. A **footer** (`--surface-2`, a line above): the helper on the left and **Trigger commission lines** (primary, small) on the right; disabled, the helper says what's missing; a role that can't trigger (Admin, View only) has no button and reads "Finance triggers the lines once both are ticked." (or "Ready: Finance triggers the lines."). Under 760 px the pill goes under the title, tiles stack and the button is full width. Before 10 Nov (`CommissionTab`, `.acom__*`): Status (Not due, Due, Claimed, Invoiced, Paid, On hold, Not payable, as pills), the amount (from the course's base commission until saved), the invoice number, invoiced and paid dates, a note, who changed it last. **Edit** opens the fields in place; Invoiced and Paid need the invoice number, Paid needs the date; Save writes to Logs.
- **Commission, on a recruitment partner** (`RpCommissionTab`): payouts Paying or **On hold** (with why; held to begin with while no agreement is accepted), the plan (Standard, Tiered, Custom), the partner's share (%), how often it's paid, statements email, tax ID, bank account (last four digits shown). Edit in place; Save writes to Logs.
- **Code:** `AccessProvider` with `hide` and `show` lists, read with `useHides` and `useShows` (`src/proto/viewOnly.tsx`); the Finance portal sets them with `ViewOnlyProvider` per page (`EDIT` in `src/finance/portal/model.ts`), and a Commission tab re-opens editing inside a view-only page with `<ViewOnlyProvider on={false}>`.

### 8.8 GSP · Global Ops

**Menu:** GSP · Institution's, with **Master Partners** after Recruitment partners: Home, Inbox, My work, Students, Applications, Course search, Recruitment partners, Master Partners, Institution partners, Universities, Courses, Announcements. Built from Nesil's access sheet (E edit, V view, – not shown):

| Page | Access |
| --- | --- |
| My work (`src/globalops/work`: the Global Ops queue), Inbox | E |
| Course search | E; commission – |
| Students (list, record, documents) | E |
| Applications (list, record, Chat, Mail, Documents, Submission) | E; commission – (no Base commission in Key details) |
| Recruitment partners (RP Ops' page) | V; Documents and agreements, Branches, Team, commission – (the record is Overview and Logs) |
| Master Partners (RP Ops' page) | V; Documents and Commission – (Overview, RPs, Logs) |
| Institution partners | V, Documents V; Commission – |
| Universities | List V (no Update QS ranking, no Add a university); record E; Scholarships E; **Territory V**; Submission and contacts E |
| Courses | List and record V; **Academic E, English E** |
| Announcements | E |

- **The view-only line** on the pages it only looks at: "View only: Global Ops can look at this page, not change it."
- **Code:** `src/globalops` (portal, model, user, My work); `VIEW` lists the view-only pages, `HIDE` and `SHOW` what's left out and what's re-opened for editing (`course.academic`, `course.english`) inside a view-only page; a section that's view only inside an editable record (Territory) sits in `<ViewOnlyProvider on>`.

### 8.9 GSP · Recruitment

**Menu:** Home (RP Ops' queue of partners), My work, Students, Applications, Course search, Recruitment partners, Master Partners, Institution partners. From Nesil's access sheet (E edit, V view, – not shown):

| Page | Access |
| --- | --- |
| My work (`src/recruitment/work`: the Recruitment queue) | E |
| Mail (Inbox) | – (no Inbox in the menu) |
| Course search | E; commission – |
| Students (list, record, documents) | V |
| Applications | List and record V; **Chat E**; Documents V; **Commission V** (the Commission tab, without Edit); Mail and Submission – |
| Recruitment partners (RP Ops' page) | List and record E; **Branches E, Team E**; Documents and agreements V; **Commission V** |
| Master Partners | V, Documents and Commission V |
| Institution partners | V, Documents and Commission V |
| Universities, Courses, Announcements | – |

- **The view-only line:** "View only: Recruitment can look at this page, not change it" (on Applications: ", except an application's chat").
- **Commission, editable or not:** the Commission tabs are view only unless a role opens them: Finance shows `app.commission`, `rp.commission` and `mp.commission.edit`; Recruitment shows the tabs and keeps them view only (`app.commission.view`, `rp.commission.view`).

### 8.10 GSP · Institution Ops

**Menu:** Home, Inbox, My work, Course search, Institution partners, Universities, Courses, Announcements. From Nesil's access sheet (E edit, V view, – not shown):

| Page | Access |
| --- | --- |
| My work (`src/instops/work`: the Institution Ops queue), Mail | E |
| Course search | E; commission –; with Students and Applications –, **no student picker, Shortlist or Apply** |
| Students, Applications, Recruitment partners, Master Partners | – |
| Institution partners | V (Documents and Commission too) |
| Universities (Update QS ranking, Scholarships, Territory, Submission and contacts), Courses (Academic, English), Announcements | E |

- A link to a page it doesn't have (a notification about an application) opens Home.
- **Code:** `src/instops`; `courses.students` hides Course search's student, shortlist and Apply.

### 8.11 How roles share code

- GSP · Admin and GSP · RP Ops use GSP · Institution's pages (Students, Applications, Course search, Universities…). GSP · View Only is GSP · Institution's portal with `viewOnly` on. GSP · Finance (`src/finance`) GSP · Global Ops (`src/globalops`), GSP · Recruitment (`src/recruitment`) and GSP · Institution Ops (`src/instops`) use GSP · Institution's and RP Ops' pages with access set per page.
- When a role needs a page to differ, it gets **its own copy** in its folder, and the original stays as it was. Examples: RP Ops' Recruitment partners, and each role's My work.
- **CSS is global, so prefix class names per area:**
  - `i*`: Institution;
  - `g*`: Admissions;
  - `ops-`: RP Ops;
  - `cfg__`, `wk-`, `mw-`, `fx__`, `lc__`, `lg__`: Admin;
  - `gw-`, `iw-`, `rw-`: the My work copies.

---

## 9. Accessibility

- **Focus:** `:focus-visible` is a 2 px `--focus` outline, offset 2, radius 6. Inputs show focus with a `--focus` border plus `--input-glow`. **Never remove focus styles.**
- **Skip link** to `#main`. The page's main area is focused on navigation.
- **Visually hidden text:** use `.vh` for labels that are only for screen readers, such as "(required)", "Tick {task}", "Unread:" or "Actions" column headers.
- **Target sizes:**
  - buttons 44 (small 36);
  - inputs 48 (44 in toolbars);
  - icon buttons 32, with a 44 tap area;
  - nav items 42;
  - tab-bar tabs 56;
  - the switch's tap area 44 × 32.
- **Contrast:**
  - text tokens are tuned (`--text-3` is 5.9:1);
  - control borders meet 3:1 (`--line-input`);
  - glass swaps in `--text-3-glass`;
  - small red text uses `--brand-red-text`.
- **Colour is never the only signal:** every owner and status colour carries a word.
- **ARIA:**

  | Component | Pattern |
  | --- | --- |
  | Pop-ups | `dialog` + `aria-modal`, focus trap, focus returns to the opener |
  | Confirmations | `alertdialog`, Cancel focused first |
  | Tabs | `tablist`, roving tabindex |
  | Nav | `aria-current="page"` |
  | Chips, tiles | `aria-pressed` |
  | Pager | `nav` + `role="status"` |
  | Toast | `aria-live="polite"` |
  | Dropdowns | ARIA 1.2 combobox / listbox |
  | Menus | `menu` / `menuitem` |
  | Switch | `role="switch"` |
  | Field errors | `role="alert"`, linked by `aria-describedby` |

- **Motion:** respects `prefers-reduced-motion` (section 2.12).
- **Glass:** respects `prefers-reduced-transparency` and `prefers-contrast: more` (section 2.14).
- **Phones:** inputs are 16 px so iOS doesn't zoom, and safe-area insets are used in the frame and the bottom sheets.

---

## 10. Light and dark

- Every screen works in both. **Light is the default.** There's no "match my device" mode, and the choice is stored in `gsp-theme`.
- Dark values sit under `:root[data-theme="dark"]` in `tokens.css`. **Use tokens, and dark mode follows for free.** Never write a colour in a component.
- **Every dark value is listed beside its light value** in the colour tables: neutrals and brand (2.3), owner colours (2.4), status (2.5), AI (2.6), and shadows (2.10). Glass has its own dark tint (2.14).
- **What changes in dark mode:**
  - the primary colour turns light blue, so **primary buttons invert** (light button, dark text);
  - owner and status backgrounds become translucent tints, and their text gets lighter;
  - shadows turn black and stronger.
- **What stays light in both themes:** document "paper" previews stay white.
- **Check every screen in both themes** before it's done.

---

## 11. Prototype-only: don't build

- **`src/proto/`:**
  - the **Role** and **Prototype** buttons at the bottom right;
  - review states, the theme and device switches, and reset;
  - **Connect** and **Side by side**;
  - the phone frame (`stage.css`), except the `.app` container rule, which the product needs.
- **Review presets** (`*/presets.ts`) and hash links (`#portal-verified`…) in `App.tsx`; `data/testing.ts`.
- **The "Prototype: the RP uploads the signed copy" button** in RP Ops' Recruitment partners.
- **Sample data** in `src/data/` and each role's `data/` folders. People's names in GSP · Admin come from the PM's staff list.
- **State:** it's held in memory and resets on reload. Only these are kept in `localStorage`: the role, the theme, Connect, and the registration draft.
- **Watch for leaks into the product:** two prototype styles are used by product screens (section 12, D10).

---

## 12. Known gaps to resolve

These were found while writing this page. Fix them while building, following this page.

| # | What's wrong | The fix |
| --- | --- | --- |
| D1 | **Two copies of shared helpers:** `Pager` / `usePaged` / `useAsk` are in both `institution/records/parts.tsx` and `admin/config/parts.tsx`; `MultiPick` is in `components/` and `institution/records/` | Build one of each, in the shared components |
| D2 | **My work is built four times** (`admin/config/MyWork.tsx`, `gsp/work`, `institution/work`, `rpops/work`), and its heads differ from the standard: `-0.01em` tracking with a `--t-body` lead | Build one component, configured per role (its views, queue, record column and text case), using `PageHead` (`-0.022em`, `--t-subtitle` lead) |
| D3 | **`--sp-14`** is used through a fallback but isn't a token | Add `--sp-14: 14px` to `tokens.css` |
| D4 | **Motion durations** in JS are hard-coded (0.18 to 0.32 s, and more), not taken from `--dur-*` | Map them to tokens (section 2.12) |
| D5 | **`--shell-top: 64px`**, but the top strip is 68 px | Set it to 68 px |
| D6 | **Some `@media` rules** follow the window, not the app container | Move them to `@container app` |
| D7 | **`rpops/records/Confirm.tsx`** is a separate confirmation, without the close icon | Use `ConfirmDialog` |
| D8 | **No shared Textarea or Radio** component | Add both, matching `TextInput` and `Checkbox` |
| D9 | **Stacked pop-ups** share the id `sheet-title` | Give each pop-up a unique id |
| D10 | **Prototype styles leak:** `.proto__close` is used by the product chat; the phone toast sits at `bottom: 150px` to clear the prototype buttons | Give the chat a product class; lower the toast (section 11) |
| D11 | **Stale comments:** `tokens.css` and `applications.css` call the AI colour "teal" | Correct them: it's the magenta-to-cyan gradient |

---

*Last updated 5 Nov 2026. Keep this page in step with `tokens.css` and the components (see "Keeping this page current" at the top).*
