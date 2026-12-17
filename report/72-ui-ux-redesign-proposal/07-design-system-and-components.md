# 07 — Design system v2 (tokens and components)

Today: `app/globals.css` is 708 lines of hand-written classes (`ds-*`, `public-*`, `home-*`, `studio-*`), `components/design-system/primitives.tsx` is 27 lines, and many components mix Tailwind utilities with these classes. The proposal is one documented component library, driven by the theme tokens from file 03.

## 1. Tokens

| Group | Tokens | Source |
|---|---|---|
| Colour roles | `primary`, `accent`, `highlight`, `bg`, `surface`, `surface-2`, `text`, `muted`, `border`, `focus`, `success`, `warning`, `danger` + 50–950 scales for primary and accent | `SiteTheme` (file 03) |
| Type | `--font-heading`, `--font-body`, `--font-reading`, `--font-mono`; fluid scale `--step--1 … --step-6` using `clamp()` | `SiteTheme.heading_font/body_font/type_scale` |
| Space | 4 px base: `--space-1 … --space-24`; section padding `--section-y` (comfortable/compact) | `SiteTheme.density` |
| Radius | `--radius-sm/md/lg/full` from square/soft/round | `SiteTheme.radius` |
| Shadow | `--shadow-1/2/3` (soft, low-opacity, tinted with primary) | `SiteTheme.card_style` |
| Motion | `--ease-out`, `--dur-fast 150ms`, `--dur-base 220ms`, `--dur-slow 400ms`; set to 0 when motion = none or `prefers-reduced-motion` | `SiteTheme.motion` |
| Layout | `--container 1200px`, `--reading 720px`, `--wide 1440px` | fixed |

Tailwind v4 `@theme inline` maps these, so components can use `bg-primary`, `text-muted`, `rounded-[--radius-md]` and so on.

## 2. Component inventory

### Foundation
`Icon` (Lucide + brand icons) · `Button` (solid / outline / soft / ghost / link; sizes; with icon; loading) · `IconButton` (with required `label`) · `Badge` / `Chip` (status, tech, category; removable) · `Avatar` (image or initials) · `Tooltip` · `Divider` · `VisuallyHidden` · `Skeleton`

### Layout
`Container` · `Section` (with eyebrow, title, intro, actions, variant: plain / tinted / primary / pattern) · `Grid` / `Bento` · `Stack` · `SplitHero` · `StickyAside`

### Navigation
`SiteHeader` · `MegaMenu` · `MobileSheet` · `BottomTabBar` (optional) · `Breadcrumbs` · `Tabs` · `Pagination` / `LoadMore` · `CommandPalette` · `BackToTop` · `ReadingProgress`

### Content cards
`ProjectCard` (device frame) · `ArticleCard` · `CredentialCard` · `ExperienceCard` (logo, grouped roles) · `ServiceCard` · `InitiativeCard` · `TestimonialCard` · `PersonCard` (influence) · `BookCard` · `StatCard` (count-up) · `ChannelCard` (contact) · `LogoWall` · `TimelineItem` · `QuoteBlock`

### Media
`DeviceFrame` (browser / phone / tablet) · `ResponsiveImage` (Cloudinary loader, focal point, blur placeholder) · `Lightbox` (swipe, keyboard, caption) · `Carousel` (scroll-snap, accessible buttons) · `VideoEmbed` (privacy-enhanced YouTube, click to load)

### Forms (public and Studio share them)
`Field` (label, hint, error, counter) · `TextInput` · `TextArea` (auto-grow) · `Select` · `Combobox` (searchable, used for platforms, skills, organisations) · `ChipSelect` (enquiry type) · `Checkbox` / `Switch` · `DateWithPrecision` (already exists) · `ColorField` (swatch + hex + picker + contrast badge) · `FontField` (preview of each font) · `ImageField` (upload, crop, focal point, alt text) · `IconPicker` · `SortableList` (drag + keyboard)

### Feedback
`Toast` (exists in Studio; move to shared) · `Alert` / `Callout` · `EmptyState` (illustration + text + action) · `ConfirmDialog` (exists) · `Dialog` / `Drawer` · `ProgressRing` (profile completeness)

### Social
`SocialIcons` (placement + style props) · `ShareButtons` · `WhatsAppButton` · `FloatingContact`

## 3. Rules

1. **No page-specific CSS classes** for things the system has (no more `.home-button-gold`). Pages compose components.
2. **Every colour comes from a token.** A lint rule (stylelint or a small script in CI) rejects hex values in components.
3. **Every icon-only control has `label`**, enforced by TypeScript (`label: string` required on `IconButton`).
4. **Images always go through `ResponsiveImage`.** It picks the size and warns in development when the source is narrower than the rendered width (this would have caught the blurry insights cover).
5. **Motion through one hook** (`useReveal`), which turns itself off for reduced motion.
6. **Dark mode for free:** components never use `white`/`black`, only roles.

## 4. Library and tooling suggestions

| Need | Suggestion | Why |
|---|---|---|
| Accessible primitives (dialog, popover, tabs, combobox, tooltip) | **Radix UI primitives** or **React Aria Components** | Correct keyboard and ARIA behaviour without writing it by hand. The project currently hand-writes focus traps (`navigation.tsx`). |
| Ready-made styled components on top | **shadcn/ui** pattern (copy components into `components/ui`, styled by our tokens) | You own the code; it works with Tailwind v4 and CSS variables. |
| Icons | `lucide-react` + per-icon imports of `simple-icons` | Tree-shakable. |
| Colour maths (OKLCH scales, contrast) | `culori` (frontend) + a small Python contrast function (backend validation) | Even shade steps; the same rule on both sides. |
| Drag-and-drop ordering | `@dnd-kit/core` + `@dnd-kit/sortable` | Accessible, keyboard sensor. |
| Animation | `motion` (already a dependency) | Already installed. |
| Command palette | `cmdk` | Small and accessible. |
| Forms in the Studio | `react-hook-form` + `zod` | Today every form is plain `useState` with hand-written error mapping; this cuts code and gives consistent validation. Optional. |
| Component preview and docs | **Storybook** or a private `/admin/design-system` page | Lets the owner and developers see every component in every preset. |

## 5. Where the existing code fits

- `components/design-system/primitives.tsx` and `interactive.tsx` → replaced by `components/ui/*`.
- `components/admin/ui/*` (`fields.tsx`, `form-dialog.tsx`, `confirm.tsx`, `busy-button.tsx`, `image-field.tsx`, `skill-chips.tsx` …) → moved into the shared library where they are generic, and restyled by tokens.
- `components/public/certificate-gallery.tsx`, `gallery-grid.tsx`, `portfolio-grid.tsx` → keep the logic (filtering, accessibility); swap the markup to the new cards.
- `app/globals.css` → shrinks to base styles, theme variables, prose styles (`.prose` for articles) and print styles.

## 6. Accessibility checklist (applies to every component)

- Colour contrast checked against the active theme (light and dark).
- Focus visible with `--focus`, 2 px outline and 2 px offset.
- All interactive targets ≥ 44 × 44 px.
- Dialogs: focus trap, Escape, return focus, `aria-modal`, background inert.
- Carousels: pause on hover/focus, buttons labelled, no auto-advance by default.
- Count-up numbers: the final value is in the DOM for screen readers (`aria-live="off"`, animate the visual only).
- Forms: labels, hints linked with `aria-describedby`, errors announced, required marked in text not only colour.
