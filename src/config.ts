/**
 * The numbers the app decides for itself: how long a campaign is planned over, how long a search may run,
 * how many plans a trade carries. They are a **policy**, not a fact — the game's own numbers live in
 * `src/data/`, and the player's own live in the profile — so they are gathered here, in one file, where
 * changing how the app behaves does not mean hunting for a constant in the middle of a schema.
 *
 * (Owner, 2026-09-15: "number of marches could be a config in our config files so we can easily set it.
 * Maybe later an advanced options in a menu in the UI." As of S-56 there is no field on the card for the
 * horizon or the silver either, so this file *is* the menu: the reading of a value that looks like a
 * decision starts here.)
 */

/**
 * The owner's rating rates (S-135), one object: `CAMPAIGN.markerRates` below is this, and `CAMPAIGN.putBack`
 * hands the same object to the put-back, so the two can never read different numbers. The reading of each is
 * documented at `markerRates`.
 */
const MARKER_RATES = { silver: 5, gold: 5, hired: 5, dragonCoins: 8, seconds: 40 } as const;

export const CAMPAIGN = {
  /**
   * Marches a plan is planned over — the horizon the plan method answers at. Four is the owner's own
   * cadence: an epic event every three days, about three or four marches each.
   *
   * The plan's own search has no opinion about the future. Left to itself it answers with the campaign that
   * maximises total damage, which on a real account is 66 marches and 313 days of training
   * (`tools/theorycraft/out/73-plan-horizon.md`) — a figure to read, not a plan to march. The horizon is
   * the *dominant* lever of the answer, which is why it is a number to change here rather than a field to
   * retype, and why it is worth the measurement below.
   *
   * **Why four** (owner, 2026-09-15; experiments 82–85, `out/85-horizon-merc-cost.md`). The horizon buys
   * the hired stock endurance and pays for it with damage: a fielded stack loses `ceil(n/10)` for good, so
   * a longer plan can field less of every type. On the owner's account, a march at each horizon:
   *
   *   | horizon | hired a march | burned a march | damage a march | damage a silver |
   *   |---|---|---|---|---|
   *   | 3 | 227 | 24 | 5,983,998 | 3.63 |
   *   | **4** | 205 | **21** | **6,826,445** | 3.02 |
   *   | 10 | 135 | 14 | 4,638,724 | 2.72 |
   *
   * Four **burns fewer mercenaries than three and does 14 % more damage a march** — it is the peak damage
   * of all ten horizons, and the only one the owner's cadence reaches. Ten (the old default) gave up a
   * third of the damage for endurance nobody was using. Three keeps the best *silver* rate (3.63 against
   * 3.02); four is the better trade when the hired stock is the resource that does not come back.
   */
  marches: 4,
  /**
   * **S-58 — the two candidate fixes for "the plan drops a whole hired type"**, each behind its own flag so
   * they can be measured against each other before either ships (owner, 2026-09-15: *"implement both behind
   * feature flags and lets compare them after with an experiment for each"*).
   *
   * - `tokenFloor` — fix A: the thrift end of the plan's grid samples **one chunk** of every hired type
   *   instead of none of it (`engine/plan.ts`). A plan may still be thrifty; it cannot be thrifty by
   *   fielding none of a type the account holds.
   * - `refuseDroppedTypes` — fix B: the grid keeps its zero samples and the frontier **band** refuses to
   *   offer a plan that fields none of a stocked type, counting them in `leftOut` like its other refusals.
   *
   * **A and B are on.** A alone on 2026-09-17 (*"A alone"*, from the cross review `tools/theorycraft/out/91`);
   * B joined it on 2026-09-18 (*"mercs still are being left out, which I find odd — I prefer to have multiple
   * stacks of mercs, it seems to work best"*): the bar never offers a plan that fields none of a hired type
   * the account holds. From the cross review:
   * on his export at horizon 4, A moves the sweet spot from 5 333 606 to **5 518 119** damage a march for
   * 2 331 500 silver at the same 17 burned, and the thrift end fields 10 legionaries instead of none; B only
   * hides the legionary-free plan, and with A on it has nothing left to hide.
   *
   * - `burnSaver` — W10 (`docs/plans/the-stops-the-bar-offers.md`, 2026-09-23): the bar also offers the
   *   band's fewest-burn plan (`CampaignInput.burnSaver`), everywhere, and leaves it to the fold below.
   * - `foldTo` — the fold (owner, 2026-09-23: *"ok allow 5 stops"*): the bar re-chosen as a whole, over the
   *   stops and the band, to at most five stops that keep its order, the sweet spot and a real low-silver
   *   stop, losing as little as possible of the ten readings. Experiment 149, against the guard of 54c7e3d:
   *   no benchmark army worse on any reading, no criterion broken, and TotalStack's rows no stop fits
   *   17 → 13 (47 dominated either way).
   * - `bandTroopStacks` — the troop wall (owner, 2026-09-23: *"yes allow the troop wall"*): a plan the bar offers
   *   may stand on a single troop stack, every hired stack sheltered under it. Experiments 151, 152 and 154: 2 of
   *   17 use cases put a wall on the bar (3 of 61 stops) — the live camp of 2026-09-18, most damage 15,306,859 →
   *   30,986,506, and the localStorage camp of 2026-09-19, 13,842,678 → 23,589,127 — and nothing else moves.
   * - `retype` — the rated re-typing (W11 §3, `docs/plans/the-rated-retyping.md`): every march of every stop has
   *   its troop types re-chosen by the owner's rating (`markerRates`, handed over as `putBack.rates`), hired
   *   stacks and damage held, before the fold. Experiment 160 measures it on the engine's own bar.
   * - `tierCandidate` — tier order as a candidate of the re-typing (W13 §2 step 1, `docs/plans/every-ordering.md`):
   *   `retypeMarch` also tries the march's own types in S-22's kill order over its own slots and seeds its climb
   *   from three starts (as it is, tier order, the ranking's order), then offers the kept march its own tier order
   *   on its own slots. Experiment 169, `budgetMs` off, against HEAD: 8 stops better / 53 equal / 0 worse, no
   *   reading worse, TotalStack at matched spend 70/13 unchanged, every criterion held; the owner's permanent test
   *   (no march beaten by its own tier order) 19 pass / 3 fail → 22 / 0. **Off** until the owner registers the one
   *   pin it moves: the 7 000 export's all-in, 24,936,555 → 24,945,884 damage for 12,715,900 → 12,717,200 silver
   *   (rated +0.03; `tests/engine/plan.test.ts`, "the all-in is the campaign it was").
   * - `tierSeed` — tier order as a seed of the rung order (W13 §2 step 2): the swap climb that learns which type
   *   takes which rung also climbs from S-22's tier order and keeps the better climb by damage. Experiment 170,
   *   `tools/theorycraft/out/170-a-tier-seed-for-the-rung-order.md`, `budgetMs` off, against HEAD: of 440 rung
   *   orders learned, 166 had tier order as the ranking's already, and the tier climb ended above the ranking's
   *   on 0, level on 265, below on 9 — so the bar is unchanged (0 / 61 / 0, no reading moves, TotalStack 70/13,
   *   the permanent test 22 / 0) for 14 771 extra ladders battled. **Off**: it finds nothing to improve.
   */
  planFixes: {
    tokenFloor: true,
    refuseDroppedTypes: true,
    sizerShape: true,
    burnSaver: 'silver' as const,
    foldTo: 5,
    bandTroopStacks: 1,
    retype: 'rated' as const,
    tierCandidate: true,
    tierSeed: false,
    /**
     * **The thrifty stop** (owner, 2026-10-14; `CampaignInput.fifthStop`, `engine/thriftyStop.ts`; experiments 232–238,
     * `tools/theorycraft/thrifty-stop.ts`): one more stop on the bar, read off the finished bar. Delete the entry and the
     * bar is what it was; the numbers below are the whole rule.
     *
     * The rule infers the march the owner first asked for — one that beats the sweet spot on every cost and every ratio
     * while taking a bit more burn (his 10-13 account: 9,471,089 against 10,002,509, burn 4 against 3, silver −11 %,
     * gold −45 %, coins −46 %, queue −31 %, damage a silver ×1.06, a merc ×1.78, a gold ×1.72). A row the bar did not
     * offer qualifies when its queue is **strictly shorter** than the sweet spot's, its silver no higher, its gold and
     * coins no more than `goldTolerance` above, its damage a silver and a merc at least `silverFloor` / `mercFloor`
     * times the sweet spot's, its burn **at most the next stop up's**, and its damage at least `damageFloor` of the sweet
     * spot's. Of those, the most damage.
     *
     * - `damageFloor` — **0.8**: the stop may give up a fifth of the sweet spot's damage and no more (owner: *"80 %, and
     *   make it configurable by the dev in config.ts"*). Without a floor the rule picked a row 45 % under the sweet spot
     *   on the TotalStack profile and 22 % on the 2026-09-18 live account; at 80 % both go (that live row is 22.1 % under,
     *   so a dev who wants it lowers this to 0.75). Measured on the 19 benchmark armies, experiment 238: 4 get a stop
     *   (tiers 3–7, the 4 000 case, the 7 000 export, the evening account), 5 with the owner's 10-13 account.
     * - `goldTolerance` — **0**: gold and dragon coins may not rise (a share: `0.2` lets them rise 20 %). Gold is the
     *   lesser criterion for the owner (*"our bread and butter will always be monsters"*). Raising it to 1.0 added no army
     *   at the 80 % floor in experiment 238, so it is a safety margin and not a lever today.
     * - `silverFloor`, `mercFloor` — **1**: damage a silver and damage a merc may not fall below the sweet spot's. Never
     *   rank on one ratio: the first draft bought damage with mercenaries (dmg/merc ×0.6–0.94) and the owner refused it.
     * - `dropTypes` — **3**, `trims` — **2** (owner's 10-14 march, experiment 239): the pool also holds the marches
     *   with up to three troop types taken out — the sizer's sheltered maximum over the rest — and each with its
     *   capped mercenaries trimmed one and two chunks under that maximum. His 10-14 account: SW1 and ARC1 out, 40
     *   hunters, 9,858,253 against the sweet spot's 9,778,542 for −5.5 % silver, −33 % gold, −30 % coins, −19 %
     *   queue and one more chunk of burn. `0` turns the family off and the pool is the band, as first shipped.
     *
     * The burn may now reach the next stop up's (owner, 2026-10-14: *"below or equal more mercs"*); it was strictly
     * below it.
     */
    fifthStop: { damageFloor: 0.8, goldTolerance: 0, silverFloor: 1, mercFloor: 1, dropTypes: 3, trims: 2 },
    /**
     * **The rated stops** (owner, 2026-10-16; `CampaignInput.ratedStops`, `docs/plans/the-rated-stops.md`, experiment
     * 241): each stop but the all-in may take the march of its pool that the owner's rating (`markerRates`) puts above
     * it, when the march passes the bar's gates (names, order, no outright beating, S-58 B, none of the ten readings
     * lost) and trains no longer than the stop (owner, 2026-10-16, on training time). Delete the entry and the bar is
     * what it was.
     *
     * - `rule` — **'one-chunk'**: the stop's burn, one chunk under it or one over (`'same-burn'`: not over).
     * - `minRating` — **5**: the march rates more than 5 above the stop. At 0–2 every arm moved a stop to a worse one.
     * - `typesOut` — **true**: the pool is the band plus the thrifty stop's types-out family (needs `fifthStop`).
     * - `damageFloor` — **0.95**: the march keeps 95 % of the stop's damage at least. Without it the owner's 10-13 sweet
     *   spot traded a quarter of its damage for half the queue (owner: *"doesn't sound good"*).
     * - `thriftyReads` — **'before'**: the thrifty stop reads the sweet spot as it was before this pass; read after,
     *   the owner's 10-14 thrifty march (9,858,253) left the bar.
     *
     * The march is taken re-typed, as every stop is. Measured on 21 armies (241 step 2): 2 stops better, 0 worse, 0
     * readings lost — the owner's 10-14 sweet spot −4.4 % damage for −15 % silver, −36 % gold, −37 % coins, −33 %
     * queue (17 d 0 h → 11 d 8 h a march); the 2026-09-18 live camp's silver saver +23.5 % damage, −66 % queue.
     */
    ratedStops: {
      rule: 'one-chunk' as const,
      minRating: 5,
      typesOut: true,
      damageFloor: 0.95,
      thriftyReads: 'before' as const,
    },
  },
  /**
   * **The last strike** (`engine/lastStrike.ts`, investigation 0028): every stop's marches re-arranged so that more
   * stacks strike in the round they die, for no more of any cost. `tries` is work a march, never a clock, so every
   * device finds the same march; twice as many finds 3 to 6 % more (experiment 398). `0` turns it off.
   */
  lastStrike: {
    tries: 100_000,
    /**
     * The "Max damage" stop, searched only when its button is pressed: tries a march, on how many seeds side by
     * side. Seeds are worth more than tries, and starting from a second stop as well adds nothing (experiment 401).
     * `previewTries` is the short search behind the figure on the button (experiment 405); its march stays a
     * candidate, so the press gives at least that.
     */
    maxDamage: { tries: 800_000, seeds: 4, previewTries: 200_000 },
  },
  /**
   * **The bar** is three stops along the hired units a march burns for good — the thriftiest rung the band
   * keeps, the sweet spot in the middle of the rungs nothing beats on both ratios, and the most damage —
   * with the two efficiencies said on the stops that have them (`PlanRow.bestFor`). Owner, 2026-09-17: the
   * slider is *"about balancing between burning silver efficiently, which is constrained, and burning mercs
   * efficiently, which is constrained as well"*, *"keep 3 spot on the slider each time"*, and a stop that is
   * another to 0.2 % *"is inefficient and causes frustration"*. The silver axis and the near-stop merge that
   * were measured against it (`tools/theorycraft/out/91`, `92`) were retired with the review of 2026-09-18:
   * nothing here is left to set.
   */
  /**
   * **What a put-back is worth**, in the owner's own exchange rates (2026-09-18: *"generation sometimes skips
   * low-level stacks and misses some damage that seems cheap … troops of higher tier are longer to train …
   * add a pass to consider again lower level troops if the cost for them (silver, silver/damage, total
   * damage) is not too high and we get a nice reduction in training time"*).
   *
   * The plan's own shapes cannot find these marches: a ladder is built over a **prefix** of the damage-per-HP
   * ranking, so a low tier never enters one, and the sizer's shapes are sized over **every** type at once. The
   * family "the march's types plus one more" is the one nobody scored — and it is where the cheap damage is.
   * The pass that scores it (`putBackOn`, `engine/plan.ts`) and the March edit's resize dial (S-117 change 3)
   * both read this policy:
   *
   * ```
   * score = rate(the march, the put-back, markerRates)      — engine/rating.ts
   *       = (damage change %) + Σ (cost saved %) / (that cost's rate), over silver, gold, hired, coins, queue
   * take the put-back when it recovers faster, scores ≥ 0, and loses at most damageLossCap of the damage
   * ```
   *
   * **The rates are `markerRates` below, not numbers of this entry** (W11 §2.3; owner, 2026-09-23: *"use
   * markerRates for put-back too"*). `rates` is that same object, handed over by reference so every caller
   * that passes `CAMPAIGN.putBack` passes the owner's one rating; the only figure this entry owns is the cap.
   * So the queue weighs **40** here where it weighed 10, and gold, the hired burn and dragon coins are counted
   * where they were not. What that moved is measured, army by army, in
   * `tools/theorycraft/out/161-the-put-back-rated.md`.
   *
   * **The guard** (`guard: true`, measured in 161 §A2): the rating alone took two put-backs that left their
   * stop beaten by another stop of the bar — the hunter ×83 army's `all-in`, which S-94 then dropped (most
   * damage −0.50 %, TotalStack dominated 5 → 4), and the "more mercs" of his camp at 5 100, which the sweet
   * spot then beat. With the guard such a put-back gives way to the best-rated one that leaves the stop
   * unbeaten, or to none: over the 17 benchmark armies 1 decision differs from the retired score (the 7 000
   * export's `all-in`, Rider II for Spearman II, rated +0.094 at −0.24 % damage), 0 stops rate worse,
   * TotalStack stays 47 / 13 and no bar criterion breaks.
   *
   * **Recovering faster is a condition and not a number**, which is why it has no rate of its own. The owner
   * asked for a pass over the low tiers *"if the cost for them … is not too high and we get a nice reduction
   * in training time"*: the queue is what the pass is for, and a march that sits longer in the barracks is not
   * a put-back however hard it hits. The score cannot say that on its own — a large enough damage gain
   * outvotes any rise — so the engine tests it separately (`putBackOn`, `engine/plan.ts`).
   *
   * **Three is the owner's cap** (2026-09-18, *"2 % damage is okay if there's a reduction in time and a bit of
   * silver; 3 % for a lot of silver and training time"*): where he stops trading at all, whatever the saving.
   *
   * **History — the retired 5 / 10 score** (2026-09-18 → 2026-09-23). Until W11 the entry carried its own two
   * rates, `silverPerDamage: 5` and `timePerDamage: 10`, fixed by the same two anchors (5 % of silver and 10 %
   * of queue come to the 2 % of damage of the first, 10 % and 10 % to the 3 % of the second) and calibrated
   * against experiment 103 (`tools/theorycraft/out/103-put-back-time.md`): on his live army the steady max
   * with Archer I put back scored 10.2 (+2.7 % damage, 18.2 % of the silver and 38.3 % of the queue saved),
   * and three of the twelve put-backs measured that day were refused. S-135's `markerRates` kept silver at 5
   * and moved the queue to 40 (*"training time almost never unless entirely free"*); the put-back now reads
   * those. The retired score survives only as `PutBackPolicy.retiredScore`, a diagnostic experiment 161 sets.
   */
  putBack: { rates: MARKER_RATES, damageLossCap: 3, guard: true },
  /**
   * **What a percent of each cost is worth against a percent of damage** (S-135, 2026-09-22) — the rates the
   * rating uses to choose between two marches that **dominance cannot separate**, and nothing else.
   *
   * They are policy, not fact, which is why they are here rather than inside an engine. Silver stays at the
   * **5** the put-back's anchors of 2026-09-18 set; the queue was 10 there and is **40** here. The other three are his of 2026-09-22, asked for in the same
   * form: *"silver/gold/merc seems almost same … dragon coins a bit less important, training time almost
   * never unless entirely free."*
   *
   * Read a number as *"this many percent of this cost equals one percent of damage"*, so **larger means less
   * important**. Silver, gold and the hired burn sit together at 5; dragon coins are a step behind; the
   * training queue is the thing he will trade away almost without limit.
   *
   * **Damage is the worst opening, never the average** (S-134). The rates were given against reliable
   * damage, and applying them to the coin-flip midpoint would be a different bargain than the one he struck.
   *
   * **The rates alone are not the rule.** He also fixed *when* a cost difference counts at all: *"sometimes
   * gold is low (if only reviving mercs per ex) so a 30 % drop on a 100 gold coins is meaningless to me as I
   * have around 170k … but a 10 % drop on an 8k revival is."* A percentage of a trivial bill is noise, and
   * **170 000 is explicitly not a constant to write down** (*"other players might vary so not to be used as
   * a literal figure in calculations"*). The significance therefore comes from the **spread of that cost
   * across the marches being rated** — where every candidate pays about the same gold, the gold axis
   * carries no weight however large its percentages look — which needs no figure from the player and no
   * magic number here.
   */
  markerRates: MARKER_RATES,
  /**
   * **The Talents tree recap** (B-27): a talent family shows when its summed ranks (bought plus planned) over its
   * summed max ranks reach `minCompletion`; the `minRows` largest bonuses always show, so the list is never empty.
   */
  talentRecap: { minCompletion: 0.25, minRows: 4 },
  /**
   * **The leadership shapes the talent analysis prices** (B-24; owner, 2026-11-20: *"just do two settings"*,
   * *"100 80"*): the army sized with the leadership pool at each of these percentages, and the mean of the
   * gains. 80 is below the 90 % floor of `editFills` — under it mercenaries start to go and the damage bends —
   * so the chart names each shape instead of hiding the bend.
   */
  talentFills: [100, 80],
  /**
   * **How Analyze all reads the list when the player has not chosen** (experiment 365): `current` is the plain list;
   * `march`, `balanced` and `steady` are the steadier ones (`RANKING_PLANS`). Left at `current` until the owner picks.
   */
  talentRanking: 'current' as 'current' | 'march' | 'balanced' | 'steady',
  /**
   * **The fills of the leadership pool a March edit re-sizes at** (S-117; owner, 2026-09-20: *"I'm not that
   * sure any more that when removing or adding a troop … we should not compute again the best possible
   * outcome, checking if less leadership buys us something"*).
   *
   * Every march the app offers fills the leadership pool to its last point. Experiment 119 asked whether a
   * smaller fill was worth offering on a **generated stop** and answered no — 12 stops × 10 fills, **0**
   * marches with at least the stop's damage for no more silver and no more burn — and S-115 was retired on
   * it. After an **edit** the question is a different one: the type set is not the stop's, the troop floor
   * has moved and the kill order with it. Measured there (experiment 124 §B,
   * `tools/theorycraft/out/124-what-the-edit-answers-with.md`), 33 edits × 11 fills gave **9 dominations** —
   * at least the damage, no more silver, no more hired burnt — and the engine takes **only** those, so this
   * list can add damage or take away cost and can never trade one for the other.
   *
   * **Why these six.** Every domination measured sits at 98, 96, 94, 92 or 90 % of the pool, and none was
   * ever found below 90 — under the crossover the fill starts taking mercenaries with it (investigation
   * 0023's `(stock × hpPerUnit) / troopFloor`) and the damage falls off a cliff the dominance test refuses
   * anyway. Sampling the five that pay and stopping is the whole of the list; each one costs about
   * **0.25 ms** (§D), so the press stays a press.
   *
   * There is deliberately **no control on screen** for this. A win needs no control: the player is not being
   * asked to trade anything. The fills that merely *trade* — 25 of the 363 pass `putBack`'s own rates above —
   * are **not** taken, because the plan applies those rates at Generate time where the owner registered
   * them, and a trade swapped into a march the player is holding is a different promise.
   */
  editFills: [98, 96, 94, 92, 90],
  /**
   * **Whether the battle summary draws the raise selector** (owner, 2026-10-13: *"hide the selector for as is
   * tight and tight old. keep it as a config entry so I can enable it back"*). `false` is the shipped value:
   * the control (`MarchRaiseControl`) is not drawn, and the March stands on `Tight` (`DEFAULT_RAISE`) with
   * nothing on screen to move it — the two comparison positions (`As is`, and `Tight (old)`, the damage-ranked
   * Tight of 2026-10-07) go with it.
   *
   * **It draws the control and nothing else.** The bar's tables are still priced with `OFFERED_POSITIONS`
   * (`sections/march/positions.ts`), which is untouched, so a Generate still prices `Tight (old)` beside
   * `Tight` — and that second search a stop is on the Generate's own clock (`priceBar` is awaited before the
   * March is drawn, `generate.ts`). Experiment 229 measures what dropping it would save; doing so also moves
   * `tests/golden/advisor.json`, so it is the owner's call and not a worker's.
   */
  raiseControl: false,
  /**
   * **How thin a shelter the March warns about** (S-141; owner, 2026-09-24: *"bank the margin in the backlog
   * for now. Let's perhaps add a faint warning ? at least if it at 0.01%"*), as a fraction of the lowest troop
   * stack's total HP.
   *
   * The engine's enemy always wipes our highest-HP living stack, so a hired stack is **sheltered** while its
   * total HP is below the lowest troop stack's. A near-tie is a promise the game may not keep: a rounding or a
   * stray bonus it counts and we do not, and the hired stack goes first. At HEAD 63 of the bar's 135 marches
   * shelter within 2 % (the narrowest 0.01 %; experiment 173, `tools/theorycraft/out/173-a-shelter-margin.md`),
   * and 2 % is the margin the owner judged fair there. The engine does not keep that margin yet — it cost the
   * live camp's sweet spot 23 % — so the March **says** it instead: a faint line under the army whenever the
   * largest hired stack is within this fraction of the troop floor (`sections/march/shelter.ts`).
   */
  shelterWarning: 0.02,
  /**
   * **When the advisor prints a change of training time** (W17 C4, Phase 04b; owner, 2026-10-08: beside its
   * damage, each upgrade shows what it adds to the march's bill, *"silver, gold, and the training time only
   * when it is outstanding"*). Silver and gold are printed whenever they move by a figure the card can show;
   * the queue only when its change is larger than `share` of the current march's queue **and** larger than
   * `seconds`, so ten minutes on a day of training says nothing (design rule 15: nothing without value).
   *
   * Ten percent and an hour are the defaults the phase took, held until the owner judges them on measured
   * figures. Display only: no rating, ranking or plan reads them (`outstandingSeconds`, `engine/advisor.ts`).
   */
  outstandingTraining: { share: 0.1, seconds: 3_600 },
  /**
   * **The advisor's other questions** (W17 step D, `docs/plans/advisor-step-d.md`). Held until the owner judges
   * them on measured figures; work counts and thresholds, never durations.
   *
   * - `flattenBelow` — a sweep's curve is flat from the first step whose marginal gain falls under this many
   *   gain-percent per extra percent of the pool (the owner's "reach a peak").
   * - `dominanceSteps` — the rises of a pool swept, in percent of the current pool.
   * - `mercSteps` — the rises of the merc stock, in percent of each cap.
   * - `horizons` — the campaign lengths probed through the request; `marches` above is read only as the baseline.
   * - `silverShare` — the plus and minus of the silver probe, as a share of the baseline's silver bill.
   */
  advisorSweep: {
    flattenBelow: 0.05,
    dominanceSteps: [2, 4, 8, 16, 32],
    mercSteps: [10, 25, 50],
    horizons: [3, 4, 5],
    silverShare: 0.1,
  },
  /**
   * **Pushing a default upgrade harder** (owner, 2026-11-01): after the default pass, the `top` upgrades that gain
   * most are read again at each of `steps` — points on a health or strength line, percent of a housing pool.
   * 20 is the most the owner counts as a serious commitment at any one time. Work counts, never durations: the
   * follow-up is one pass of `top × steps.length` probes and one baseline.
   */
  advisorPush: { top: 5, steps: [5, 10, 20] as readonly number[] },
  /**
   * **The advisor's screen** (owner, 2026-10-11, `docs/plans/screen-then-tight.md`, experiment 202): every probe
   * is first read As is, and only the probes that gain the most are read again by Tight. A probe goes on when it
   * is among the `top` best by its best stop or gains at least `share` of the best probe's gain, and never when
   * it gains nothing. Counts of probes and a share, never a duration. **`null` (off) reads every probe by Tight, and
   * is the shipped value**: experiment 202 found the As-is reading drops the best probe on 3 of 20 armies, so
   * turning it on is the owner's call (`docs/plans/screen-then-tight.md` §4); `{ top: 5, share: 0.25 }` is the
   * rule to try.
   */
  advisorScreen: null as { top: number; share: number } | null,
  /**
   * How many screened lineups the captain advice plans in full besides the current lineup (W17 C5a, a work count and
   * never a duration). 8 is the plan's first figure (`docs/plans/progression-advisor.md` §4 C5), kept by
   * experiment 193: with the re-priced screen's shortlist, 8 finds the best lineup on 32 of 35 stops and loses 0.3 %
   * of the rating, 3 loses 4.4 %. A **cap**: the pool is now the lineups of the march's own size (C5c), so a
   * one- or two-captain march has fewer candidates and the shortlist is simply all of them.
   */
  captainConfirm: 8,
  /**
   * Whether the captain advice also weighs captains the account does not own yet, an entry at level 0 (owner,
   * 2026-10-21: only captains at level 1 and above for now, the option kept to add them later). Off: lineups,
   * upgrades and the profiling run's captain phase read owned captains only.
   */
  captainsIncludeUnowned: false,
  /**
   * How many of the lineups fielding a benched captain the upgrade pass plans in full (W17 C5b, a work count). A
   * captain in the lead lineup is tried in that lineup alone, so this only bounds the captains outside it. Two is the
   * phase's first figure, not yet measured: the screen's top-1 is the best lineup on 20 of 35 stops and its top-8
   * on 32 (experiment 193), and an upgrade has far fewer lineups to choose among (of the lineup's own size, C5c).
   */
  captainUpgradeConfirm: 2,
  /**
   * The upgrade worth list (`docs/plans/captain-upgrade-worth.md`): the level steps probed, each clamped to
   * `captainMaxLevel`; the levels between are inferred from the per-level bonus.
   */
  captainLevelProbes: [5, 10, 15] as readonly number[],
  /** The highest level a captain reaches. Not in the game data: the editor allows 999, a probe stops here. */
  captainMaxLevel: 100,
  /** How many upgrades of the worth list's tier 1 are regenerated in full (tier 2), the best first. */
  captainWorthTop: 8,
  /** The hero champion (`docs/plans/the-hero-champion.md`, experiments 260-262). */
  heroChampion: {
    /** Champion and challenger closer than this on the average lead (rating points) read as "no clear margin". */
    marginFloor: 0.5,
    /** Tiers on the average lead: S within `s` of the field's best, A within `a`, B below (rating points). */
    tiers: { s: 3, a: 10 },
    /** Levels between two grid points; the champion's and the challenger's curves are sharpened to `sharpStep`. */
    levelStep: 25,
    sharpStep: 10,
    /** Housing shifts of the three plans a valley is read on (experiment 262: noise median 5.5, mean of three cuts it by 1.7). */
    valleyJitters: [-0.01, 0, 0.01],
    /** The trios as they stand whose members' ladders are read. */
    trioLadders: 3,
  },
  /**
   * **The hero report** (`docs/plans/hero-report.md`, owner, 2026-10-22). Shares of a figure and counts, never a duration.
   *
   * - `bannerMax` — actions in the verdict banner; the last is dropped when it gains under `bannerMarginal` of the first.
   * - `bothShare` — a hero's level and star both pay when the smaller action is at least this share of the larger.
   * - `holdGain` — a hero holds when no action gains this many rating units; `holdShare` — with a cost typed, when its
   *   best action is under this share of the best of its unit.
   * - `mattersShare` — a hero matters when its solo or trio score is at least this share of the best on that scale.
   * - `situations` — **pending validation (owner, 2026-10-22): an experiment, a situation that never flips a verdict is
   *   removed.** `monsterShift` squads of the enemy formation move toward the categories of the army's monsters;
   *   `mercsAllowance` scales the mercenary stock; `otherMercs` re-plans with the mercenary types the owner did not select added, each held as many as his largest stock.
   */
  heroReport: {
    bannerMax: 3,
    bannerMarginal: 0.25,
    bothShare: 0.5,
    /** Trios listed beside the best: within this share of its gain, at most `outlierMax` of them. */
    outlierShare: 0.85,
    outlierMax: 4,
    /** Trios planned in full, best re-priced reading first (experiment 193: 0.3 % of the rating lost at 8, 4.4 % at 3). */
    trioConfirm: 8,
    holdGain: 1,
    /**
     * A star count whose net rating over the bar (best reading per stop, planned in full) is below minus this is named
     * as worsening the trade, rating units. Experiment 249: 7 of 200 upgrades below −1, 3 below −2; a single stop is
     * no signal, it swings by 5 or more on the re-plan's own noise.
     */
    tradeWarn: 1,
    /**
     * Upgrades planned in full after the re-priced reading, best score first (experiment 249: the re-priced reading
     * alone ranks the re-plan's top three first on 58 % of solo and 33 % of trio reads, and cries a worse trade on
     * every third upgrade the re-plan finds fine).
     */
    confirm: 120,
    holdShare: 0.1,
    mattersShare: 0.05,
    situations: { monsterShift: 1, mercsAllowance: 1.25, otherMercs: true },
    /**
     * **How hard a captain is to own**, 0 (easiest) to 10; equal numbers form a tier (the "worth getting" block). A
     * first draft proposed from the captain table, **for the owner to correct**: the game data holds no rarity, so the
     * draft ranks the bonus a captain gives at the top star (`captains.json`: 0 for those the table does not fill yet,
     * left at `defaultDifficulty`).
     */
    difficulty: {
      sofia: 2,
      'xi-guiying': 2,
      brann: 3,
      logos: 3,
      aydae: 4,
      bernard: 4,
      brunhild: 4,
      cleopatra: 4,
      ingrid: 4,
      lucius: 4,
      'ramses-ii': 4,
      'ye-ho-sung': 4,
      amanitore: 5,
      alexander: 6,
      leonidas: 6,
      minamoto: 6,
      'wu-zetian': 6,
      heimdall: 7,
      beowulf: 8,
      hercules: 8,
      skadi: 9,
    } as Readonly<Record<string, number>>,
    defaultDifficulty: 5,
  },
  /**
   * Wall-clock budgets, in milliseconds: how long a search may run before it answers with the best it has
   * found. They are caps and not durations — the engine stops when it has finished — so raising one buys a
   * better answer on a slow device and never a different kind of one.
   */
  budgets: {
    /** One march: the sizing, or the priority search behind it. */
    search: 8_000,
    /**
     * The S-55 plan: far more candidates than a single-march search, so a longer cap — and still a bounded
     * one.
     *
     * **40 s since 2026-09-22 (S-119), raised from 25 s at the owner's word** (*"raise budget"*).
     *
     * **No account this repo measures reaches it any more** (corrected 2026-10-08, W17 A0). Until the kernel
     * port, experiment 129 found the 20 000-dominance camp (monster tiers 3–7, twenty uncapped types)
     * budget-bound at every cap: 25 846–28 009 ms at 25 s, 40 843–40 934 ms at 40 s. On the kernel, with the
     * search bounded by counts (`PLAN_LIMITS`), it runs to the end of its limits in **1,865 ms** (experiment
     * 187, `climbRounds` 32, `tools/theorycraft/out/187-climb-rounds-and-dominance.md`). The cap is now only
     * a guard for a slow device, and a plan it cuts says so (`CampaignPlan.budgetBound`).
     *
     * **It costs an ordinary account nothing, and that is measured rather than argued.** The slowest of the
     * seventeen benchmark armies is the **900**-dominance camp at 8 598–8 750 ms, and every army he actually
     * plays is under 4 200 ms (`benchmark-latest.json`, `planMs`). Raising the ceiling moves no wait a
     * player will meet.
     */
    plan: 40_000,
    /**
     * **The advisor's whole extra pass** (W17, `docs/plans/progression-advisor.md` §1; the owner, 2026-10-03:
     * *"we can go up to 20 s"*, and 2026-10-07: the advisor's alone). Unlike the two above it is never handed
     * to the engine: the pool's jobs plan with no `budgetMs`, so their answers are the same on every device,
     * and this clock only stops the pass and reports each job it did not finish as cut.
     */
    extra: 20_000,
    /**
     * **The hero report's pass** (`docs/plans/hero-report.md`), its own clock: the report plans the top trios and
     * the top upgrades in full, which one lane measured at 25-65 s (experiments 250/251) - under the advisor's 20 s
     * it finished with no upgrade read at all. A guard for a slow device, not a target; the pool's lanes share it.
     */
    heroReport: 150_000,
  },
} as const;

/**
 * How many stars a captain chip draws as icons (owner, 2026-10-02; artifact "Captain Level Badges", proposal
 * G). Up to this count the stars sit after the name as a cluster — one, two in a row, then two rows: 2 over 1,
 * 2 over 2, 2 over 3. Above it the chip writes the count before one star ("6★"), because a third row would not
 * fit under the level badge and three in a row would widen thirty chips for a figure.
 */
export const CAPTAIN_STAR_ICONS_UP_TO = 5;
