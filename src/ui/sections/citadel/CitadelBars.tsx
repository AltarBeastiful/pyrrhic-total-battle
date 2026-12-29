/**
 * The citadel page's bottom edge (B-99): the calculator's command bar (or the phone's) with the march's own three
 * pools and a Generate that plans the attack, and where the answer has no pane the sheet that holds it.
 */
import { Text, VisuallyHidden } from '@mantine/core';
import { ChevronUp } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { CitadelPlan, CitadelRequest } from '@/engine/citadelPlan';
import { buildCitadelRequest } from '@/state/derive';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';
import { Glyph } from '@/ui/domain';
import { count } from '@/ui/domain/format';
import { GenerateControl } from '@/ui/sections/march';
import type { BarFrame } from '@/ui/shell/barFrame';
import { BottomBarView } from '@/ui/shell/BottomBar';
import { POOLS, useCommandBar } from '@/ui/shell/command';
import { CommandBarView } from '@/ui/shell/CommandBar';
import { CommandDock } from '@/ui/shell/CommandDock';
import { MarchSheet } from '@/ui/shell/MarchSheet';
import { fabState } from '@/ui/shell/state';
import { barForm } from '@/ui/shell/useGenerateRun';

import { CitadelAnswer } from './CitadelAnswer';
import { fingerprintOf, useCitadelStore, usePlanFor } from './citadelStore';

/** The request the page would plan now, or `null` without a profile. */
function useRequest(): CitadelRequest | null {
  const profile = useStore(selectActiveProfile);
  const setup = useStore(selectActiveSetup);
  return useMemo(
    () =>
      profile === undefined || setup === undefined
        ? null
        : buildCitadelRequest(profile, setup, profile.citadel.citadelId),
    [profile, setup],
  );
}

function summary(plan: CitadelPlan | null, chosen: number): string {
  if (plan === null) return 'No attack yet';
  if (plan.kind === 'noArmy') return 'No army wins';
  const army = plan.armies[chosen] ?? plan.armies[0];
  return army === undefined ? 'No army wins' : `${count(army.cost.silver)} silver to recover`;
}

function QuickSummary({ stale }: { stale: boolean }) {
  const { plan } = usePlanFor();
  const chosen = useCitadelStore((state) => state.chosen);
  return (
    <Text component="span" size="sm" fw={700} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
      {stale && <Glyph kind="warning" label="Setup changed since this attack" />}
      {summary(plan, chosen)}
      <ChevronUp size={16} aria-hidden style={{ flex: '0 0 auto' }} />
    </Text>
  );
}

function useCitadelBar(): { frame: BarFrame; press: () => void } {
  const bar = useCommandBar();
  const request = useRequest();
  const { running, generate } = useCitadelStore();
  const { plan, asked } = usePlanFor();
  const hint = request === null ? 'No march is selected' : bar.message;
  const fingerprint = useMemo(() => (request === null ? '' : fingerprintOf(request)), [request]);
  const lastRunFingerprint = useMemo(() => (asked === null ? null : fingerprintOf(asked)), [asked]);

  const press = (): void => {
    if (hint !== null || request === null) return;
    generate(request);
  };
  const state = fabState({
    running,
    blocked: hint,
    hasResult: plan !== null,
    fingerprint,
    lastRunFingerprint,
  });

  const frame: BarFrame = {
    label: 'This attack',
    pools: POOLS,
    housing: bar.housing,
    problems: bar.problems,
    message: bar.message,
    setPool: bar.setPool,
    objective: null,
    form: barForm(press),
    generate: (
      <GenerateControl
        size="sm"
        state={state}
        hint={hint}
        running={running}
        noun="attack"
        tooltip="Plan the attack on this citadel"
        onPress={press}
      />
    ),
    answer: <QuickSummary stale={state === 'stale'} />,
    answerLabel: 'Open the attack',
  };
  return { frame, press };
}

export interface CitadelBarsProps {
  /** The March pane is beside the page (from 1200 px). */
  wide: boolean;
  /** The bar is the desktop one (from 1024 px). */
  barWide: boolean;
}

export function CitadelBars({ wide, barWide }: CitadelBarsProps) {
  const { frame, press } = useCitadelBar();
  const { plan } = usePlanFor();
  const [open, setOpen] = useState(false);
  const [pulse, setPulse] = useState(0);

  // `Ctrl`/`⌘ + Enter` generates from anywhere, as it does on the calculator.
  const pressRef = useRef(press);
  useEffect(() => {
    pressRef.current = press;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.repeat) return;
      event.preventDefault();
      pressRef.current();
    };
    globalThis.document.addEventListener('keydown', onKeyDown);
    return () => {
      globalThis.document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // A plan that lands while the answer is off screen opens the sheet, as a finished march does.
  const wideRef = useRef(wide);
  useEffect(() => {
    wideRef.current = wide;
  });
  useEffect(() => {
    let seen = useCitadelStore.getState().plan;
    return useCitadelStore.subscribe((state) => {
      if (state.plan === seen) return;
      seen = state.plan;
      if (state.plan === null) return;
      setPulse((value) => value + 1);
      if (!wideRef.current) setOpen(true);
    });
  }, []);

  const openRecap = (): void => {
    setOpen(true);
  };

  return (
    <>
      {barWide ? (
        <CommandDock>
          <CommandBarView frame={frame} {...(wide ? {} : { onOpenRecap: openRecap, pulse })} />
        </CommandDock>
      ) : (
        <BottomBarView frame={frame} onOpenRecap={openRecap} pulse={pulse} />
      )}
      {!wide && (
        <>
          <VisuallyHidden role="status">
            {open || plan === null
              ? ''
              : `Attack planned: ${summary(plan, useCitadelStore.getState().chosen)}. Open the attack to read it.`}
          </VisuallyHidden>
          <MarchSheet
            opened={open}
            onClose={() => {
              setOpen(false);
            }}
            title="Attack"
          >
            <CitadelAnswer titled={false} />
          </MarchSheet>
        </>
      )}
    </>
  );
}
