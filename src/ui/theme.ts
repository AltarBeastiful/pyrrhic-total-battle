/**
 * The theme **is** the design (ADR-0008, `docs/plans/ui-foundation-mantine.md` §2). Colour, radius,
 * spacing, fonts and every component default live here; a section never invents one.
 *
 * Two things share this file on purpose. The first half is the app's own light/dark switch, which
 * predates Mantine: the stored preference is `system | light | dark`, resolved to a concrete value
 * and written to `data-theme` on `<html>`. The second half is the Mantine theme, plus a colour
 * scheme manager that *mirrors* that attribute — one source of truth, two attributes that agree
 * (`data-theme` and `data-mantine-color-scheme`), which is friction 3 of investigation 0007 closed.
 */
import {
  createTheme,
  defaultVariantColorsResolver,
  type CSSVariablesResolver,
  type MantineColorScheme,
  type MantineColorSchemeManager,
  type MantineColorsTuple,
  type MantineThemeOverride,
  type VariantColorsResolver,
} from '@mantine/core';

import type { Theme } from '@/state/schema';

import {
  CHIP_TINT,
  COLORS,
  DEPTH,
  FILLED_SHADE,
  GOLD,
  inkOn,
  OFF_LABEL,
  ON_DIMMED,
  PAPER,
  PITCH,
  SEEDS,
  SLATE,
  SURFACE,
} from './palette';
import classes from './theme.module.css';

// The palette is a module of its own so `pnpm contrast` can import it under plain Node; everything
// the app reads by name still comes from here.
export { contrastPairs, inkOn, ramp, SEEDS } from './palette';
export type { ContrastPair, PyrColorName } from './palette';

// ---- the app's own attribute -------------------------------------------------------------------

export type ResolvedTheme = 'light' | 'dark';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function media(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia(DARK_QUERY);
}

export function systemTheme(): ResolvedTheme {
  return media()?.matches === true ? 'dark' : 'light';
}

export function resolveTheme(theme: Theme): ResolvedTheme {
  return theme === 'system' ? systemTheme() : theme;
}

export function applyTheme(
  theme: Theme,
  root: HTMLElement | null = globalThis.document?.documentElement,
): void {
  if (!root) return;
  root.dataset.theme = resolveTheme(theme);
}

/**
 * Keep the document in sync while the OS preference changes. `currentTheme` is read on every event
 * so the subscription survives a preference change in the store.
 */
export function watchSystemTheme(currentTheme: () => Theme): () => void {
  const query = media();
  if (!query) return () => undefined;
  const listener = (): void => {
    if (currentTheme() === 'system') applyTheme('system');
  };
  query.addEventListener('change', listener);
  return () => {
    query.removeEventListener('change', listener);
  };
}

// ---- the ramps, as Mantine wants them ----------------------------------------------------------

/** `palette.ts` returns plain arrays; Mantine wants its ten-tuple. Same ten strings either way. */
const tuple = (shades: readonly string[]): MantineColorsTuple => shades as unknown as MantineColorsTuple;

const RAMPS: Record<string, MantineColorsTuple> = Object.fromEntries(
  Object.entries(COLORS).map(([name, shades]) => [name, tuple(shades)]),
);

const INTER =
  "'Inter Variable', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const FRAUNCES = "'Fraunces Variable', ui-serif, Georgia, 'Iowan Old Style', 'Times New Roman', serif";

// ---- the stacking ladder -----------------------------------------------------------------------

/**
 * **One ladder, in one place** — the sheets and dialogs as steps of it, and every Mantine popover
 * above all of them.
 *
 * A control the player opens inside a sheet *is a popover*: `Select` (the equipment editor's type
 * and quality, the custom mercenary's role and race, …) renders a portalled `Popover` whose
 * z-index Mantine hard-codes at 300. That was below the sheet's own 320, so the list opened **behind
 * the sheet it was raised from**: the sheet's overlay took every click meant for an option and the
 * two selects of the equipment editor could not be filled at all (owner, 2026-09-28, having just
 * added a piece — "the select for equipment type is not clickable… quality has the same problem").
 * No amount of styling or a prop on one `Select` fixes a class of them, so the popover step is set
 * once, in the theme, above every container a control can open one from.
 *
 * The steps the app paints itself are read from here, never repeated: `Sheet`, `Dialog` and
 * `MarchSheet` take their z-index from this object, and a test holds the popover above all of them.
 * The page's edges are CSS (`shell.module.css`, `kit.module.css`) and are named so the whole ladder
 * reads in one place: app bar 100, command bars 250 (below `marchSheet`, which is raised over a
 * phone's), the skip link 400 — the only thing above a popover, and only for the frame in which a
 * keyboard is on it.
 */
export const LAYERS = {
  /** The phone's March sheet, raised from the bottom over the command bars. */
  marchSheet: 300,
  /** A kit `Sheet`: every setup editor. */
  sheet: 320,
  /** A kit `Dialog`: the one thing allowed to interrupt a sheet. */
  dialog: 340,
  /** Every popover, tooltip and dropdown — Mantine's own default is 300, which is *behind* a sheet. */
  popover: 360,
} as const;

// ---- the theme ---------------------------------------------------------------------------------

/**
 * `filled` is the one variant Mantine decides the ink for in JavaScript, from the *light* scheme's
 * shade, which is how a near-white accent shipped white-on-white in the spike. Every filled theme
 * colour is pointed at the per-scheme ink this file computes instead; everything else is Mantine's.
 */
const variantColorResolver: VariantColorsResolver = (input) => {
  // `gold` is ours, not Mantine's: the metal is painted by `theme.module.css`, and the resolver is
  // only asked for something the library can understand so hover, active and the ring keep working.
  if (input.variant === 'gold') {
    return { ...defaultVariantColorsResolver({ ...input, variant: 'filled' }), color: GOLD.ink };
  }
  const resolved = defaultVariantColorsResolver(input);
  if (input.variant !== 'filled') return resolved;
  const [name, shade] = (input.color ?? input.theme.primaryColor).split('.');
  if (shade !== undefined || name === undefined || !(name in RAMPS)) return resolved;
  return { ...resolved, color: `var(--pyr-on-${name})` };
};

export const theme: MantineThemeOverride = createTheme({
  primaryColor: 'brass',
  primaryShade: FILLED_SHADE,
  autoContrast: true,
  luminanceThreshold: 0.4,
  variantColorResolver,
  white: PAPER,
  black: PITCH,
  // Mantine's own `red` and `yellow` are what a stock `color=` reaches for, and neither clears
  // 4.5:1 on our sheets — its yellow alert label ships at 2.68:1. Both are pointed at a ramp of
  // ours, so a stray stock colour still lands somewhere `pnpm contrast` has checked.
  colors: { ...RAMPS, dark: tuple(SLATE), red: tuple(COLORS.danger), yellow: tuple(COLORS.brass) },

  fontFamily: INTER,
  fontFamilyMonospace: "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace",
  // Inter titles everything (D-19); Fraunces sets numerals only, through the `numeral` Text variant.
  // The sizes are the design's four text steps and nothing else — Mantine's own ramp walks through
  // 14, 18 and 20 px, which `docs/design.md` §3 does not have. `h2` is *the* section title: every
  // section renders `Title order={2}` with no size of its own (M-09 polish list).
  headings: {
    fontFamily: INTER,
    fontWeight: '600',
    sizes: {
      h1: { fontSize: '1.5rem', lineHeight: '2rem' },
      // 15 px, not 21: direction A's section title is a *label* over a dense form, and the figures
      // inside the panel are what the eye is meant to land on (design plan §5.5, artboard `h2`).
      h2: { fontSize: '0.9375rem', lineHeight: '1.375rem', fontWeight: '600' },
      h3: { fontSize: '1rem', lineHeight: '1.5rem' },
      h4: { fontSize: '1rem', lineHeight: '1.5rem' },
      h5: { fontSize: '0.8125rem', lineHeight: '1.125rem' },
      h6: { fontSize: '0.8125rem', lineHeight: '1.125rem' },
    },
  },
  // The scale of `docs/design.md` §3: 13 label · 16 body · 21 title · 24 count.
  fontSizes: { xs: '0.8125rem', sm: '0.8125rem', md: '1rem', lg: '1.3125rem', xl: '1.5rem' },

  // Said out loud rather than left to Mantine's default, because design rule 24 turns on it: a
  // keyboard gets a 2 px ring in the accent with 2 px of offset on *every* focusable, and a pointer
  // gets none. Mantine draws it from `--mantine-primary-color-filled`, which is brass 7 on a light
  // page and brass 5 on a dark one — both checked by `pnpm contrast` against all four surfaces.
  // Text fields are the exception Mantine leaves as a border-colour change; `global.css` closes it.
  focusRing: 'auto',

  defaultRadius: 'sm',
  radius: { xs: '0.25rem', sm: '0.5rem', md: '0.75rem', lg: '1rem', xl: '1.75rem' },
  // Compressed on purpose (4 · 8 · 12 · 16 · 24): TotalStack fits a whole army on one screen and
  // Mantine's stock scale (10 · 12 · 16 · 20 · 32) would push the March below the fold.
  spacing: { xs: '0.25rem', sm: '0.5rem', md: '0.75rem', lg: '1rem', xl: '1.5rem' },

  cursorType: 'pointer',
  respectReducedMotion: true,

  components: {
    Text: {
      // Mantine has no "numerals" slot, so the one place Fraunces is allowed is a Text variant.
      classNames: (_theme: unknown, props: { variant?: string }) => ({
        root: props.variant === 'numeral' ? classes.numeral : undefined,
      }),
    },
    // --- density (plan §2; TotalStack's own sizes) -----------------------------------------
    Button: {
      defaultProps: { size: 'sm' },
      // `variant="gold"` is the one control on the page that is gilded: Generate (design plan §5.5).
      classNames: (_theme: unknown, props: { variant?: string }) => ({
        root: props.variant === 'gold' ? classes.gold : undefined,
      }),
    },
    // The track is a well and the chosen segment is the raised step, as the artboard draws it. The
    // library's own grounds are `gray-1` / `dark-8`, neither of which is a surface of ours.
    SegmentedControl: {
      defaultProps: { radius: 'sm' },
      styles: {
        root: {
          background: 'var(--pyr-sunken)',
          border: '1px solid var(--pyr-well-border)',
          boxShadow: 'var(--pyr-well-shadow)',
          padding: '3px',
        },
        indicator: {
          background: 'var(--pyr-raised)',
          boxShadow: '0 1px 0 rgb(255 255 255 / 6%) inset',
        },
      },
    },
    TextInput: { defaultProps: { size: 'sm' } },
    Select: { defaultProps: { size: 'sm' } },
    NumberInput: {
      // A field's sentence is at the caption size, not the 11 px Mantine writes on the element (as `Switch`).
      styles: { description: { fontSize: 'var(--mantine-font-size-xs)' } },
      defaultProps: {
        size: 'sm',
        hideControls: true,
        thousandSeparator: ' ',
        // Every figure on this page is retyped from the game: landing in one selects the old value.
        // Measured in investigation 0011: it holds for a mouse press anywhere in the field and for
        // a keyboard focus, so the next keystroke replaces the figure (design rule 9).
        onFocus: (event: { currentTarget: HTMLInputElement }) => {
          event.currentTarget.select();
        },
        // …and the pool's glyph is decoration, not a control: without this it sits over the first
        // 34 px of a 200 px field and swallows the press that should land in the field
        // (investigation 0011).
        leftSectionPointerEvents: 'none' as const,
      },
    },
    NativeSelect: { defaultProps: { size: 'xs' } },
    // The avatar in the app bar is 32 px, and Mantine writes its initial at size ÷ 2.5 = 12.8 px.
    // Which profile you are in is information, so it sits on the 13 px floor like everything else.
    Avatar: { vars: () => ({ root: { '--avatar-placeholder-fz': 'var(--mantine-font-size-xs)' } }) },
    // `xs` is 18 px, below the 24 px target minimum Material asks for; `sm` is 26 px. The corner
    // gear asks for its own 18 px explicitly, because it is a badge on a chip, not a row control.
    ActionIcon: { defaultProps: { size: 'sm' } },
    Badge: {
      defaultProps: { size: 'xs' },
      // Mantine's badge sizes carry their own type ramp in hard pixels — `xs` is 9 px and `lg` is
      // the first step that clears 13. The badge stays `xs`-small (20 px tall, 6 px of side
      // padding) and its label is written at the design's floor instead (design rule 19;
      // investigation 0011 measured "15 STACKS" at 9 px and "3 on but empty" at 10 px).
      vars: () => ({
        root: {
          '--badge-fz': 'var(--mantine-font-size-xs)',
          '--badge-height': '1.25rem',
          '--badge-padding-x': '0.375rem',
        },
      }),
    },
    Chip: {
      defaultProps: { size: 'xs', variant: 'light', radius: 'sm' },
      // The artboards' chip is the height of the well beside it — 30 px — with a 13 px label, which
      // is neither Mantine's `xs` (23 px) nor its `sm` (28 px, wider padding). The variables are the
      // documented way to say so. There is no check mark (owner, 2026-09-13): a chip that is on is
      // tinted and bordered in its group's colour, so the two paddings are the same.
      //
      // `--pyr-chip-ink` is ours and is the whole of the selection language (`palette.ts`, the
      // `CHIP_TINT` comment): the **strong** shade of the chip's own colour — the one every ramp
      // clears 5:1 with against every surface — rather than Mantine's `light-color`, which is the
      // near-black end on a light page and the near-white end on a dark one and so carries no hue
      // at all. It is a variable of our own instead of an override of `--chip-color` so the
      // library's own resolver is left exactly as it is.
      vars: (_theme: unknown, props: { color?: string }) => ({
        root: {
          '--chip-size': '1.875rem',
          '--chip-fz': '0.8125rem',
          '--chip-padding': '0.5625rem',
          '--chip-checked-padding': '0.5625rem',
          '--pyr-chip-ink': `var(--mantine-color-${props.color ?? 'brass'}-filled)`,
        },
      }),
      classNames: {
        // The label is the chip you see — Mantine's root is only the box the input and the label
        // sit in — so both states are written there (`theme.module.css`). It also grows past the
        // 30 px when a chip carries a second, dimmed line ("HP +25 %", investigation 0006).
        label: classes.chipLabel,
        root: classes.chip,
        // The check mark is gone: the glyph and the code are the chip, and the state is spoken.
        iconWrapper: classes.chipIcon,
      },
    },
    // The things already chosen (the hired mercenaries, a march's equipment) are **on**, so they
    // wear the on state of the selection language and not Mantine's near-invisible grey.
    Pill: { defaultProps: { size: 'md' }, classNames: { root: classes.pill } },
    // A method or an objective is the same question a chip asks, asked in sentences: the chosen
    // card is tinted and ringed like a chip that is on. Its own text stays at full strength in both
    // states — a card's description is prose to read before choosing, not a chip's label.
    RadioCard: { classNames: { card: classes.choiceCard } },
    // The sentence under a switch row is the one that explains the option. Mantine derives its
    // size from the control's (`sm` − 2 px = 11 px here), which is under the design's floor, and it
    // writes that on the element itself, so the variable above cannot reach it (design rule 19;
    // investigation 0011 measured the Battle card's option sentences at 11 px).
    Switch: { styles: { description: { fontSize: 'var(--mantine-font-size-xs)' } } },
    // **One line, everywhere** (docs/design.md §4). A rule between the parts of a card, a menu or a
    // sheet is the hairline and nothing stronger; Mantine draws its dividers in the *field* colour,
    // which is the ≥ 3:1 edge a control wears and reads as a border round a block.
    Divider: { styles: { root: { borderColor: 'var(--pyr-hairline)' } } },
    Menu: { styles: { divider: { borderColor: 'var(--pyr-hairline)' } } },
    // Every dropdown in the app is a `Popover` underneath — `Select`, `MultiSelect`, `Autocomplete`,
    // `TagsInput`, `Combobox`, `Menu`, `HoverCard` — so the ladder's popover step is set here once
    // and no editor has to remember it (`LAYERS`). A component that passes its own `zIndex` still
    // wins: Mantine merges the theme's defaults *under* the props.
    Popover: { defaultProps: { shadow: 'md', withArrow: false, zIndex: LAYERS.popover } },
    // A tooltip is a small sheet, not an inverted black box (owner, 2026-09-17: "more mellow, more
    // blending in"): the sheet surface, the pane's own hairline and shadow, the page's ink, 8 × 12 of
    // padding. And it waits half a second, so a cursor crossing a row of chips on its way somewhere
    // else raises nothing; the one that stops gets its answer. It is not a `Popover` and carries
    // Mantine's 300 of its own, so it takes the ladder's popover step here too (`LAYERS`): a chip's
    // tooltip inside a sheet was hidden behind it for the same reason a dropdown was.
    Tooltip: {
      defaultProps: {
        openDelay: 500,
        radius: 'sm',
        withArrow: false,
        transitionProps: { duration: 120 },
        zIndex: LAYERS.popover,
      },
      styles: {
        tooltip: {
          background: 'var(--mantine-color-default)',
          color: 'var(--mantine-color-text)',
          border: '1px solid var(--pyr-pane-border)',
          boxShadow: 'var(--pyr-panel-shadow)',
          padding: '0.5rem 0.75rem',
          fontSize: 'var(--mantine-font-size-xs)',
          lineHeight: 1.4,
        },
      },
    },
    Modal: { defaultProps: { radius: 'md' } },
    Drawer: { defaultProps: { radius: 'md' } },
    Card: { defaultProps: { withBorder: false, padding: 'md', radius: 'md' } },
    Paper: { defaultProps: { radius: 'sm' } },
    // Material's page margins: 16 px in a compact window, 24 px from medium (600 px) up. Mantine's
    // own `md` padding is 12 px in our compressed scale, which is a phone margin on a desktop. The
    // variable is switched by one media query in `global.css`, and a style prop rather than a class
    // so it wins over Mantine's own padding without a specificity fight; the app bar and the bottom
    // bar read the same variable, so the brand, the sections and Generate all start on one line.
    Container: { defaultProps: { px: 'var(--pyr-page-margin)' } },
  },
});

/**
 * Our surfaces reaching Mantine's own variables. Everything Mantine paints reads these nine, so
 * overriding them re-skins every component at once; the `--pyr-*` ones are what the app's own CSS
 * (the page ground, the hairline between sheet sections, the app bar's height) reads.
 */
export const cssVariablesResolver: CSSVariablesResolver = (mantineTheme) => {
  const ink = (scheme: 'light' | 'dark'): Record<string, string> =>
    Object.fromEntries(
      Object.keys(RAMPS).map((name) => [
        `--pyr-on-${name}`,
        inkOn(mantineTheme.colors[name]?.[FILLED_SHADE[scheme]] ?? SEEDS.brass),
      ]),
    );

  const surfaces = (scheme: 'light' | 'dark'): Record<string, string> => {
    const s = SURFACE[scheme];
    const depth = DEPTH[scheme];
    // The ground and the edge a field actually wears. Mantine declares `--input-bg` and `--input-bd`
    // again on **every input wrapper**, once per variant (`@mantine/core/styles.css`), and a
    // declaration on the wrapper beats one on `<html>`: these two are what a field is painted with,
    // whatever the theme says below. So they are written here, as what they are, and both bars read
    // them — the desktop's through Mantine, the phone's through its housing chips, which are built
    // by hand and have to wear the same ground as the field one of them becomes under a thumb
    // (owner, 2026-09-19: *"I need the same color of desktop wide mode in mobile mode"*).
    const field =
      scheme === 'light'
        ? { bg: 'var(--mantine-color-white)', bd: 'var(--mantine-color-gray-4)' }
        : { bg: 'var(--mantine-color-dark-6)', bd: 'var(--mantine-color-dark-4)' };
    return {
      '--pyr-page': s.page,
      '--pyr-hairline': s.hairline,
      '--pyr-sunken': s.sunken,
      '--pyr-raised': s.raised,
      // Direction A's depth (design plan §5.5). Every one of these is read by exactly one class in
      // `theme.module.css`; nothing else in the app is allowed to draw a gradient or a shadow.
      '--pyr-panel': depth.panel,
      '--pyr-panel-border': depth.panelBorder,
      '--pyr-panel-shadow': depth.panelShadow,
      '--pyr-pane': depth.pane,
      '--pyr-pane-border': depth.paneBorder,
      '--pyr-pane-shadow': depth.paneShadow,
      // The selection language's one per-scheme number (`palette.ts`, `CHIP_TINT`): how much of a
      // group's ink washes the ground under a control that is on. Heavier on a dark sheet, because
      // the same wash shows less over near-black than over near-white.
      '--pyr-on-tint': `${String(Math.round(CHIP_TINT[scheme] * 100))}%`,
      '--pyr-well-border': depth.wellBorder,
      '--pyr-well-shadow': depth.wellShadow,
      '--pyr-bar': depth.barTop,
      '--pyr-bar-shadow': depth.barShadow,
      '--pyr-command': depth.command,
      '--pyr-command-shadow': depth.commandShadow,
      '--pyr-sheet-shadow': depth.sheetShadow,
      // A control you type into, and anything hand-built that has to pass for one. The artboards
      // draw it as a well cut into the panel (`CommandBar.dc.html`, `.input`: `#101413`), and these
      // two used to say so — `s.sunken` and `depth.wellBorder`. They never reached a field: Mantine
      // overrides both on the wrapper (see `field` above), so the app has always painted its fields
      // Anvil, and only the phone's chips, written by hand, wore the well. One of the two had to
      // give; the owner asked for the field. Restoring the artboard is a whole-app change — 47
      // fields, the contrast script and the kit baselines — and belongs in a story of its own.
      '--pyr-input-bg': field.bg,
      '--pyr-input-bd': field.bd,
      // Mantine's own pair, pointed at the same values, so nothing can drift back apart.
      '--input-bg': field.bg,
      '--input-bd': field.bd,
      '--mantine-color-body': s.page,
      '--mantine-color-text': s.ink,
      '--mantine-color-dimmed': s.muted,
      '--mantine-color-default': s.sheet,
      '--mantine-color-default-hover': s.raised,
      '--mantine-color-default-border': s.field,
      '--mantine-color-default-color': s.ink,
      '--mantine-color-placeholder': s.muted,
      '--mantine-color-anchor': `var(--mantine-color-brass-${FILLED_SHADE[scheme]})`,
      // Mantine points its error ink at shade 6, which is a step too light to read on our sheets.
      '--mantine-color-error': `var(--mantine-color-danger-${FILLED_SHADE[scheme]})`,
      ...ink(scheme),
    };
  };

  return {
    variables: {
      '--pyr-appbar-height': '4rem',
      // The desktop command bar's own height (design plan §5.6, `CommandBar.dc.html`): 14 px of
      // padding, a 13 px label, the row — a 40 px well beside the 44 px Generate — and 14 px of
      // padding, plus the one line both bars may carry above the fields. Said once, and read twice:
      // the bar is laid out from it, and `usePaneStick.ts` subtracts it from the window so the March
      // pane never lands under it.
      //
      // It is the bar's **tallest** state, not its everyday one, because a reserve that moves would
      // give the pane a different room depending on what the bar has to say. It was measured against
      // a locked Objective, which printed its reason under the well and stood the bar up to 119.7 px
      // at 1400 — and to 134 at 1100, over this very reserve. That sentence stands *beside* the well
      // since 2026-09-21 (`CommandBar.tsx`) and the lock now costs the bar nothing: measured that
      // day, 87 px with nothing to say and 109 px with a pool over its ceiling, at every desktop
      // width from 1024 up.
      //
      // 7.5rem is **kept** at 120 px all the same. It is a reserve, not a measurement: it has to
      // cover the tallest bar and it does, with room for a message that wraps. The pane's stands are
      // measured against it (`usePaneStick.ts`, and the table its test walks), and moving a number
      // the whole March pane is laid out from to win 11 px is not a trade this page needs.
      '--pyr-commandbar-height': '7.5rem',
      // M3's supporting pane, widened from 380 to 420 px by the owner's review of 2026-09-13 ("the
      // right side battle summary could take a bit more space — a bit crammed compared to the content
      // density on the left") and to **504 px** since, which is what the token says. The setup column
      // gives that width up; at 1400 px it still has more than any form on it asks for. 504 is also
      // what keeps the spacing contract's "four stack pills across" true: 504 − 2 × 20 of padding is
      // 464 px of track, which at `minmax(88px, 1fr)` with an 8 px gap still resolves to four
      // (`domain.module.css`, `.pillGrid`). Width is read off the token, never off this comment.
      '--pyr-pane-width': '31.5rem',
      // The one size under the 13 px floor, and it is a *label*, never information: the word over a
      // figure, the meta beside a card's title, a column head. The figure itself is 15/600 and the
      // label repeats what the accessible name already says. Written as one variable so design
      // rule 19 can be restored in one line if the owner reads it as a 12 px meta line after all
      // (the spacing contracts ask for 12 throughout: `.h .meta`, `.fig .k`, `.pop label`).
      '--pyr-meta': '0.75rem',
      // The metal is the same in both schemes: it is the game's trim, not a surface (`GOLD`).
      '--pyr-gold': GOLD.gradient,
      '--pyr-gold-hover': GOLD.hover,
      '--pyr-gold-ink': GOLD.ink,
      '--pyr-gold-shadow': GOLD.shadow,
      '--pyr-mark': GOLD.mark,
      // The other two, the same in both schemes and written as percentages because `color-mix` and
      // `opacity` both take one: what an **off** label is written at, and what a dimmed second line
      // inside an **on** control is written at, the tint under it having lifted the ground.
      // `palette.ts` checks both blends at 4.5:1.
      '--pyr-off-label': `${String(Math.round(OFF_LABEL * 100))}%`,
      '--pyr-on-dimmed': `${String(Math.round(ON_DIMMED * 100))}%`,
      // The ink a control that is on wears. Brass unless the control was given a colour of its own:
      // a chip's `color` prop writes this again on the chip (`Chip.vars` above), and a pill or a
      // card inherits the accent from here.
      '--pyr-chip-ink': 'var(--mantine-color-brass-filled)',
      '--mantine-font-family-headings': INTER,
      '--pyr-font-numeral': FRAUNCES,
      // Mantine writes the sentence under a control two pixels below `sm`, which is 11 px in our
      // ramp — under the floor, and it is the sentence that explains the option (the Battle card's
      // switch rows). The design has one caption size and this is it (design rule 19).
      '--input-description-size': 'var(--mantine-font-size-xs)',
    },
    light: surfaces('light'),
    dark: surfaces('dark'),
  };
};

// ---- the two attributes, kept in step ------------------------------------------------------

const THEME_ATTRIBUTE = 'data-theme';

/**
 * Mantine's colour scheme, stored in the app's own `data-theme` attribute rather than in a second
 * place. Reading it is reading `<html>`; writing it writes `<html>`, which the app's CSS tokens and
 * `color-scheme` already follow; and a `MutationObserver` carries a change made by the account menu
 * (through `applyTheme`) back into Mantine. System / Light / Dark stays one setting in the store.
 */
export function documentColorSchemeManager(): MantineColorSchemeManager {
  let observer: MutationObserver | undefined;
  /** The value this manager and the document last agreed on: the guard against a feedback loop. */
  let settled: ResolvedTheme | undefined;

  const root = (): HTMLElement | null => globalThis.document?.documentElement ?? null;

  const current = (): ResolvedTheme | undefined => {
    const value = root()?.dataset.theme;
    return value === 'light' || value === 'dark' ? value : undefined;
  };

  return {
    get(defaultValue) {
      return current() ?? defaultValue;
    },
    set(value) {
      // Mantine subscribes with its own `setColorScheme`, and that function calls back into `set`.
      // Without this guard the observer below and that callback write the attribute to each other
      // for ever — one microtask apiece — and the page never comes back.
      const next = resolveTheme(value === 'auto' ? 'system' : value);
      if (current() === next) {
        settled = next;
        return;
      }
      settled = next;
      applyTheme(next);
    },
    subscribe(onUpdate) {
      const element = root();
      if (!element || typeof MutationObserver !== 'function') return;
      settled = current();
      observer = new MutationObserver(() => {
        const next = current();
        if (next === undefined || next === settled) return;
        settled = next;
        onUpdate(next satisfies MantineColorScheme);
      });
      observer.observe(element, { attributes: true, attributeFilter: [THEME_ATTRIBUTE] });
    },
    unsubscribe() {
      observer?.disconnect();
      observer = undefined;
    },
    clear() {
      settled = undefined;
      root()?.removeAttribute(THEME_ATTRIBUTE);
    },
  };
}
