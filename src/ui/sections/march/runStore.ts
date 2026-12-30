/**
 * View-only state of one "Generate" run: search progress, the running job's abort handle, the unit types
 * this march is sized on, the ones the player took out by hand, and what the search gave up to win.
 *
 * **The left-out list is run state** (S-53, owner 2026-09-13): it lives with the answer on screen, not
 * in the document. Generate is a fresh solve and forgets every earlier March edit; nothing here is
 * persisted, shared or synced.
 *
 * It is deliberately outside `useResultStore` (which holds the *result* and is read by the share
 * dialog): a progress tick must not invalidate anything that looks at the last result.
 */
import { create } from 'zustand';

import type { CampaignPlan, PlanPick, PlanRow } from '@/engine/plan';
import type { BattleSummary, Objective, SearchProgress } from '@/engine/types';
import type { BattleSetup, Profile, ProfileSettings } from '@/state/schema';

import { DEFAULT_RAISE, NO_PUSH } from './raise';
import type { RaiseMode, RaiseModes, RaisedPool } from './raise';

/**
 * Where on the bar the March is read (S-55; one control since the owner's review of 2026-09-14).
 *
 * The trade **is** the axis — its plans sorted thriftiest-first along the hired units a march burns for
 * good — so a position on it is the choice, and the three directions the toggle used to offer were three of
 * its points rather than a different question. It is a position and not an input: every plan on the frontier
 * comes out of the same search, so moving along it shows another answer instead of asking for one.
 *
 * It is a **position** and not a `PlanPick`: since S-59 the engine names which of the answers a row is
 * (`src/engine/plan.ts`), and the two are different questions — "which plan is on screen" against "what kind
 * of answer is that row". The name stays so `RunState` below can say which of the two it holds; nothing
 * outside this file has needed to name it.
 */
type PlanPosition = number;

/** The plan a position names, clamped to the bar: a fresh search can be shorter than the last one. */
export function pickOf(plan: CampaignPlan, position: number): PlanRow {
  const rows = plan.alternatives;
  const at = Math.max(0, Math.min(rows.length - 1, Math.round(position)));
  // `alternatives` always carries at least the sweet spot — the engine pushes it first, whatever the
  // band does — so the fallback is defensive: a plan of an older shape still draws as a row rather than
  // throwing on a property it has not got.
  return rows[at] ?? { ...plan, pick: 'sweet-spot', label: '', bestFor: { silver: false, hired: false } };
}

/**
 * The stop the advisor's answers are read on for a position. Its campaigns carry no "Max damage" stop (a button
 * adds it after the plan, `maxDamage.ts`), so there they are read on the sweet spot, and say so.
 */
export function advicePick(plan: CampaignPlan, position: number): PlanPick {
  const { pick } = pickOf(plan, position);
  return pick === 'max-damage' ? 'sweet-spot' : pick;
}

/** Where a plan's own figures sit on the frontier it was carried with (`null` when the list has no copy). */
function positionOf(plan: CampaignPlan, wanted: { silver: number; totalDamage: number }): number | null {
  const at = plan.alternatives.findIndex(
    (point) => point.silver === wanted.silver && point.totalDamage === wanted.totalDamage,
  );
  return at < 0 ? null : at;
}

/**
 * Where the **sweet spot** sits on the frontier — the plan the engine weighed both resources to choose —
 * or `null` when there is no such point. A silver box makes the plan *be* the answer (there is nothing
 * left to balance), and only then does the engine leave `recommend` out; the bar is drawn without a
 * marker, because a marker on a plan nobody weighed would be pointing at a spot that does not exist.
 *
 * **Read off `recommend` and not off `pick: 'sweet-spot'`** (S-59, considered and left alone). The engine
 * marks a sweet-spot row whether or not a budget was given, so the `pick` would answer an index in a case
 * where this function promises `null` — the two agree on every plan the app can produce, and disagree on
 * the one a caller that passes `silverBudget` gets. A simplification that changes an exported answer is
 * not a simplification.
 */
export function sweetSpotOf(plan: CampaignPlan): number | null {
  return plan.recommend === undefined ? null : positionOf(plan, plan.recommend);
}

/**
 * Where the frontier opens: on the plan the engine recommends, which is the one it weighed both resources
 * to choose. Found by the plan's own figures, because the list carries a copy of it rather than the object.
 */
export function defaultPlanPosition(plan: CampaignPlan): number {
  return sweetSpotOf(plan) ?? positionOf(plan, plan) ?? 0;
}

/**
 * **The stop the player last read**, kept so the next Generate opens on it (owner, 2026-09-20: *"remember
 * the position of the slider when clicking generate again — last position remembered seems like a good
 * choice"*).
 *
 * It is held as the stop's **kind** first and its index second. The bar is one of five named answers in a
 * fixed order (`PlanPick`), but a fresh search can carry fewer of them — two stops that come out as one
 * plan collapse to one — so an index alone would move the player somewhere they never chose. The index is
 * the fallback for the frontier that has not got the kind any more, clamped to it.
 */
export interface ChosenStop {
  kind: PlanPick | null;
  at: number;
}

/**
 * Where a new plan opens: on the stop the player last read, or — until they have moved the bar at all — on
 * the engine's own recommendation. Asked before the run's march is built (`runGenerate`) and again when the
 * run is filed (`finish`), from the same two inputs, so the thumb and the march on screen are one stop.
 */
export function openingPosition(plan: CampaignPlan, chosen: ChosenStop | null): number {
  if (chosen === null) return defaultPlanPosition(plan);
  const rows = plan.alternatives;
  const byKind = chosen.kind === null ? -1 : rows.findIndex((row) => row.pick === chosen.kind);
  if (byKind >= 0) return byKind;
  return Math.max(0, Math.min(rows.length - 1, chosen.at));
}

/**
 * **The pool-line toggles a Generate opens with** (`docs/plans/burn-ceiling.md` §3.1): the setting's pools get
 * the rule the player last switched on (push or round), every other toggle is off. `'neither'` — the default —
 * is every toggle off, the march the plan sized.
 */
export function poolLineOpening(settings: Pick<ProfileSettings, 'poolLine' | 'poolLineRule'> | undefined): {
  pushed: Record<RaisedPool, boolean>;
  rounded: Record<RaisedPool, boolean>;
} {
  const line = settings?.poolLine ?? 'neither';
  const on: Record<RaisedPool, boolean> = {
    authority: line === 'both' || line === 'mercs',
    dominance: line === 'both' || line === 'monsters',
  };
  const round = settings?.poolLineRule === 'round';
  return { pushed: round ? NO_PUSH : on, rounded: round ? on : NO_PUSH };
}

/** A ceiling as the store holds it: a whole count of chunks, never negative; anything else is no ceiling. */
export function wholeCeiling(ceiling: number | null): number | null {
  return ceiling === null || !Number.isFinite(ceiling) ? null : Math.max(0, Math.floor(ceiling));
}

/** The handful of figures the trade-off table compares; everything else in a summary is noise there. */
export interface TradeoffFigures {
  /** Hits your army lands before it is wiped out, the monster striking first. */
  friendlyHits: number;
  minDamage: number;
  maxDamage: number;
  avgDamage: number;
  silver: number;
  gold: number;
  dragonCoins: number;
}

/**
 * **What the last March edit did** (S-104), for the one line the pane writes under the pills.
 *
 * It is the owner's own promise, read back off the answer: the types he put back are in, the types he took
 * out are out, nothing else was pushed out, and the hired stacks stand under his troops. Run state like
 * everything else here — Generate forgets it, moving the plan bar forgets it, and nothing about it is
 * stored, shared or synced.
 */
export interface MarchResize {
  /** Types that are in this march and were not in the one the run generated. */
  putBack: string[];
  /** Types that were in it and are out of it now. */
  tookOut: string[];
  /** Types that were asked for and that no shape could field at all: they are back in the left-out row. */
  unfielded: string[];
  /**
   * **Mercenary types the selected stop spends none of** (S-104). They are not "would not fit": the plan
   * decided not to spend that rare stock, a put-back is not a new plan (`MarchWithin.hired`), and the pane
   * says which of the two it is. A **monster** never lands here — it is trained rather than spent, so it is
   * capped by its own pool and a put-back fields it (S-102).
   */
  noStock: string[];
  /**
   * The re-size went through the **plan's own rules** — the selected stop's hired counts as caps, sheltered,
   * nothing else pushed out (`resizeMarchOver`) — rather than through the plain sizer, which is what a
   * March edit on an Elite or a Military Science run still runs (sheltered too, since S-104).
   */
  inPlan: boolean;
  /**
   * **The answer is the selected stop's own march, count for count** (Critical 03). An edit and its inverse
   * land back on the stop (`resizeMarchOver`, `sameSetAsStop`), and then nothing was re-sized: the line
   * says the march is the plan's again, and the plan fold drops its "has changed" warning. `false` on a
   * sizer run, which has no stop.
   */
  onStop: boolean;
  /**
   * **The share of the leadership pool the answer was sized against**, as a percentage (S-117,
   * `ResizedMarch.fill`). `100` on all but the few edits where a smaller pool answered with at least the
   * damage for no more silver and no more hired burnt, which is the only case the engine takes one. It is
   * said in the line below because the player can see the leadership bar short of full and would otherwise
   * have to account for it themselves.
   */
  fill: number;
  /**
   * **What a smaller pool cost, where taking it was a trade and not a win** (S-117 change 3,
   * `ResizedMarch.traded`): damage as a signed change, silver and queue as savings, all in percent.
   * Absent on every other answer — a dominating fill gives up nothing, so there is nothing to disclose.
   */
  traded?: { damage: number; silver: number; seconds: number };
}

/**
 * What a priority search traded away: its winning selection against the army you would have marched
 * with every unit type (`SearchResult.baseline`). Kept for the run, not for the document — it explains
 * the result on screen and nothing else.
 */
export interface SearchTradeoff {
  objective: Objective;
  includedUnitIds: string[];
  /** Types the search left out of the winner, in request order. */
  excludedUnitIds: string[];
  selection: TradeoffFigures;
  baseline: TradeoffFigures;
}

/** The seven figures of a summary the trade-off table reads. */
export function tradeoffFigures(summary: BattleSummary): TradeoffFigures {
  return {
    friendlyHits: summary.journals.enemyFirst.friendlyHits,
    minDamage: summary.minDamage,
    maxDamage: summary.maxDamage,
    avgDamage: summary.avgDamage,
    silver: summary.recovery.silver,
    gold: summary.recovery.gold,
    dragonCoins: summary.recovery.dragonCoins,
  };
}

/**
 * Everything a march is computed from, as one string: the active setup (housing, enemy, method,
 * priority, recovery plan) and the parts of the profile the engine reads (troop ranges and
 * exclusions, mercenaries, bonus sources, recovery settings).
 *
 * Compared with the fingerprint taken when the last run started, it answers the one question the
 * Generate button asks itself — "is what is on screen still the answer to what is in the form?".
 * Cheap enough to take on every change of those objects: the store hands out the same references
 * until one of them is edited, so it is recomputed only when something really moved.
 *
 * The March's own edits are *not* in it, and must never be: leaving a type out re-sizes the march in
 * place, which is an answer to the form as it stands, not a reason to call the answer out of date.
 */
export function setupFingerprint(profile: Profile | undefined, setup: BattleSetup | undefined): string {
  if (profile === undefined || setup === undefined) return '';
  return JSON.stringify({
    setup,
    troops: profile.troops,
    mercenaries: profile.mercenaries,
    sources: profile.sources,
    recovery: profile.recovery,
  });
}

export interface RunState {
  /** Last progress tick of a priority search; `null` outside a search. */
  progress: SearchProgress | null;
  /**
   * Whether the March's counts are being edited by hand — the mode "Edit counts" turns on.
   *
   * It lives here rather than in `MarchSection` since 2026-09-15, when the row that switches it moved
   * to the foot of the left column while the stack pills it edits stayed in the March pane: the two
   * are on opposite sides of the page now, so the flag belongs to the *run* they both describe. Same
   * species as `planPick` — a view position about the answer on screen, forgotten by the next one.
   */
  editingCounts: boolean;
  setEditingCounts: (editing: boolean) => void;
  /**
   * The summary of the run *before* the one on screen, so the recap can say which way every figure
   * moved (design plan §7.5). It belongs to the run, not to the document: a reload starts again
   * with nothing to compare against rather than with a comparison nobody remembers making.
   */
  previousSummary: BattleSummary | null;
  /**
   * **The summary the March is drawing** — the generated march with the raise and any hand edit over it
   * (`useMarch`). A Generate makes it the previous run (owner, 2026-10-07: *"the default (tight) changes the
   * reference used to compute the percent"*): the recap's notes compare against what the player was reading,
   * Tight included, and not against the unraised snapshot under it.
   */
  shownSummary: BattleSummary | null;
  /** The run `shownSummary` was taken from (`ResultSnapshot.at`); a new stamp is a new reference. */
  shownAt: number | null;
  /**
   * The setup fingerprint the last run was started with; `null` when nothing has run yet or the run
   * was cancelled. A different fingerprint now means the result on screen is stale.
   */
  lastRunFingerprint: string | null;
  /**
   * The unit types the march on screen is sized on: what the solver picked at the last Generate, then
   * what the player has put back or taken out since. Everything the account can field and is *not*
   * here was left out, and the left-out row says by whom.
   */
  includedUnitIds: string[];
  /** Of those, the ones the player took out by hand; the rest were the solver's own decision. */
  leftOutByPlayer: string[];
  /** What the last March edit did, or `null` when the march on screen is the run's own (S-104). */
  resize: MarchResize | null;
  setResize: (resize: MarchResize | null) => void;
  /** The winner against the all-types army; `null` when the result did not come from a priority. */
  tradeoff: SearchTradeoff | null;
  /**
   * The plan, when the march came from "Complete optimization" (S-55): the marches it sized, the frontier
   * it chose from and what binds. It explains the answer on screen and nothing else, so it lives here
   * with the run and is never stored or shared.
   */
  plan: CampaignPlan | null;
  /**
   * Which plan on the frontier the March is showing, thriftiest first. One control over the whole trade: the
   * ends are the plans that spend one resource to spare the other, and it opens where the engine's own
   * recommendation sits. A position, not an input — the plans are computed together, so the player chooses
   * a place on the trade without naming a silver figure.
   */
  planPick: PlanPosition;
  setPlanPick: (pick: PlanPosition) => void;
  /**
   * **The plan the march on screen was drawn from, held while a Generate runs** (owner, 2026-10-11: *"the
   * battle summary switches to as-is numbers while the generation is going on even if tight is selected"*).
   * `start` clears `plan`, which stops the passes that hang off it, but the previous march stays on screen
   * until the new one lands — and without its plan the March cannot read its Tight row and falls back to the
   * plan's own counts. The March alone reads this (`useMarch`); `finish` and `reset` drop it.
   */
  shownPlan: { plan: CampaignPlan; planPick: PlanPosition } | null;
  /**
   * The stop the player last moved the bar to, and what kind of answer it was (`openingPosition`). It
   * outlives the run it was chosen in — that is the whole of its job — and, like the rest of this store, it
   * is never stored, shared or synced: a reload opens on the engine's recommendation again.
   */
  chosenStop: ChosenStop | null;
  /**
   * **How high the hired stacks are asked to stand** (S-142): the position of the control under the hired
   * pools, `off` until the player moves it. The owner asked for a **standing rule** and not a one-shot —
   * *"also remember position when clicking generate again"* (2026-09-29) — so it outlives every run the way
   * `chosenStop` does: a new march arrives already raised, whichever stop or method produced it.
   *
   * One rule over both hired pools since S-149 (see `setRaiseMode`), which is why the two entries always hold
   * the same word — the pair is the shape the engine prices a position in (`positions.ts`), not two answers.
   *
   * It lives here rather than with the counts it moves (`useResultStore.manualCounts`) precisely because
   * those are cleared by every new result: this is the *instruction*, the raise is derived fresh from it on
   * each march (`useMarch`). View state like the rest of this store: never stored, shared or synced, and
   * cleared only by `reset()` — so a reload opens on the generated counts again.
   */
  raiseModes: RaiseModes;
  setRaiseMode: (mode: RaiseMode) => void;
  /**
   * **Whether each hired pool is pushed to the most its kill order takes** (S-159; owner, 2026-10-12: *"a simple
   * button to push a merc or monster resource to the max while keeping the same kill order … the position can be
   * switched back by pressing again on the button"*).
   *
   * A **standing rule of the same species as `raiseModes`** and for the same reason: it is an instruction and
   * not a count, so the counts are derived from the march on screen every time (`useMarch`) — which is exactly
   * what lets the pool's own button put it back, and what makes a Generate arrive with it applied rather than
   * with a count nobody can account for. **A Generate opens it as the account's *Pool line on Generate* setting
   * asks** (`openPoolLine`, `docs/plans/burn-ceiling.md` §3.1) — every toggle off by default — and so does `reset()`.
   *
   * It is **per pool**, unlike the raise position: the two buttons sit on their own lines, and the owner's ask
   * was one resource at a time (*"I'm happy with the silver cost and dominance but I could be using more
   * mercs"*).
   */
  pushed: Record<RaisedPool, boolean>;
  setPushed: (pool: RaisedPool, pushed: boolean) => void;
  /**
   * **Whether each hired pool is rounded to tens** (owner, 2026-10-16), up or down by the best trade
   * (`roundedCounts`). The push's sibling and the same species of standing rule: per pool, derived from the march
   * on screen every time, opened by a Generate and by `reset()` as the setting asks (`openPoolLine`).
   */
  rounded: Record<RaisedPool, boolean>;
  setRounded: (pool: RaisedPool, rounded: boolean) => void;
  /**
   * **Open the pool line as the account's setting asks** (`poolLineOpening`), which a Generate does as its march
   * lands: the setting's pools get the rule last switched on, every other toggle goes off.
   */
  openPoolLine: (settings: ProfileSettings | undefined) => void;
  /**
   * **The most mercs the march on screen may burn** (`docs/plans/burn-ceiling.md` §3.2; owner, 2026-10-18:
   * *"there should be a way to conserve merc burns"*), in the unit the recap prints as "Merc lost" (`hiredLost`,
   * one per started ten). `null` — the default — is no ceiling of the player's own: the march keeps the burn it
   * was generated with, which is Tight's own rule. A standing rule like `pushed`: it caps the raise, the push and
   * the re-size of a March edit, it outlives a Generate, and only `reset()` clears it.
   */
  burnCeiling: number | null;
  setBurnCeiling: (ceiling: number | null) => void;
  /** Abort handle of the job in flight, so the Cancel button can stop it. */
  controller: AbortController | null;
  start: (controller: AbortController, fingerprint?: string) => void;
  setProgress: (progress: SearchProgress) => void;
  /** A finished Generate: the solver's own selection, and no March edit left over from before it. */
  finish: (includedUnitIds: string[], tradeoff?: SearchTradeoff | null, plan?: CampaignPlan | null) => void;
  /**
   * A March edit: the new list to size on, and who is out by hand. It clears the re-size line — the edit
   * has not been computed yet, and the sentence under the pills must never describe the march before it.
   */
  setIncluded: (includedUnitIds: string[], leftOutByPlayer: string[]) => void;
  cancel: () => void;
  /** Keep the summary a new result replaces; called with `null` when there is nothing to keep. */
  rememberPrevious: (summary: BattleSummary | null) => void;
  /**
   * What the March drew the moment a run landed (`useMarch`), so the next Generate compares against it. `at` is
   * the run's own stamp: a put-back, a hand edit or a move of the Tight selector keeps it, and so keeps the
   * reference (`shownSummary`) where the run first put it.
   */
  showSummary: (summary: BattleSummary | null, at: number | null) => void;
  /** Forget the run; the pool line opens as `settings` asks (`poolLineOpening`, every toggle off without one). */
  reset: (settings?: ProfileSettings) => void;
}

export const useRunStore = create<RunState>()((set, get) => ({
  progress: null,
  editingCounts: false,
  previousSummary: null,
  shownSummary: null,
  shownAt: null,
  lastRunFingerprint: null,
  includedUnitIds: [],
  leftOutByPlayer: [],
  resize: null,
  tradeoff: null,
  plan: null,
  planPick: 0,
  shownPlan: null,
  chosenStop: null,
  raiseModes: DEFAULT_RAISE,
  pushed: NO_PUSH,
  rounded: NO_PUSH,
  burnCeiling: null,
  controller: null,
  setResize: (resize) => {
    set({ resize });
  },
  start: (controller, fingerprint) => {
    const { plan, planPick, shownPlan } = get();
    set({
      // A run started over another one still in flight keeps the plan of the march that is on screen.
      shownPlan: plan === null ? shownPlan : { plan, planPick },
      controller,
      progress: null,
      // A fresh solve is not an edit of the previous one, so the mode the last one left on goes off
      // with the answer it belonged to.
      editingCounts: false,
      includedUnitIds: [],
      leftOutByPlayer: [],
      resize: null,
      tradeoff: null,
      plan: null,
      planPick: 0,
      lastRunFingerprint: fingerprint ?? null,
    });
  },
  setProgress: (progress) => {
    set({ progress });
  },
  setEditingCounts: (editingCounts) => {
    set({ editingCounts });
  },
  finish: (includedUnitIds, tradeoff = null, plan = null) => {
    set({
      controller: null,
      progress: null,
      includedUnitIds,
      leftOutByPlayer: [],
      resize: null,
      tradeoff,
      plan,
      shownPlan: null,
      // A fresh plan opens where the player last left the bar, and on the one the engine recommends until
      // they have moved it at all (`openingPosition`) — never at the cheap end of the frontier.
      planPick: plan === null ? 0 : openingPosition(plan, get().chosenStop),
    });
  },
  setPlanPick: (planPick) => {
    // Only the player moves the bar (`PlanFold`'s `read`), so every call here is a choice worth keeping
    // for the next run. The kind is read off the plan on screen, which is the bar that was moved.
    const plan = get().plan;
    set({
      planPick,
      chosenStop: { kind: plan === null ? null : pickOf(plan, planPick).pick, at: planPick },
    });
  },
  setIncluded: (includedUnitIds, leftOutByPlayer) => {
    set({ includedUnitIds, leftOutByPlayer, resize: null });
  },
  /**
   * **One position, both blocks** (S-142, S-143b, S-144; S-149 and the owner, 2026-09-30: *"make it linked
   * between monsters and merc (it's already the case for tight normally)"*).
   *
   * A segment pressed on either hired block puts **both** of them on it. That was already true of the three
   * exhaustive positions — each is a single search walking the mercenaries and the monsters **together**,
   * which is the configuration experiment 181 measured and is worth up to +5.45 % where two separate searches
   * are not (owner, 2026-09-29: *"give another options for both"*) — and the owner asked for the same rule on
   * the rest. Two reasons, and they agree:
   *
   *  - the two controls are **two views of one rule**, which is what they have always said they were: the four
   *    unit positions are the same question (*"how high should the hired stacks stand"*) asked of two pools
   *    that the shelter and the housing bound the same way, and a mixed control was never a choice the pane
   *    could explain;
   *  - every position is now **priced as one configuration** before it is pressed (`positions.ts` prices each
   *    row over both pools at once, `positionsSearch.ts` hands the March that row), and a mixed control would
   *    be a question no row answers — the pane would go back to the 51-second search it no longer waits on.
   *
   * The cap stays the mercenaries' own (`burnCap`): `safe` bounds it at what the climb spends and `tight` at
   * what the plan's counts spend, and on the monsters' block alone neither is reachable, which is S-102's rule
   * that a trained monster is a price and not a stock.
   */
  setRaiseMode: (mode) => {
    // A **new object**: the March reads this through a selector, and writing in place would never reach it.
    set({ raiseModes: { authority: mode, dominance: mode } });
  },
  /**
   * One pool's push, and the same rule the raise position keeps: the object is rewritten and never written into,
   * because the March reads it through a selector. Setting the pool that is already where it is asked puts a new
   * object on the store and re-renders the March for a state that did not change — the button answers `onClick`
   * with the opposite of what it draws, so it cannot.
   */
  setPushed: (pool, pushed) => {
    set({ pushed: { ...get().pushed, [pool]: pushed } });
  },
  setRounded: (pool, rounded) => {
    set({ rounded: { ...get().rounded, [pool]: rounded } });
  },
  openPoolLine: (settings) => {
    set(poolLineOpening(settings));
  },
  setBurnCeiling: (ceiling) => {
    const whole = wholeCeiling(ceiling);
    if (whole === get().burnCeiling) return;
    set({ burnCeiling: whole });
  },
  cancel: () => {
    get().controller?.abort();
    // A cancelled run produced no result, so the fingerprint it was started with means nothing: the
    // button goes back to "ready" rather than claiming the setup changed under an answer.
    set({ controller: null, progress: null, lastRunFingerprint: null });
  },
  rememberPrevious: (summary) => {
    set({ previousSummary: summary });
  },
  showSummary: (summary, at) => {
    // **The reference is the march the run produced, and it stays** (owner, 2026-10-10: *"it should update the
    // reference number but not change the march we have as reference"*). Edits, put-backs and the As is | Tight
    // selector all recompute the figures on screen against it; only a new run (a new stamp) moves it.
    if (get().shownAt === at && summary !== null) return;
    set({ shownSummary: summary, shownAt: at });
  },
  reset: (settings) => {
    set({
      progress: null,
      editingCounts: false,
      previousSummary: null,
      shownSummary: null,
      shownAt: null,
      lastRunFingerprint: null,
      includedUnitIds: [],
      leftOutByPlayer: [],
      resize: null,
      tradeoff: null,
      plan: null,
      planPick: 0,
      shownPlan: null,
      // Another account is another army, so the stop it would open on means nothing here — and neither
      // does a count the previous one asked to raise its hired stacks to.
      chosenStop: null,
      raiseModes: DEFAULT_RAISE,
      ...poolLineOpening(settings),
      burnCeiling: null,
      controller: null,
    });
  },
}));
