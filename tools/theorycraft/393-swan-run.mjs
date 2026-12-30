// 393 — wall-clock race: `node 393-swan-run.mjs <wasm> <accounts.json> <ms> <threads> [seed]`
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

async function load(module) {
  const { exports: k } = await WebAssembly.instantiate(module, {
    env: {
      now: () => performance.now(),
      abort: () => {
        throw new Error('abort');
      },
      seed: () => 1,
    },
  });
  return k;
}

if (!isMainThread) {
  const k = await load(workerData.module);
  parentPort.on('message', ({ account: a, ms, seed, start, params }) => {
    for (const [name, v] of Object.entries(params)) k[name].value = v;
    const f = (ptr, length) => new Float64Array(k.memory.buffer, ptr, length);
    const n = a.units.length;
    a.units.forEach((u, i) => {
      f(k.hpPtr(), 64)[i] = u.hp;
      f(k.keyPtr(), 64)[i] = u.key;
      f(k.hitPtr(), 64)[i] = u.hit;
      f(k.costPtr(), 64)[i] = u.cost;
      f(k.capPtr(), 64)[i] = u.cap;
      new Int32Array(k.memory.buffer, k.poolPtr(), 64)[i] = u.pool;
    });
    f(k.budgetPtr(), 3).set(a.budget);
    if (start) f(k.answerPtr(), 64).set(start);
    const value = k.run(n, a.squads, a.stacks, seed, ms, start ? 1 : 0);
    parentPort.postMessage({
      value,
      tries: k.tries.value,
      counts: Array.from(f(k.answerPtr(), 64).slice(0, n)),
    });
  });
  parentPort.postMessage('ready');
} else {
  const [wasm, file, ms, threads, seed = '1'] = process.argv.slice(2);
  const module = await WebAssembly.compile(readFileSync(wasm));
  const pool = await Promise.all(
    Array.from(
      { length: Number(threads) },
      () =>
        new Promise((done) => {
          const worker = new Worker(new URL(import.meta.url), { workerData: { module } });
          worker.once('message', () => done(worker));
        }),
    ),
  );
  let wins = 0;
  let sum = 0;
  const accounts = JSON.parse(readFileSync(file, 'utf8'));
  // Swan Song's seconds on the benchmark page, in account order; ms = 0 means "a little under theirs".
  const THEIRS = [1.3, 1.5, 2.1, 1.6, 1.6, 1.7, 1.7, 1.6, 1.6, 1.5, 1.4, 1.6, 1.6, 1.4, 1.3];
  let k = 0;
  for (const account of accounts) {
    const theirs = THEIRS[k++];
    const budget = Number(ms) || theirs * 1000 - 70;
    const t0 = performance.now();
    // Epochs: every thread alone first, then everyone carries on from one of the few best so far.
    const epochs = Number(process.env.EPOCHS ?? 1);
    const first = Number(process.env.FIRST ?? 0.5);
    const keep = Number(process.env.KEEP ?? 4);
    const params = JSON.parse(process.env.PARAMS ?? '{}');
    let elite = [];
    let total = 0;
    let last = [];
    const starts = process.env.STARTS
      ? JSON.parse(readFileSync(process.env.STARTS, 'utf8'))[account.name]
      : undefined;
    for (let epoch = 0; epoch < epochs; epoch += 1) {
      const slice =
        epochs === 1 ? budget : epoch === 0 ? budget * first : (budget * (1 - first)) / (epochs - 1);
      const results = await Promise.all(
        pool.map(
          (worker, t) =>
            new Promise((done) => {
              worker.once('message', done);
              // PORTFOLIO: a list of settings dealt round the threads.
              const mix = JSON.parse(process.env.PORTFOLIO ?? '[]');
              worker.postMessage({
                account,
                ms: slice,
                seed: Number(seed) * 1000 + epoch * 100 + t,
                params: mix.length ? { ...params, ...mix[t % mix.length] } : params,
                start: starts
                  ? account.units.map((u) => starts[t % starts.length][u.id] ?? 0)
                  : epoch
                    ? elite[t % elite.length].counts
                    : undefined,
              });
            }),
        ),
      );
      last = results;
      total += results.reduce((s, r) => s + r.tries, 0);
      elite = [...elite, ...results]
        .sort((x, y) => y.value - x.value)
        .filter((r, i, all) => i === 0 || r.value !== all[i - 1].value)
        .slice(0, keep);
    }
    const wall = (performance.now() - t0) / 1000;
    // DUMP: every thread's army, for an outside exact solve; STARTS: resume each thread from one of those.
    if (process.env.DUMP)
      for (const r of last)
        console.log(
          `ALL ${account.name}|${JSON.stringify(Object.fromEntries(account.units.map((u, i) => [u.id, r.counts[i]]).filter(([, v]) => v > 0)))}`,
        );
    const top = elite[0];
    const gain = (top.value / account.swan - 1) * 100;
    const stacks = top.counts.filter((v) => v > 0).length;
    if (gain > 0) wins += 1;
    sum += gain;
    console.log(
      `${account.name.padEnd(20)} ${gain.toFixed(2).padStart(6)} %  stacks ${stacks}/${account.stacks}  ${wall.toFixed(2)} s (swan ${theirs})  ${(total / 1e6).toFixed(1)}M`,
    );
    if (process.env.ARMY)
      console.log(
        `ARMY ${account.name}|${gain}|${JSON.stringify(Object.fromEntries(account.units.map((u, i) => [u.id, top.counts[i]]).filter(([, v]) => v > 0)))}`,
      );
  }
  console.log(`wins ${wins}/${accounts.length} mean ${(sum / accounts.length).toFixed(3)} %`);
  await Promise.all(pool.map((w) => w.terminate()));
}
