# 394 - the best counts for the death and strike orders the search chose: whole units (milp) and fractions (lp).
# python3 -I tools/theorycraft/394-exact-solve.py accounts.json dump.txt
# accounts.json: experiment 393's export. dump.txt: `DUMP=1 node 393-swan-run.mjs ...`. Needs scipy.
import json, re, sys
import numpy as np
from scipy.optimize import milp, LinearConstraint, Bounds

accounts = json.load(open(sys.argv[1]))
armies = {}
for found in re.finditer(r'ALL ([^|]+)\|(.*)', open(sys.argv[2]).read()):
    armies.setdefault(found[1], []).append(json.loads(found[2]))

def fight(rows,N):
    m=len(rows)
    byhp=sorted(range(m),key=lambda i:-rows[i]['n']*rows[i]['hp'])
    att=sorted(range(m),key=lambda p:(-rows[byhp[p]]['n']*rows[byhp[p]]['key'],p))
    hits=[0.0]*m
    for armyFirst in (0,1):
        killed=0; acted=set()
        def strike():
            for p in att:
                if p>=killed and p not in acted: acted.add(p); hits[p]+=.5; return
        if armyFirst: strike()
        while killed<m:
            for k in range(N):
                if killed>=m: break
                killed+=1
                if k<N-1 and killed<m: strike()
            for p in att:
                if p>=killed and p not in acted: hits[p]+=.5
            acted=set()
    return byhp,att,hits

def value(rows,N):
    b,_,h=fight(rows,N)
    return sum(rows[i]['n']*rows[i]['hit']*h[p] for p,i in enumerate(b))


for a in accounts:
    N = a['squads']
    rows_of = lambda army: [dict(u, n=army[u['id']]) for u in a['units'] if army.get(u['id'])]
    best = {0: -1e9, 1: -1e9}
    searched = -1e9
    for army in sorted(armies[a['name']], key=lambda army: -value(rows_of(army), N))[:4]:
        rows = rows_of(army)
        searched = max(searched, value(rows, N))
        m = len(rows)
        byhp, att, hits = fight(rows, N)
        R = [rows[i] for i in byhp]
        A, lo = [], []
        for p in range(m - 1):
            r = [0] * m; r[p] = R[p]['hp']; r[p + 1] = -R[p + 1]['hp']; A.append(r); lo.append(0)
        for x, y in zip(att, att[1:]):
            r = [0] * m; r[x] = R[x]['key']; r[y] = -R[y]['key']; A.append(r); lo.append(1e-6 if x > y else 0)
        hi = [np.inf] * len(A)
        for k in range(3):
            r = [R[p]['cost'] if R[p]['pool'] == k else 0 for p in range(m)]
            if any(r): A.append(r); lo.append(-np.inf); hi.append(a['budget'][k])
        scale = np.array([max(abs(v) for v in r) or 1 for r in A])
        for whole in (0, 1):
            sol = milp(np.array([-R[p]['hit'] * hits[p] for p in range(m)]),
                       constraints=LinearConstraint(np.array(A) / scale[:, None], np.array(lo) / scale, np.array(hi) / scale),
                       integrality=np.full(m, whole),
                       bounds=Bounds(np.ones(m), np.array([min(R[p]['cap'], 1e9) for p in range(m)])),
                       options={'time_limit': 1.0, 'mip_rel_gap': 2e-4})
            if sol.x is not None:
                best[whole] = max(best[whole], -sol.fun)
    pct = lambda v: (v / a['swan'] - 1) * 100
    print(f"{a['name']:20} searched {pct(searched):6.2f} %   whole units {pct(max(best[1], searched)):6.2f} %   fractions {pct(best[0]):6.2f} %", flush=True)
