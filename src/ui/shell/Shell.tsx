/**
 * The frame (design plan §5.1 and §5.6, frame V1 adopted after spike 0009, command bar chosen by the
 * owner on 2026-09-13). **One page scroll**, one bar per edge, no floating button:
 *
 * - the top app bar carries the brand and the account, and nothing else;
 * - the bottom edge carries the **command bar**: the three housing pools, the objective and
 *   Generate — the four things that change with every march (design rule 2 as amended, story D-56).
 *   It is wells and a select from 1024 px (`DESKTOP_BAR`, M3's expanded window) and two rows of
 *   chips and the answer below that, but it is the same bar, the same form and the same state. Its
 *   ground is full bleed at both widths, so no live page scrolls past under it;
 * - from `lg` (1200 px) the setup is the focus pane and the March is M3's 360 dp supporting pane on
 *   the right, without a Generate of its own — which now lives in the bar alone. The whole pane
 *   sticks while the March fits the window and travels with the page once it does not, so the March
 *   never takes a scroll of its own (design rule 17, `MarchPane.tsx`);
 * - below that the page is the setup and nothing else, and **the March itself is in the sheet the
 *   bar's answer opens**.
 *
 * That last line is design rule 5 as resolved on 2026-09-13 (investigation 0011: 97 of the sheet's
 * 98 lines were repeated from the section under it). On a phone the sheet *is* the March: the page
 * holds the setup, the bar holds the answer, and the whole march — recap, tiles, counts, trade-off,
 * details — is at full height in it. Nothing scrolls the page on the player's behalf any more, so a
 * Generate leaves the thumb exactly where it was.
 *
 * **A finished run opens that sheet itself** (owner, 2026-09-19), and a swipe down over its header
 * closes it again (`MarchSheet.tsx`): the answer to a press on Generate is the sheet arriving, not a
 * line in the bar and a second tap to read it. The bar's summary still changes under the scrim, and
 * still says so out loud for anyone who cannot see it, for the times the frame opens nothing.
 *
 * The width decides in JavaScript rather than in CSS because the March section itself moves: it is
 * in the pane on a desktop and in the sheet on a phone, and rendering it in both places would put
 * the same anchor on the page twice.
 */
import { Container, Grid, Stack, Text, VisuallyHidden } from '@mantine/core';
import { lazy, useEffect, useRef, useState } from 'react';

import { selectTheme, useStore } from '@/state/store';
import { amount, MarchFoot, restoreLastResult } from '@/ui/sections/march';

import { ImportBanner } from '../gameImport/ImportBanner';
import { LazySurface } from '../lazy';
import { initResultPersistence, useResultStore } from '../resultStore';
import { SECTIONS } from '../sections';
import { applyTheme, watchSystemTheme } from '../theme';
import { useUiStore } from '../uiStore';
import { AppBar } from './AppBar';
import { BottomBar } from './BottomBar';
import { DESKTOP_BAR } from './command';
import { CommandBar } from './CommandBar';
import { CommandDock, CONTENT_WIDTH } from './CommandDock';
import { MarchPane } from './MarchPane';
import { MarchSheet } from './MarchSheet';
import classes from './shell.module.css';
import { useGenerateShortcut } from './useGenerateRun';
import { TWO_PANES, useMediaQuery } from './useMediaQuery';

// The talent planner is a page of its own, opened from the menu: its table and view are a chunk of their own.
const TalentsPage = lazy(() =>
  import('../sections/talents/TalentsPage').then((module) => ({ default: module.TalentsPage })),
);

// The Prime Arena planner (B-35) fills the calculator's own frame: the planner, its setup column, its match and its
// bars are a chunk of their own, and the frame below places them where the calculator's sections and March go.
const ArenaSetup = lazy(() =>
  import('../sections/primeArena/PrimeArenaFrame').then((module) => ({ default: module.ArenaSetup })),
);
const ArenaMatch = lazy(() =>
  import('../sections/primeArena/PrimeArenaFrame').then((module) => ({ default: module.ArenaMatch })),
);
const ArenaBars = lazy(() =>
  import('../sections/primeArena/PrimeArenaFrame').then((module) => ({ default: module.ArenaBars })),
);

// The citadel planner (B-99) fills the same frame, as one more chunk.
const CitadelSetup = lazy(() =>
  import('../sections/citadel/CitadelFrame').then((module) => ({ default: module.CitadelSetup })),
);
const CitadelAnswer = lazy(() =>
  import('../sections/citadel/CitadelFrame').then((module) => ({ default: module.CitadelAnswer })),
);
const CitadelBars = lazy(() =>
  import('../sections/citadel/CitadelFrame').then((module) => ({ default: module.CitadelBars })),
);

// Most sessions are not opened on a share link, and the ones that are can wait a frame for the
// prompt: the decoder and the dialog are a chunk of their own (ui-foundation plan §6).
const LoadSharedDialog = lazy(() =>
  import('../profile/LoadSharedDialog').then((module) => ({ default: module.LoadSharedDialog })),
);

/** What the player edits, in the order the registry fixes; the March is the other column. */
const SETUP = SECTIONS.filter((section) => section.id !== 'march');

export function Shell() {
  const theme = useStore(selectTheme);
  const wide = useMediaQuery(TWO_PANES);
  // The bar changes shape one window class before the March does: from 1024 px there is room for
  // four wells in a row, and the phone bar's chips would be 341 px each (the review of 2026-09-13).
  const barWide = useMediaQuery(DESKTOP_BAR);
  const [recapOpen, setRecapOpen] = useState(false);
  const page = useUiStore((state) => state.page);
  const pendingShare = useUiStore((state) => state.pendingShare);
  const shareError = useUiStore((state) => state.shareError);

  // `Ctrl`/`⌘ + Enter` generates from anywhere; it is bound once, here, rather than on a control
  // that only exists at one width.
  useGenerateShortcut();

  // The cached result of the last visit, and the writer that keeps the cache in step. The frame owns
  // both since the March moved into the sheet: on a phone the section is unmounted until the sheet
  // is opened, and the bar's summary has to be right before anybody opens anything.
  useEffect(() => {
    restoreLastResult();
    return initResultPersistence();
  }, []);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => watchSystemTheme(() => useStore.getState().doc.ui.theme), []);

  /**
   * A run that lands while the March is off screen is a change nobody can see. Where the March is
   * the sheet, **the sheet opens itself on it** (owner, 2026-09-19: *"on mobile, generate should
   * open recap by default when finished"*): a Generate is a question, and the answer arriving
   * behind a shut sheet was the one tap of J1 that bought nothing — the player pressed Generate and
   * then had to ask for what they had just asked for. Where there is a pane it opens nothing, the
   * answer being already on screen.
   *
   * The *run count* is what is watched rather than the width, and the width is read at the moment
   * the run lands: a window that narrows after a run must not raise a sheet nobody asked for.
   *
   * The bar's two signals below are unchanged and stay right: the sentence is written only while
   * the sheet is shut, which is now only when the frame did not open it.
   */
  const run = useLastRun(() => {
    if (wide) return;
    setRecapOpen(true);
  });
  const announcement = recapOpen ? '' : run.sentence;

  const openRecap = (): void => {
    setRecapOpen(true);
  };

  const closeRecap = (): void => {
    setRecapOpen(false);
  };

  const dismissShare = (): void => {
    useUiStore.getState().setPendingShare(null);
    useUiStore.getState().setShareError(null);
  };

  /**
   * The setup is four **panels** (design plan §5.5, direction A — this replaces D-19's one
   * continuous sheet split by hairlines): each section is a lit block with its own edge and its own
   * shadow, and the frame's only job is the 16 px of air between them. The rule that used to tell
   * them apart is gone — the panel's own border does it.
   *
   * **The March's second half is the fifth**, and only where there is a pane to shorten (owner,
   * 2026-09-15): the panes only stick while the March fits the room the window leaves them, and the
   * objective comparison, the battle story, the saved list and the whole-march actions were most of
   * what stopped it. Below 1200 px there is no pane, so the March is the sheet and carries them
   * itself (`MarchSection.tsx`) — the same flag, one decision.
   */
  const setup = (
    <Stack gap="lg">
      <ImportBanner />
      {SETUP.map(({ id, Component }) => (
        <Component key={id} />
      ))}
      {wide && <MarchFoot />}
    </Stack>
  );

  return (
    <div className={classes.frame}>
      <a href="#main" className={classes.skip}>
        Skip to the calculator
      </a>

      <AppBar />

      <Container id="main" component="main" size={CONTENT_WIDTH} py="xl" className={classes.main}>
        {page === 'talents' ? (
          <LazySurface isOpen reserve="panel">
            <TalentsPage />
          </LazySurface>
        ) : page === 'primeArena' ? (
          // The calculator's own frame, filled by the arena: the same grid and pane slot, its setup column
          // and its match where the sections and the March go.
          wide ? (
            <Grid gap="xl">
              <Grid.Col span="auto" miw={0}>
                <LazySurface isOpen reserve="panel">
                  <ArenaSetup />
                </LazySurface>
              </Grid.Col>
              <Grid.Col span="content">
                <MarchPane>
                  <LazySurface isOpen reserve="panel">
                    <ArenaMatch />
                  </LazySurface>
                </MarchPane>
              </Grid.Col>
            </Grid>
          ) : (
            <LazySurface isOpen reserve="panel">
              <ArenaSetup />
            </LazySurface>
          )
        ) : page === 'citadel' ? (
          wide ? (
            <Grid gap="xl">
              <Grid.Col span="auto" miw={0}>
                <LazySurface isOpen reserve="panel">
                  <CitadelSetup />
                </LazySurface>
              </Grid.Col>
              <Grid.Col span="content">
                <MarchPane>
                  <LazySurface isOpen reserve="panel">
                    <CitadelAnswer />
                  </LazySurface>
                </MarchPane>
              </Grid.Col>
            </Grid>
          ) : (
            <LazySurface isOpen reserve="panel">
              <CitadelSetup />
            </LazySurface>
          )
        ) : wide ? (
          <Grid gap="xl">
            <Grid.Col span="auto" miw={0}>
              {setup}
            </Grid.Col>
            <Grid.Col span="content">
              <MarchPane />
            </Grid.Col>
          </Grid>
        ) : (
          setup
        )}
      </Container>

      <Container component="footer" size={CONTENT_WIDTH} pb="md">
        <Text size="xs" c="dimmed">
          Nothing leaves your browser. Free and open source under the AGPL-3.0.
        </Text>
      </Container>

      {/* The bar is the last block of the frame, so a sticky `bottom: 0` pins it to the window
          while the page scrolls and leaves it in the flow at the end: its height is reserved and
          the last row of the setup can always be scrolled clear of it. The dock is what sticks —
          a sticky element travels only inside its own containing block — and it carries the ground
          from edge to edge, with a `Container` inside it so the content starts and ends on the same
          lines as the panels above it. */}
      {page === 'primeArena' ? (
        // The arena's bar and its sheet, in the calculator's places and at its widths.
        <LazySurface isOpen>
          <ArenaBars wide={wide} barWide={barWide} />
        </LazySurface>
      ) : page === 'citadel' ? (
        <LazySurface isOpen>
          <CitadelBars wide={wide} barWide={barWide} />
        </LazySurface>
      ) : page !== 'calculator' ? null : barWide ? (
        <CommandDock>
          {/* Between 1024 and 1199 px the March has no pane, so the bar carries the answer and
              the sheet opens from it: the answer and Generate travel together (design rule 2). */}
          <CommandBar {...(wide ? {} : { onOpenRecap: openRecap, pulse: run.index })} />
        </CommandDock>
      ) : (
        <BottomBar pulse={run.index} onOpenRecap={openRecap} />
      )}

      {!wide && page === 'calculator' && (
        <>
          {/* The answer changed while the sheet was shut: the summary pulses once for the eye and
              this sentence says the same thing for everyone else (design rule 24 — colour and
              motion are never the only signal). */}
          <VisuallyHidden role="status">{announcement}</VisuallyHidden>
          {/* Full height under the app bar, and the whole March inside it: the recap, the army, the
              counts, everything. The sheet sits *over* the command bar rather than under it (M-09
              polish list): a control outside a focus trap that the pointer can still reach is a trap
              that does not hold, so the bar goes under the scrim and the sheet carries its own
              Generate — the answer and the action still travel together. */}
          <MarchSheet opened={recapOpen} onClose={closeRecap} />
        </>
      )}

      <LazySurface isOpen={pendingShare !== null || shareError !== null}>
        <LoadSharedDialog payload={pendingShare} error={shareError} onClose={dismissShare} />
      </LazySurface>
    </div>
  );
}

/**
 * What the last finished run was, for a phone that cannot see the March while the sheet is shut.
 *
 * The store is subscribed to rather than watched with an effect, because that is what it is: an
 * external source of changes, and the sentence is written in its callback. The run that was already
 * in the cache when the app opened is not a run — restoring yesterday's march is not news, and a
 * **re-size is not a run either**: putting a type back keeps the snapshot's own stamp, on purpose
 * (`generate.ts`), so the sheet the edit was made in does not re-open itself under the thumb.
 *
 * `onFinish` is called from the same place the sentence is written, because that is the moment a run
 * lands; it is held in a ref so the subscription is made once and still calls today's callback.
 */
function useLastRun(onFinish: () => void): { index: number; sentence: string } {
  const [run, setRun] = useState({ index: 0, sentence: '' });
  const finish = useRef(onFinish);

  // In an effect rather than in the body of the render: a ref is not written to while rendering,
  // and the subscription below only ever reads it from a store event, long after this has run.
  useEffect(() => {
    finish.current = onFinish;
  });

  useEffect(() => {
    // The restore above has already landed by now: effects run in the order they are written.
    let seen = useResultStore.getState().last?.at ?? null;
    return useResultStore.subscribe((state) => {
      const last = state.last;
      if (last === null || last.at === seen) return;
      seen = last.at;
      setRun((current) => ({
        index: current.index + 1,
        sentence: `March generated: ${amount(last.result.stacks.length)} stacks, ${amount(
          last.summary.avgDamage,
        )} expected damage. Open the summary to read it.`,
      }));
      finish.current();
    });
  }, []);

  return run;
}
