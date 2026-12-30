/**
 * The two ways a march is computed (S-53).
 *
 * **Generate** is a fresh solve: it runs the sizer, or the priority search when an objective is chosen,
 * on the whole army the forms describe, and forgets every edit made in the March since the last one.
 * **A March edit** — leaving a type out, putting one back — re-sizes the types that are left, in place:
 * the sizer only, never the search, and never a word about the result being out of date, because the
 * form has not moved.
 *
 * Plain functions rather than a hook: the same run has to be startable from an event handler in either
 * half of the page, and everything it reads or writes already lives in a store.
 */
import { largestSustained, planMarch, planRepeats, shelterCounts, withMethod } from '@/engine';
import { strikeBar, withBar, withMaxDamage } from '@/engine/lastStrike';
import type { CampaignPlan, PlanRow } from '@/engine/plan';
import type { BattleSummary, StackRequest, StackResult } from '@/engine/types';
import { buildPlanRequest, buildStackRequest } from '@/state/derive';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';
import { getCalcClient } from '@/ui/calcClient';
import { readStoredResult, useResultStore } from '@/ui/resultStore';
import { CAMPAIGN } from '@/config';
import { CENSUS, noteCensus, pricingKey } from '@/worker/census';
import { isAbortError, type CalcClient } from '@/worker/client';
import { countsKey } from '@/worker/jobs';
import type { CalcPool, PoolJob } from '@/worker/pool';
import type { StrikeInput } from '@/worker/protocol';

import { advisorPoolIfIdle, advisorPoolUnlessBusy } from './advisorSearch';
import type { PositionTrades } from './positions';
import {
  openingPosition,
  pickOf,
  setupFingerprint,
  tradeoffFigures,
  useRunStore,
  wholeCeiling,
} from './runStore';
import type { MarchResize } from './runStore';
import { primeBar, primePositions } from './positionsSearch';
import { editBurnCap } from './hired';
import { troopFloor } from './raise';
import { primeRaise } from './raiseSearch';

/**
 * The two wall-clock budgets, as `src/config.ts` sets them. They are re-exported under the names the March
 * has always used — a search long enough for the greedy descent and a few restarts on a phone, and a plan
 * that looks at far more candidates than a single-march search — and each is a cap rather than a duration:
 * the engine stops when it has finished, answers with its best find when the cap arrives, and a longer one
 * buys a better answer rather than a different kind of one.
 */
export const SEARCH_BUDGET_MS = CAMPAIGN.budgets.search;
const PLAN_BUDGET_MS = CAMPAIGN.budgets.plan;

/**
 * **The bar's Tight tables, one per stop, in stop order** (W18 P1.5): side by side over the advisor's pool when
 * one is made and no pass is running, else on the run's one client, which takes them one after another. A stop whose pricing fails is `null` ("no table"); a cancel rejects.
 */
export async function priceBar(
  client: CalcClient,
  pool: CalcPool | null,
  request: StackRequest,
  rows: readonly PlanRow[],
  signal: AbortSignal,
): Promise<(PositionTrades | null)[]> {
  return overBar(client, pool, rows, signal, (worker, row: PlanRow, jobSignal) =>
    worker.positions({ request, counts: row.counts, ...(row.struck ? { settled: true } : {}) }, jobSignal),
  );
}

/** One job a stop, in stop order, over the pool or the one client; a failed job is `null`, a cancel rejects. */
async function overBar<R, T>(
  client: CalcClient,
  pool: CalcPool | null,
  rows: readonly R[],
  signal: AbortSignal,
  job: (worker: CalcClient, row: R, signal: AbortSignal) => Promise<T>,
): Promise<(T | null)[]> {
  if (pool !== null) {
    const outcomes = await pool.map(
      rows.map(
        (row): PoolJob<T> =>
          (worker, jobSignal) =>
            job(worker, row, jobSignal),
      ),
      { signal },
    );
    return outcomes.map((outcome) => (outcome.kind === 'done' ? outcome.value : null));
  }
  return Promise.all(
    rows.map((row) =>
      job(client, row, signal).catch((error: unknown) => {
        if (isAbortError(error)) throw error;
        return null;
      }),
    ),
  );
}

/**
 * **The plan with its stops re-arranged for last strikes** (investigation 0028, `engine/lastStrike.ts`), one job a
 * stop. Off the main thread only: a page with no worker keeps the plan as it is rather than freeze. A stop whose
 * job fails keeps its march. `maxDamage` adds the stop of that name, searched beside them whatever it costs.
 */
export async function strikePlan(
  client: CalcClient,
  pool: CalcPool | null,
  request: StackRequest,
  plan: CampaignPlan,
  tries: number,
  signal: AbortSignal,
  maxDamage: { tries: number; seeds: number } | null = null,
): Promise<CampaignPlan> {
  if (tries <= 0 || client.mode !== 'worker') return plan;
  const rows = plan.alternatives;
  const top = rows.reduce((most, row) => (row.totalDamage > most.totalDamage ? row : most));
  const seeds = maxDamage?.seeds ?? 0;
  const searches: Omit<StrikeInput, 'request'>[] = [
    // The longest searches first, so the pool ends together.
    ...Array.from({ length: seeds }, (_, at) => ({
      row: top,
      tries: maxDamage?.tries ?? 0,
      free: { seed: at + 1 },
    })),
    ...rows.map((row) => ({ row, tries })),
  ];
  const done = await overBar(client, pool, searches, signal, (worker, search, jobSignal) =>
    worker.strike({ request, ...search }, jobSignal),
  );
  const found = done.slice(seeds);
  const struck = withBar(
    plan,
    strikeBar(
      rows,
      rows.map((row, at) => found[at]?.shown ?? row),
      rows.map((row, at) => (found[at]?.struck.struck ? found[at].struck : row)),
    ),
  );
  return withMaxDamage(
    struck,
    done.slice(0, seeds).flatMap((one) => (one === null ? [] : [one.struck])),
  );
}

/** Size the stacks for the active march (running a priority search first when one is selected). */
export async function runGenerate(): Promise<void> {
  const state = useStore.getState();
  const profile = selectActiveProfile(state);
  const setup = selectActiveSetup(state);
  const results = useResultStore.getState();
  if (!profile || !setup) {
    results.setError('No march is selected.');
    return;
  }

  // What is on screen now becomes "the previous run" the moment a new result lands, and only then:
  // a cancelled or failed run must not make the recap compare a result with itself. **On screen** is the
  // March's own reading, the raise included (`shownSummary`, owner 2026-10-07): Tight is the default, so the
  // snapshot under it is a march the player was not reading.
  const previous = useRunStore.getState().shownSummary ?? results.last?.summary ?? null;

  const run = useRunStore.getState();
  run.cancel();
  /**
   * **The pool line opens as the account's setting asks** (`docs/plans/burn-ceiling.md` §3.1), the moment the
   * new march lands — never before, so the march still on screen keeps its own toggles while the run is out.
   */
  const openPoolLine = (): void => {
    useRunStore.getState().openPoolLine(profile.settings);
  };
  /** The player's burn ceiling, read once for the run: the march it opens on is raised under it. */
  const burnCap = run.burnCeiling ?? undefined;
  const controller = new AbortController();
  // Stamped at the start, not at the end: what the answer on screen belongs to is the setup the run
  // was launched with, so an edit made while the search runs already counts as stale.
  run.start(controller, setupFingerprint(profile, setup));
  results.setRunning(true);

  try {
    const request = buildStackRequest(profile, setup);
    const client = getCalcClient();
    const common = { request, profileId: profile.id, setupId: setup.id };

    // The plan (S-55) is its own kind of run: the army alone decides the marches, the counts and the
    // split between silver and the mercenary stock, and the answer is the whole sequence rather than one
    // march. Without a silver box the plan is the most efficient one the army points to; with it, the best
    // that budget buys. Either way the march on screen is the plan's own first march, so a March edit
    // re-sizes exactly what is drawn.
    if (setup.options.method === 'plan') {
      // The last-strike search follows the plan: its workers boot while the plan is searched.
      if (CAMPAIGN.lastStrike.tries > 0 && client.mode === 'worker') advisorPoolUnlessBusy()?.warm();
      const searched = await client.plan(
        { ...buildPlanRequest(profile, setup), budgetMs: PLAN_BUDGET_MS },
        controller.signal,
      );
      const planned = await strikePlan(
        client,
        CAMPAIGN.lastStrike.tries > 0 && client.mode === 'worker' ? advisorPoolUnlessBusy() : null,
        withMethod(request, 'elite'),
        searched,
        CAMPAIGN.lastStrike.tries,
        controller.signal,
        profile.settings.maxDamage === 'hide' ? null : CAMPAIGN.lastStrike.maxDamage,
      );
      /**
       * **Where the bar opens** (`openingPosition`, owner 2026-09-20): the stop the player last read, and
       * the engine's own recommendation until they have moved it. It is decided here rather than after the
       * march is built, because the march on screen is that stop's own — asking `finish` for the position
       * and `planned.recommend` for the counts would put the thumb on one plan and its figures on another.
       */
      const at = openingPosition(planned, useRunStore.getState().chosenStop);
      const chosen = pickOf(planned, at);
      const itsMarch = planMarch(request, chosen.counts);
      /**
       * **The caps the march's request carries are the account's own stock, and nothing else** (S-112,
       * 2026-09-20; the owner, for the fourth time: *"if I choose total opt with the highest merc spent
       * slider option, and take out a troop, the number of mercs used in a march doesn't go up"*).
       *
       * They used to be **the hired spend the plan decided** — the stop's own counts, written over the stock
       * here and again in `PlanPanel`'s bar — on the argument that a March edit must not spend more of the
       * stock than the plan does. That argument was answered by S-107, which moved the bound into
       * `planStopAgain` where it can be *computed* (`largestSustained(stock, repeats)`) instead of frozen.
       * What the write did after that was defeat it: `capOf` reads `request.caps` **as the stock**, so the
       * bound came out at `largestSustained(stopCount, repeats)` — exactly the stop's own count on the
       * `all-in` (a `sequence`, so `planRepeats` is 1), and *below* it on every repeated stop. Taking a
       * troop type out hands its leadership to the stacks that are left, which raises the floor, which
       * shelters more hired units — and the ceiling threw every one of them away. The troops re-computed;
       * the mercenaries could not.
       *
       * Nothing needs the stop's counts here: `marchResult` does not read caps, `resizeMarchOver` replaces
       * them with its own, and the one other reader — `hiredStock`, the recap's *"% of the stock"* — wants
       * the stock too and was dividing by the march. A caller that needs the stop's counts reads them off
       * the stop (`pickOf(plan, planPick).counts`).
       */
      const marchRequest: StackRequest = withMethod(request, 'elite');
      /**
       * **The opening stop is priced before it is drawn** (owner, 2026-10-07: *"for now it generates then jump
       * to tight. it should be tight already"*). Tight is the default position, and its counts come from the
       * bar's pricing job, which used to start only once the march was on screen — so the first frame was the
       * plan's own counts and Tight landed a moment later. One job of a few milliseconds, on the run's own
       * client and under its own signal; a failure here is not the run's, and leaves the March to price the
       * bar the way it always has.
       */
      if (useRunStore.getState().raiseModes.authority !== 'off' && troopFloor(itsMarch.result) !== null) {
        try {
          // What the bar prices, for the profiling run's census only (`census.ts`).
          if (CENSUS) {
            const priced = client.mode === 'worker' ? planned.alternatives : [chosen];
            noteCensus(() => ({
              kind: 'bar',
              keys: priced.map((row) => pricingKey(marchRequest, countsKey(row.counts))),
            }));
          }
          if (client.mode === 'worker') {
            // The whole bar, before the march is drawn: nothing is left to land behind it.
            const tables = await priceBar(
              client,
              advisorPoolIfIdle(),
              marchRequest,
              planned.alternatives,
              controller.signal,
            );
            primeBar(planned, marchRequest, tables);
          } else {
            const trades = await client.positions(
              { request: marchRequest, counts: chosen.counts },
              controller.signal,
            );
            primePositions(planned, marchRequest, at, trades);
          }
        } catch (error) {
          if (isAbortError(error)) throw error;
        }
      }
      /**
       * **Under a burn ceiling the march opens on the kernel's Tight with it** (`docs/plans/burn-ceiling.md`
       * §3.2), asked here and filed with the march in one tick (`primeRaise`), as a March edit does. The bar's
       * own tables stay the plan's, unceilinged: the ceiling is per march, and the bar's stops are untouched.
       */
      const commitRaise =
        burnCap !== undefined && troopFloor(itsMarch.result) !== null
          ? await primeRaise(
              marchRequest,
              itsMarch.result,
              useRunStore.getState().raiseModes,
              burnCap,
              controller.signal,
            )
          : null;
      useRunStore.getState().rememberPrevious(previous);
      openPoolLine();
      commitRaise?.();
      useResultStore.getState().setResult({ ...common, request: marchRequest, ...itsMarch });
      useRunStore.getState().finish(Object.keys(chosen.counts), null, planned);
      return;
    }

    if (setup.priority === 'none') {
      const { result, summary } = await client.stack(request, controller.signal);
      useRunStore.getState().rememberPrevious(previous);
      openPoolLine();
      useResultStore.getState().setResult({ ...common, result, summary });
      // Every type the account can field was offered to the sizer; what it could not pay for is in
      // `result.dropped`, with the reason the left-out row shows.
      useRunStore.getState().finish(request.units.map((unit) => unit.id));
      return;
    }

    const found = await client.search(
      { request, objective: setup.priority, budgetMs: SEARCH_BUDGET_MS },
      (progress) => {
        useRunStore.getState().setProgress(progress);
      },
      controller.signal,
    );
    const kept = new Set(found.includedUnitIds);
    const left = request.units.map((unit) => unit.id).filter((id) => !kept.has(id));
    useRunStore.getState().rememberPrevious(previous);
    openPoolLine();
    useResultStore.getState().setResult({ ...common, result: found.result, summary: found.summary });
    // The search's own first evaluation is the army with every type in it: keep it, it is the only way to
    // show what the winning selection gave up (PLAN §3.6).
    useRunStore.getState().finish([...found.includedUnitIds], {
      objective: setup.priority,
      includedUnitIds: [...found.includedUnitIds],
      excludedUnitIds: left,
      selection: tradeoffFigures(found.summary),
      baseline: tradeoffFigures(found.baseline.summary),
    });
  } catch (error) {
    if (isAbortError(error)) {
      // A run that was stopped leaves the march on screen as it was, Tight included: `finish` would drop the
      // plan it is read against (`shownPlan`) — and, when a newer Generate is what stopped it, that run's own.
      if (useRunStore.getState().controller === null) useResultStore.getState().setRunning(false);
      return;
    }
    useRunStore.getState().finish([]);
    useResultStore.getState().setError(refusalOf(error));
  }
}

/** Stop the run in flight; the result already on screen is left alone. */
export function cancelGenerate(): void {
  useRunStore.getState().cancel();
}

/**
 * What to tell a player when a run could not be finished (design rule 26: nothing the engine says in its own
 * vocabulary reaches the screen).
 *
 * The plan is the one method that can **refuse outright**: it plans by spreading the hired stock over the
 * marches the player set, so an account that holds no mercenaries leaves it nothing to spread, and the
 * engine says so in a sentence written for a programmer. Everything else is passed through unchanged — a
 * run that fails for another reason is a bug, and hiding the message would only make it harder to report.
 */
export function refusalOf(error: unknown): string {
  // **The housing, not the mercenaries** (S-111). The plan used to refuse every army with no hired stock and
  // this sentence sent the player to the Mercenaries card; since S-111 an army that hires nothing gets a
  // plan of its own, and the only refusal left is a march that does not fit — a pool with no room in it for
  // a single unit of anything the account holds. Sending him to hire a mercenary would be wrong advice.
  if (error instanceof Error && error.message.includes('no march fits')) {
    return (
      'There is no march to plan from this army. Check the housing on the bar: a pool has to hold at least ' +
      'one unit of something you own.'
    );
  }
  if (error instanceof Error && error.message.includes('no feasible plan')) {
    return (
      'There is no campaign to plan from this army. This method spreads the merc stock you own over the ' +
      'marches you set, so it needs your mercenaries filled in first.'
    );
  }
  return error instanceof Error ? error.message : 'The calculation could not be finished.';
}

/** Abort handle of the re-size in flight: two quick presses must not race each other onto the screen. */
let resizing: AbortController | null = null;

/** What a March edit was: the types the press put back, and the ones it took out. */
export interface MarchEdit {
  putBack?: readonly string[];
  tookOut?: readonly string[];
}

/** One answer on its way to the screen: the march to draw, and the line to write under the pills. */
interface Resized {
  result: StackResult;
  summary: BattleSummary;
  resize: MarchResize;
}

/**
 * Re-size the march on screen after a March edit, without a Generate.
 *
 * **On a plan** (S-104; owner, 2026-09-19: *"I'm able to put it back in and the plan then computes safely
 * the best course of action with the new parameters in mind (the spot selected, monster or any other troop
 * put back) without putting out another, because then we're manually fixing the reco without clicking
 * Generate"*) the selected stop is re-sized **inside the plan's own rules**: `resizeMarchOver` over exactly
 * the troop types that are in, with that stop's hired counts as caps and every hired stack sheltered under
 * the lowest troop stack. Until then this ran the plain sizer on the filtered request — `sizeStacks` through
 * the worker's `stack` job, which knows the request's *full* mercenary caps and knows nothing about the
 * shelter, because the shelter lives inside `planCampaign` — so a put-back replaced a sheltered stop with an
 * unsheltered sizer march carrying the mercenaries on top. That is the owner's *"adding back troops doesn't
 * shield the mercs"*, reported three times.
 *
 * **On a sizer run** (Elite, Military Science) it is still the sizer over the types that are left — a
 * priority search is an answer to the objective, and re-running it would overwrite the player's own tweak
 * with the solver's opinion — but its answer is **sheltered** too (`shelterCounts`): the owner's rule is
 * about every stack the app generates, not about the plan alone. `sizeStacks` itself is untouched, so its
 * parity with TotalStack is untouched.
 *
 * The *whole* available army stays in the snapshot's request — it is what the left-out row lists — and the
 * filtered copy is what the engine is called with. Nothing here touches `lastRunFingerprint`: a tweak is
 * still an answer to the form as it stands, so the march must not go stale under it.
 */
export async function resizeMarch(
  includedUnitIds: string[],
  leftOutByPlayer: string[],
  edit: MarchEdit = {},
  /**
   * The player's burn ceiling for this re-size (`editBurnCap`, the March's `Burn ≤` field): left out, the one on
   * the store; given (a number, or `null` for none), it is **set on the store with the march it produced**, in
   * one update (`changeBurnCeiling`).
   */
  burnCeiling?: number | null,
): Promise<void> {
  const snapshot = useResultStore.getState().last;
  if (snapshot === null) return;
  const run = useRunStore.getState();
  const ceiling = burnCeiling === undefined ? run.burnCeiling : wholeCeiling(burnCeiling);
  const plan = run.plan;
  const position = run.planPick;
  run.setIncluded(includedUnitIds, leftOutByPlayer);

  resizing?.abort();
  const controller = new AbortController();
  resizing = controller;
  const included = new Set(includedUnitIds);

  try {
    const resized =
      plan === null
        ? await sizedAgain(snapshot.request, included, edit, controller.signal)
        : await planStopAgain(
            snapshot.request,
            plan,
            position,
            included,
            controller.signal,
            ceiling ?? undefined,
          );
    if (controller.signal.aborted) return;
    if (resized === null) {
      useResultStore
        .getState()
        .setError('There is no march over those types: put a troop type back to size one.');
      return;
    }
    /**
     * **One update, not two** (owner, 2026-10-18: a put-back under a ceiling *"makes the damage flicker while the
     * capped troops are recomputed"*). On a plan's march the raise the March draws over the new march — the
     * kernel's Tight, under the ceiling — is asked **before** the march is published (`primeRaise`), and filed in
     * the same tick as it: the first frame of the new march is already raised and capped, and no frame shows the
     * re-size alone.
     */
    const commitRaise =
      plan !== null && troopFloor(resized.result) !== null
        ? await primeRaise(
            snapshot.request,
            resized.result,
            useRunStore.getState().raiseModes,
            ceiling ?? undefined,
            controller.signal,
          )
        : null;
    if (controller.signal.aborted) return;
    commitRaise?.();
    if (burnCeiling !== undefined) useRunStore.getState().setBurnCeiling(ceiling);
    useResultStore.getState().setResult({
      request: snapshot.request,
      result: resized.result,
      summary: resized.summary,
      profileId: snapshot.profileId,
      setupId: snapshot.setupId,
      // The same run, re-sized: keeping the stamp keeps everything keyed on it (the objective
      // comparison, five searches long) from starting again at every press on a pill.
      at: snapshot.at,
    });
    useRunStore.getState().setResize(resized.resize);
  } catch (error) {
    if (isAbortError(error)) return;
    useResultStore
      .getState()
      .setError(error instanceof Error ? error.message : 'The march could not be re-sized.');
  }
}

/**
 * **One stop of the plan, re-sized in place** (S-104). The stop is the one the bar is reading — where the last
 * run left it, and the plan's own recommendation until the player has moved it at all (`openingPosition`,
 * `planPick`) — and it is what says how many marches the re-size has to keep affordable. The troops are **not** capped: they are rationed by leadership, and
 * capping them at the stop's counts is the 2026-09-15 defect written up in the plan branch of `runGenerate`
 * above.
 *
 * **Nor is the hired stock capped at the stop's own count any more** (S-107, 2026-09-19; the owner: *"taking
 * out one group, like SP1, doesn't compute again the mercs and I'm left with a merc stack that's below what
 * could be added with proper shielding"*). S-104 read the stop's counts as the ceiling, on the argument that
 * a count that can only fall keeps the rest of the plan safe. It does — and it also makes the edit he is
 * complaining about a no-op: taking a troop type out gives its leadership back to the stacks that are left,
 * which raises the troop floor, which shelters **more** hired units than the stop was standing under it, and
 * a ceiling at the stop's count throws every one of them away. See `capOf` below for what replaces it.
 *
 * **A take-out and a put-back are a pair** (Critical 03, backlog B-10; the owner, 2026-10-10: *"put back and
 * keep away a troop or contrary should end up idempotent"*). The rule is kept here, and only here: the answer
 * is always the re-size of **the stop** over the types that are in, never of the march the last press left
 * on screen, so it is a function of the set alone, and the stop's own set answers with the stop itself
 * (`resizeMarchOver`, `sameSetAsStop`). Take a type out and put it back, or put it back and take it out, and
 * the set is the one before, so the counts are the ones before; a put-back of a type already in asks for the
 * same set and changes nothing. Nothing may chain an edit on the previous answer, and the plan's put-back pass
 * (`putBackOn`, which may swap a stop for another at Generate time) is never run on an edit: the only
 * put-back rule an edit sees is `CAMPAIGN.putBack`'s fill trade below, itself a function of the set
 * (`src/ui/sections/march/putBack.test.ts`).
 */
async function planStopAgain(
  request: StackRequest,
  plan: CampaignPlan,
  position: number,
  included: Set<string>,
  signal: AbortSignal,
  burnCeiling?: number,
): Promise<Resized | null> {
  const stop = pickOf(plan, position);
  const troopIds: string[] = [];
  const hired: Record<string, number> = {};
  /** Hired types the player asked for that the account cannot spend on every march of this stop. */
  const noStock: string[] = [];
  /** The marches this stop's own march is played, which is what a mercenary count has to last. */
  const repeats = planRepeats(stop);
  /**
   * **The two kinds of hired stock cap differently** (S-104, S-102; the owner, 2026-09-19: *"the spot
   * selected, **monster or any other troop** put back"*, and *"apart from mercs, they can be trained just
   * like troops"*).
   *
   * A **monster** is capped at **its own pool** — `housing.dominance / cost`, the same bound `planCampaign`
   * gives an uncapped hired type — because it is *trained*, not spent: there is no stock of monsters to
   * ration over the horizon (`sustain` is `Infinity` for a dominance type since S-102), so a stop that
   * fields none of one the player owns has decided nothing about it. Its silver, its queue and its dragon
   * coins are billed on the answer like any other stack's.
   *
   * A **mercenary** is capped at what the account can spend on **every march this stop plays** (S-107):
   * `largestSustained(stock, repeats)`, the engine's own anchor — the stock the player entered, or the whole
   * authority pool for a type hired with no cap, read through the arithmetic `planCampaign` rations every
   * hired type by. That is the one bound the re-size must keep, because the campaign behind the march on
   * screen is sized on it; everything else is the sizer's business, and it is the sizer and the shelter that
   * decide the count the march actually fields (`resizeMarchOver` → `shelterUnder`). The stop's own count is
   * **not** a ceiling: it is what the troops sheltered *before* the edit, and the edit is what changes the
   * floor.
   *
   * A type the bound puts at nothing — an empty stock, or one too small to last the repeats — is named in
   * the pane rather than left to bounce back without a word.
   */
  const burnCap = editBurnCap(request, stop.counts, included, burnCeiling);
  const capOf = (unit: { id: string; pool: string; cost: number }): number => {
    if (unit.pool === 'dominance') {
      const inStop = stop.counts[unit.id] ?? 0;
      return Math.max(inStop, Math.floor(request.housing.dominance / Math.max(1, unit.cost)));
    }
    const held = request.caps[unit.id];
    // A mercenary hired with no cap is bounded by its own pool and never runs out (`planCampaign`'s
    // `unlimited`): there is no stock to make last, so the pool is the whole of the bound.
    if (held === undefined) return Math.floor(request.housing.authority / Math.max(1, unit.cost));
    return largestSustained(held, repeats);
  };
  for (const unit of request.units) {
    if (!included.has(unit.id)) continue;
    if (unit.pool === 'leadership') {
      troopIds.push(unit.id);
      continue;
    }
    const cap = capOf(unit);
    hired[unit.id] = cap;
    if (cap <= 0) noStock.push(unit.id);
  }
  /**
   * **The stop's own counts travel with the edit** (S-117). Until then the re-size answered from the shapes
   * it builds alone, and the march the player was looking at was not one of them — so a press could only
   * move them to a *different* march, and on three of the fourteen stops measured it moved them to a worse
   * one (`tools/theorycraft/out/124-what-the-edit-answers-with.md` §A: 85.3 % of the damage for 101 % of the
   * silver on his live account's steady max, and 0024 §5's 5 143 823 for 2 498 200 against 5 763 382 for
   * 2 449 200). The engine ranks it like every other shape; nothing about the ranking changes.
   */
  const answer = await getCalcClient().resize(
    {
      request,
      within: {
        troopIds,
        hired,
        stop: stop.counts,
        fills: CAMPAIGN.editFills,
        // S-117 change 3: where no fill wins outright, one may still trade at the player's own rates —
        // the same `CAMPAIGN.putBack` the plan applies to a stop at Generate time. The answer carries
        // what the trade cost and the pane says it, because a trade is not a win and must not read as one.
        putBack: CAMPAIGN.putBack,
        // The burn ceiling (`editBurnCap`): the player's own when he set one, and on a take-out the stop's
        // own burn, so the chunks a stack taken out freed stay unspent (experiment 242: SW1 out of the burn
        // saver spent 7 → 17 without it).
        ...(burnCap === undefined ? {} : { burnCap }),
      },
    },
    signal,
  );
  if (answer === null) return null;
  const { result, summary } = planMarch(request, answer.counts);
  // Read off the **stop** rather than off the press: two put-backs in a row both show, in the order a
  // player would say them, whichever pill was pressed last.
  const inStop = new Set(Object.keys(stop.counts).filter((id) => (stop.counts[id] ?? 0) > 0));
  const putBack = request.units.map((unit) => unit.id).filter((id) => included.has(id) && !inStop.has(id));
  const named = new Set(noStock);
  const fielded = Object.keys(answer.counts).filter((id) => (answer.counts[id] ?? 0) > 0);
  const onStop =
    fielded.length === inStop.size && fielded.every((id) => answer.counts[id] === stop.counts[id]);
  return {
    result,
    summary,
    resize: {
      putBack,
      tookOut: [...inStop].filter((id) => !included.has(id)),
      // What was asked for and is not in the march. A mercenary the stop spends none of is said in its own
      // words below (`noStock`), so it is not counted twice.
      unfielded: [
        ...new Set([...answer.unfielded, ...putBack.filter((id) => (answer.counts[id] ?? 0) <= 0)]),
      ].filter((id) => !named.has(id)),
      noStock: noStock.filter((id) => (answer.counts[id] ?? 0) <= 0),
      inPlan: true,
      onStop,
      fill: answer.fill,
      ...(answer.traded === undefined ? {} : { traded: answer.traded }),
    },
  };
}

/** A March edit on a sizer run: the sizer over the types that are left, with its answer sheltered. */
async function sizedAgain(
  request: StackRequest,
  included: Set<string>,
  edit: MarchEdit,
  signal: AbortSignal,
): Promise<Resized> {
  const { result, summary } = await getCalcClient().stack(
    { ...request, units: request.units.filter((unit) => included.has(unit.id)) },
    signal,
  );
  const counts: Record<string, number> = {};
  for (const stack of result.stacks) counts[stack.unitId] = stack.count;
  // Every hired stack under the lowest troop stack, on this path too (S-104): the sizer sizes them to a
  // matched HP, which is exactly the line the enemy strikes first.
  const safe = shelterCounts(request, counts);
  const lowered = Object.keys(safe).some((id) => safe[id] !== counts[id]);
  const shown = lowered ? planMarch(request, safe) : { result, summary };
  const putBack = [...(edit.putBack ?? [])];
  return {
    result: shown.result,
    summary: shown.summary,
    resize: {
      putBack,
      tookOut: [...(edit.tookOut ?? [])],
      unfielded: putBack.filter((id) => (safe[id] ?? 0) <= 0),
      // There is no stop on this path, so nothing can be short of the stock a stop decided to spend.
      noStock: [],
      inPlan: false,
      onStop: false,
      // The sizer fills the pool, as it always has: the dial is the plan's re-size and not this one (S-117).
      fill: 100,
    },
  };
}

/**
 * Put the cached result back after a reload (`pyrrhic.lastResult.v1`).
 *
 * Only a cache that belongs to the march active *now* is restored — another profile or another setup
 * would put numbers on screen that no input explains. The request is not cached (it carries the whole
 * unit table of the march), so it is rebuilt from the profile before the snapshot goes back in the store.
 */
export function restoreLastResult(): boolean {
  const state = useStore.getState();
  const profile = selectActiveProfile(state);
  const setup = selectActiveSetup(state);
  if (!profile || !setup) return false;
  if (useResultStore.getState().last !== null) return false;

  const stored = readStoredResult();
  if (!stored || stored.profileId !== profile.id || stored.setupId !== setup.id) return false;

  try {
    const request = buildStackRequest(profile, setup);
    useResultStore.getState().setResult({
      request,
      result: stored.result,
      summary: stored.summary,
      profileId: stored.profileId,
      setupId: stored.setupId,
      at: stored.at,
    });
    useResultStore.getState().setManualCounts(stored.counts);
    // What the sizer was given the first time round, read back off its own answer: the stacks it
    // fielded plus the types it had to drop. The player's own leave-outs are not cached, so a
    // restored march reads as the solver's, which is what it was before any tweak.
    useRunStore
      .getState()
      .setIncluded(
        [
          ...stored.result.stacks.map((stack) => stack.unitId),
          ...stored.result.dropped.map((entry) => entry.unitId),
        ],
        [],
      );
    return true;
  } catch (error) {
    console.warn('[pyrrhic] the cached result could not be restored', error);
    return false;
  }
}
