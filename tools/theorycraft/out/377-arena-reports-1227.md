# 377 — Prime Arena reports of 2026-12-26/27, replayed

Four reports, eight rounds, 372 logged hits. With the report's own listed bonuses PLUS the dragon (Army strength/health and the
against-players lines of level and grade, which the lists leave out) PLUS the equipment trait lines ("Strength of X units against
Y units", also left out of the lists), the engine's round rules reproduce every hit unit for unit (striker, target, kills) and
both survivor shares, given the turns that rolled double damage. Non-crit damage matches to 1 point. No rule change is needed;
what the engine lacks is an input: the trait lines are not read from the game data (scripts/data-fetch.ts drops TRAIT_BONUS).

## report 1, dragon left out, trait matchups left out
- round 1: 0/35 steps agree; shares game A 23% D 0%, engine A 35% D 0%
  - first difference at 1: game A Archer IV 15982 -> Many-Armed Guardian (1331>1073); engine A Archer IV -> Many-Armed Guardian kills 286
- round 2: 1/59 steps agree; shares game A 3% D 0%, engine A 13% D 0%
  - first difference at 2: game A Rider IV 8514 -> Many-Armed Guardian (1331>1123); engine A Rider IV -> Many-Armed Guardian kills 225
## report 1, dragon counted, trait matchups left out
- round 1: 35/35 steps agree; shares game A 23% D 0%, engine A 23% D 0%
- round 2: 59/59 steps agree; shares game A 3% D 0%, engine A 3% D 0%
## report 1, dragon counted, trait matchups counted
- round 1: 35/35 steps agree; shares game A 23% D 0%, engine A 23% D 0%
- round 2: 59/59 steps agree; shares game A 3% D 0%, engine A 3% D 0%
## report 2, dragon left out, trait matchups left out
- round 1: 1/32 steps agree; shares game A 22% D 0%, engine A 28% D 0%
  - first difference at 2: game D Spearman IV 15821 -> Rider IV (14246>7854); engine D Spearman IV -> Rider IV kills 7056
- round 2: 0/44 steps agree; shares game A 0% D 3%, engine A 0% D 6%
  - first difference at 1: game D Spearman IV 15821 -> Rider IV (14246>7854); engine D Spearman IV -> Rider IV kills 7056
## report 2, dragon counted, trait matchups left out
- round 1: 32/32 steps agree; shares game A 22% D 0%, engine A 22% D 0%
- round 2: 44/44 steps agree; shares game A 0% D 3%, engine A 0% D 3%
## report 2, dragon counted, trait matchups counted
- round 1: 32/32 steps agree; shares game A 22% D 0%, engine A 22% D 0%
- round 2: 44/44 steps agree; shares game A 0% D 3%, engine A 0% D 3%
## report 3, dragon left out, trait matchups left out
- round 1: 1/54 steps agree; shares game A 4% D 0%, engine A 18% D 0%
  - first difference at 2: game D Archer IV 15668 -> Many-Armed Guardian (1340>1040); engine D Archer IV -> Many-Armed Guardian kills 334
- round 2: 0/61 steps agree; shares game A 0% D 4%, engine A 0% D 23%
  - first difference at 1: game D Archer IV 15668 -> Many-Armed Guardian (1340>1040); engine D Archer IV -> Many-Armed Guardian kills 334
## report 3, dragon counted, trait matchups left out
- round 1: 54/54 steps agree; shares game A 4% D 0%, engine A 4% D 0%
- round 2: 61/61 steps agree; shares game A 0% D 4%, engine A 0% D 4%
## report 3, dragon counted, trait matchups counted
- round 1: 54/54 steps agree; shares game A 4% D 0%, engine A 4% D 0%
- round 2: 61/61 steps agree; shares game A 0% D 4%, engine A 0% D 4%
## report 4, dragon left out, trait matchups left out
- round 1: 1/45 steps agree; shares game A 0% D 19%, engine A 0% D 11%
  - first difference at 2: game D Swordsman IV 16066 -> Rider IV (15037>5588); engine D Swordsman IV -> Rider IV kills 9659
- round 2: 0/44 steps agree; shares game A 0% D 31%, engine A 0% D 23%
  - first difference at 1: game D Swordsman IV 16066 -> Rider IV (15037>5588); engine D Swordsman IV -> Rider IV kills 9659
## report 4, dragon counted, trait matchups left out
- round 1: 1/45 steps agree; shares game A 0% D 19%, engine A 0% D 18%
  - first difference at 2: game D Swordsman IV 16066 -> Rider IV (15037>5588); engine D Swordsman IV -> Rider IV kills 9082
- round 2: 0/44 steps agree; shares game A 0% D 31%, engine A 0% D 25%
  - first difference at 1: game D Swordsman IV 16066 -> Rider IV (15037>5588); engine D Swordsman IV -> Rider IV kills 9082
## report 4, dragon counted, trait matchups counted
- round 1: 45/45 steps agree; shares game A 0% D 19%, engine A 0% D 19%
- round 2: 44/44 steps agree; shares game A 0% D 31%, engine A 0% D 31%
