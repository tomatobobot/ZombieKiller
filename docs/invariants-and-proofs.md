# Implicit Invariants, Formal Proofs & Counterexamples

This document catalogs all **31 implicit invariants** discovered across `daleyuan-threejs`:
- **13 provably holding invariants (`I01–I13`)** with mathematical proofs
- **15 broken implicit invariants discovered via counterexamples and fixed (`CE01–CE15`)**
- **3 architectural / design-level counterexamples preserved with explicit witnesses (`CE16–CE18`)**

All machine-checkable claims and counterexample witnesses are verified in `tests/invariants-formal.test.js`.

---

## Part A — Provably Holding Invariants (`I01–I13`)

### I01. Slab-Intersection Exactness & Symmetry (`src/core/swept-hit.js`)
**Statement:** For all finite $a_x, a_z, b_x, b_z, x, z \in \mathbb{R}$ and $h_x, h_z \ge 0$, define the segment $P(t) = (a_x + t(b_x - a_x),\, a_z + t(b_z - a_z))$ for $t \in [0, 1]$ and box $B = [x - h_x, x + h_x] \times [z - h_z, z + h_z]$. Then:
1. `sweptHit(ax, az, bx, bz, x, z, hx, hz)` $\iff \exists t \in [0, 1]: P(t) \in B$.
2. `sweptHitTime(...)` $= \inf \{ t \in [0, 1] : P(t) \in B \}$ (with $\inf \emptyset = +\infty$).
3. Reversal symmetry: `sweptHit(A, B, box) === sweptHit(B, A, box)`.

**Proof:**
- Since $P(t) \in B \iff t \in I_x \cap I_z \cap [0, 1]$, where for axis $u \in \{x, z\}$ with $\Delta u = b_u - a_u$:
  - If $\Delta u = 0$, $I_u = [0, 1]$ if $|a_u - u| \le h_u$, else $\emptyset$.
  - If $\Delta u \neq 0$, $I_u = [\min(t_0, t_1), \max(t_0, t_1)]$ with $t_0 = (u - h_u - a_u)/\Delta u$, $t_1 = (u + h_u - a_u)/\Delta u$.
- Intersecting closed intervals $[0, 1] \cap I_x \cap I_z = [\text{enter}, \text{exit}]$ is non-empty iff $\text{enter} \le \text{exit}$, in which case its infimum is $\text{enter} \in [0, 1]$.
- Because `sweptHit` is defined directly as `Number.isFinite(sweptHitTime(...))` (after fixing `CE02`), parity holds identically, and reversing $A \leftrightarrow B$ maps $t \mapsto 1 - t$, preserving non-emptiness of $I_x \cap I_z \cap [0, 1]$. $\square$

### I02. `ZTargetIndex` Broad-Phase Soundness & Source-Order Preservation (`src/core/z-target-index.js`)
**Statement:** For any cell size $s > 0$, finite query $[z_0, z_1]$ with $z_{\min} = \min(z_0, z_1)$, $z_{\max} = \max(z_0, z_1)$, and indexed living entities $E$ where each $e_i$ has authored index $i$ and half-extent $r_i \le M = \max_{e \in E}((e.\text{radius} \lor 1) + 1)$:
1. Every $e_i \in E$ with $[e_i.z - r_i, e_i.z + r_i] \cap [z_{\min}, z_{\max}] \neq \emptyset$ appears in `query(z0, z1)`.
2. `query(z0, z1)` returns zero duplicates in strictly ascending authored order $i_0 < i_1 < \dots < i_{k-1}$.

**Proof:**
- If $e_i$ overlaps $[z_{\min}, z_{\max}]$, then $z_{\min} - r_i \le e_i.z \le z_{\max} + r_i$. Since $r_i \le M$ and $\lfloor \cdot / s \rfloor$ is monotonically non-decreasing for $s > 0$:
  $$\text{lo} = \left\lfloor \frac{z_{\min} - M}{s} \right\rfloor \le \left\lfloor \frac{e_i.z}{s} \right\rfloor = k_i \le \left\lfloor \frac{z_{\max} + M}{s} \right\rfloor = \text{hi}.$$
- Every $e_i$ resides in bucket $k_i \in [\text{lo}, \text{hi}]$, so bit $i$ is set in `bits[i >>> 5]`.
- Scanning words $w = 0, 1, \dots$ and clearing the lowest set bit via `mask & -mask` with `31 - Math.clz32(...)` enumerates set bits in strictly ascending integer order, guaranteeing zero duplicates and exact authored order. (In JS, `mask` is 32-bit unsigned/signed bit pattern; when only bit 31 is set, `0x80000000 & -0x80000000 === -2147483648`, `Math.clz32(-2147483648) === 0`, yielding `31 - 0 = 31`.) $\square$

### I03. Closest-Approach Optimality of `contactDistanceSquared` (`src/systems/interaction-system.js`)
**Statement:** For any relative displacement from $A = (a_x, a_z)$ to $B = (b_x, b_z)$, `contactDistanceSquared(ax, az, bx, bz)` $= \min_{t \in [0, 1]} \| A + t(B - A) \|^2$.

**Proof:** Let $D = B - A$ and $f(t) = \|A + tD\|^2 = \|D\|^2 t^2 + 2(A \cdot D)t + \|A\|^2$. If $\|D\|^2 = 0$, $f$ is constant $= \|A\|^2$ and $t = 0$ is exact. Otherwise $f$ is strictly convex quadratic with unconstrained minimizer $t^* = -(A \cdot D)/\|D\|^2$; its minimum on the closed interval $[0, 1]$ is achieved at $t = \operatorname{clamp}(t^*, 0, 1)$. $\square$

### I04. Squad Unit Bounds & Non-Resurrection (`src/entities/player.js`)
**Statement:** After `startChapter()`, at every subsequent step:
1. $0 \le \text{player.count} \le 220$.
2. $\text{player.visualUnits.length} = \min(28, \text{player.count})$.
3. Once $\text{player.count} = 0$, no call to `addUnits`, `multiplyUnits`, or `divideUnits` can make $\text{player.count} > 0$.

**Proof:** `addUnits(delta)` returns early when `this.count <= 0 && delta > 0` (line 214), and clamps `this.count = Math.max(0, Math.min(220, this.count + delta))`. `multiplyUnits` returns early when `this.count <= 0` and multiplies by $m$ then clamps to `220`. `_rebuildVisualUnits()` sets `target = Math.min(CONFIG.MAX_VISUAL_UNITS, this.count)` with `MAX_VISUAL_UNITS = 28` and loops until `visualUnits.length === target`. $\square$

### I05. Strict Volley DPS Monotonicity (Post-Fix `CE01`, `src/entities/player.js`)
**Statement:** For all integer squad sizes $1 \le n_1 < n_2 \le 220$ and any positive `damageMult`:
$$\text{DPS}(n_1) < \text{DPS}(n_2), \quad \text{where } \text{DPS}(n) = \text{muzzles}(n) \cdot \text{getPowerScale}(n).$$

**Proof:** Let $s(n) = \min(\min(28, n), 16) = \min(n, 16) = \text{muzzles}(n)$. Then:
$$\text{DPS}(n) = s(n) \cdot \frac{\text{eff}(n)}{s(n)} \cdot \text{damageMult} = \text{eff}(n) \cdot \text{damageMult},$$
where $r$ and $q$ are the reserve efficiencies for a fixed chapter, weapon tier and combat phase, $0.55 \le r \le 1$ and $0.22 \le q \le 1$. Define
$$u(n)=\min(n,24)+r\max(0,\min(n,40)-24)+q\max(0,n-40).$$
This function is continuous and strictly increasing since all three slopes are positive. Now $\text{eff}(n)=u(n)$ for $u(n)\le10$ and $10+(u(n)-10)^{0.78}$ otherwise. Both branches are strictly increasing and meet at 10. Each muzzle divides its damage by its actual pellet count, so the 16-projectile limit on evolved weapons preserves the volley sum. Multiplying by a fixed positive damage multiplier preserves strict growth on $[1,220]$. $\square$

### I06. `repositionBoss` Boundary Contraction (`src/systems/boss-movement.js`)
**Statement:** For any `roadWidth > 0`, `boss.radius >= 0`, `dt >= 0`, `slowFactor >= 0`, let $L = \max(0, \text{roadWidth}/2 - \text{boss.radius} - 0.45)$. If $|x_0| \le L$, then after `repositionBoss`:
1. $|x_1| \le L$.
2. `boss.z` is unchanged.
3. $|x_1 - x_0| \le v_{\text{base}} \cdot \max(0.35, \text{slowFactor}) \cdot dt$.

**Proof:** `target` is clamped to $[-L, L]$, `boss.x` is updated by `step = clamp(target - boss.x, -maxStep, maxStep)` (convex combination of two points in $[-L, L]$) and then clamped to $[-L, L]$. `boss.z` is never written. $\square$

### I07. Universal Safe-Lane Existence Across All 1000 Chapters (`src/systems/boss-pattern-zones.js`)
**Statement:** For every chapter $c \in \{1, \dots, 1000\}$, every non-`sandblast` pattern $k$, every `attackIndex` $\ge 0$, and every player position $x_p \in [-W/2, W/2]$, `bossPatternZones` produces $\ge 1$ zone and leaves a non-empty safe lateral interval inside $[-W/2 + 0.6, W/2 - 0.6]$.

**Proof:** Exhaustive finite-domain verification over all 1000 chapters (whose `(lanes, roadWidth)` span six distinct pairs: `(2, 8.6), (3, 9.6), (3, 9.8), (3, 10.6), (4, 11.2), (4, 11.6)`) and all non-`sandblast` patterns, verified mechanically in `tests/invariants-formal.test.js`. $\square$

### I08. `RunPerformance` Monotone Bounds & Idempotence (`src/systems/run-performance.js`)
**Statement:** Under any finite sequence of `observe(e)`, `kill(e)`, `hurt(n)`:
1. $0 \le \text{defeated} \le \text{encountered}$.
2. `observe(e)` and `kill(e)` are idempotent per enemy identity (`WeakSet`).
3. `snapshot(v).score` $\in [0, 100]$, and `snapshot(false).grade === 'D'`.

**Proof:** `kill(e)` guards with `if (this.rewarded.has(e)) return; this.rewarded.add(e); this.observe(e);`, ensuring every non-boss increment of `defeated` is preceded by `e` being in `observed` (hence counted in `encountered`), so $\text{defeated} \le \text{encountered}$ holds by induction. In `snapshot`, each of the 4 weighted terms (`killRate*45`, `rescueRate*25`, `max(0, 1-hits/10)*20`, `missions*10`) is non-negative and `score` is clamped by `Math.min(100, Math.round(...))`. $\square$

### I09. Waterways Channel Non-Degeneracy (`src/data/waterways.js`)
**Statement:** For every waterway profile $p \in \text{WATERWAYS} \cup \{\text{LAVA\_CHANNEL}\}$ and all $z \in \mathbb{R}$, $\text{shoreX}(-1, z, p) < \text{channelCenter}(z, p) < \text{shoreX}(+1, z, p)$, and $\text{shoreDistance}(x, z, p) > 0 \iff x \in (\text{shoreX}(-1, z, p), \text{shoreX}(+1, z, p))$.

**Proof:** $\text{shoreRadius}(\text{side}, z, p) = p.\text{halfWidth} + p.\text{irregularity} \cdot (\sin(0.061z + 1.7\cdot\text{side} + p.\text{phase}) + 0.35\sin(0.173z + 0.8\cdot\text{side}))$. By the triangle inequality, $|\sin(\cdot) + 0.35\sin(\cdot)| \le 1.35$, so:
$$\inf_{z \in \mathbb{R}} \text{shoreRadius}(\text{side}, z, p) \ge p.\text{halfWidth} - 1.35 \cdot |p.\text{irregularity}|.$$
Evaluating across all 7 profiles yields minimum lower bound $17.57 > 0$ (achieved by `sunset_canyon`: $20 - 1.35 \times 1.8 = 17.57$), strictly positive everywhere. $\square$

### I10. `BuildSystem` DAG & Mutual Exclusion (`src/systems/build-system.js`)
**Statement:** For any sequence of `acquire(id)` calls over arbitrary strings:
1. `modules` $\subseteq$ own keys of `BUILD_CARDS`.
2. $\forall m \in \text{modules}$: if `BUILD_CARDS[m].requires` exists, then `requires` $\in \text{modules}$.
3. For every evolution group $g$, $|\{ m \in \text{modules} : \text{BUILD\_CARDS}[m].\text{group} = g \}| \le 1$.

**Proof:** `acquire(id)` gates on `canAcquire(id)`, which verifies `Object.hasOwn(BUILD_CARDS, id)`, `!has(id)`, `!card.requires || has(card.requires)`, and `!card.group || ![...modules].some(o => BUILD_CARDS[o].group === card.group)`. Since `modules` is append-only between `clear()` calls, all three properties hold by induction. $\square$

### I11. `SaveStore.normalizeSave` Safety & Idempotence (`src/platform/save-store.js`)
**Statement:** For any JS value $x$, `normalizeSave(x)` never throws, returns canonical bounded fields (`currentLevel` $\in \{1..800\}$, `totalGold` $\in \mathbb{Z}_{\ge 0}$, `difficulty` $\in$ own keys of `DIFFICULTIES`, unique `cleared` $\subseteq \{1..800\}$, canonical `bestRatings` keys `/^[1-9]\d*:(normal|hard|nightmare)$/` with integer scores in $[0, 100]$), and satisfies `normalizeSave(normalizeSave(x)) == normalizeSave(x)`.

**Proof:** Each field projection is an explicit total function onto its canonical domain, and every element already in the canonical domain is a fixed point of its projection (verified after fixing `CE14`). $\square$

### I12. `AssetStore` Bounded Concurrency (`src/assets/asset-store.js`)
**Statement:** For any configured `concurrency` $L$ clamped to $[1, 6]$, at every point in time `running <= L`, and upon resolution of `whenReady()`, `pending.size === 0`.

**Proof:** `_pump()` loops `while (this.running < this.limit && this.queue.length)`, incrementing `running` before invoking `loader.load` and decrementing in `finish()` (called once per load via `settled` guard). `whenReady()` loops `while (this.pending.size) await Promise.allSettled([...this.pending.values()])`, terminating only when `pending.size === 0` (including transitive requests spawned by callbacks). $\square$

### I13. `ResourceFormat` AEAD Envelope Bounds (`src/assets/resource-format.js`)
**Statement:** `decryptResource(payload, key, id)` rejects unless payload length $\in [36, 16\,\text{MiB} + 36]$, starts with 8-byte `RESOURCE_MAGIC`, passes 128-bit AES-GCM authentication over `(header || hexBytes(id, 16))`, and decodes to a $\ge 33$-byte buffer starting with the 8-byte PNG signature.

**Proof:** Direct inspection of lines 18–34; every check executes unconditionally before returning plaintext. $\square$

---

## Part B — Broken Implicit Invariants Found & Fixed (`CE01–CE15`)

| ID | Module | Broken Invariant | Original Counterexample Witness | Fix Applied |
|---|---|---|---|---|
| **CE01** | `src/entities/player.js` | Squad volley DPS monotonically increases with unit count | `count=16` gave total scale `14.045`; `count=28` dropped **-20.5%** to `11.160` (`getPowerScale` divided by `visualUnits.length` up to 28 while `getMuzzlePositions` capped shooters at 16) | Divide `eff` by `Math.max(1, Math.min(this.visualUnits.length, 16))` |
| **CE02** | `src/core/swept-hit.js` | `sweptHit === Number.isFinite(sweptHitTime)` & reversal symmetry | `sweptHit(1+4e-11, 0, 1-4e-11, 0, 0, 0, 1, 1) === false` while reversed `=== true` & `sweptHitTime === 0.5`; false positive at `(1-1e-11, -2, 1+8e-11, 2)` | Define `sweptHit` via `Number.isFinite(sweptHitTime(...))` and guard negative half-extents |
| **CE03** | `src/systems/themed-boss-patterns.js` | Desert `sandblast` cover is reachable at impact while approaching boss | Approaching at `11.6 m/s`, `ensureCovers` placed covers at `p.z + 3`, so after `1.4s` windup player was `13.24m` past cover (`isCovered() === false` everywhere) | Pass `leadTargetZ(g, boss, duration)` into `ensureCovers` and clear stale behind-player covers |
| **CE04** | `src/entities/bullet-pool.js` | `BulletPool.spawn` preserves caller velocity `(vx, vz)` | Drone shooting enemy at `dz === 0` passed `vz: 0`; `opts.vz \|\| 44` silently rewrote `vz` to `44` (~38° deflection) | Use nullish coalescing `??` for numeric fields |
| **CE05** | `src/systems/combat-system.js` | `fireTimer` does not accumulate unbounded negative debt | `Gatlin` + overdrive (`interval = 0.0127s < 1/60`) built `-1.19s` debt over 5s, causing rapid fire even after switching to `SiegeRailgun` | Clamp `fireTimer = Math.max(0, fireTimer + interval)` |
| **CE06** | `src/systems/build-system.js` | Elemental status persists on visible enemies hit by long-range weapons | Status purged at `player.z + 55` while weapons hit at `67.5–106m` and bosses engage at `84m` | Extend status purge horizon to `player.z + 120` |
| **CE07** | `src/systems/build-system.js` | `procs` counts actually enqueued reactions; expired queue items don't consume execution slots | At `queue.length === 32`, `enqueue` dropped event yet callers still incremented `procs`; expired entries consumed 6/tick budget | Return boolean from `enqueue`, gate `procs`/`announce`, count only non-expired items in `while` loop |
| **CE08** | `src/core/z-target-index.js` + `enemy-reinforcements.js` | `ZTargetIndex` covers same-frame split spawns and never hangs on infinite/bad bounds | `query(-Infinity, Infinity)` infinite-looped; `size <= 0` broke `lo <= hi`; `SplitterEnemy` children were missed by remaining bullets in same frame | Guard `size > 0` and finite `fromZ/toZ`; add `insert(entity)` called from `splitDefeatedEnemy` |
| **CE09** | `src/app/game-app.js` | Mid-tick `PLAYING → CHOOSING` halts pending strikes and victory checks | `expedition.update(dt)` entered `CHOOSING`, yet lines 516–549 still resolved `pendingMeteors` → `DEFEAT` on that tick | Short-circuit `_updatePlaying` when `fsm.currentStateId !== 'PLAYING'` after `expedition.update` |
| **CE10** | `src/data/expeditions.js` | `upgradeChoices` never offers already-owned cores or `undefined` on negative seeds | `upgradeChoices(1, 0, 0, ['frostCore'])` still returned `'frostCore'`; `upgradeChoices(1, 1, -5, [])` returned `['frostCore', undefined, undefined]` | Positive Euclidean modulo + filter already-owned cores when `index === 0` |
| **CE11** | `src/entities/gate.js` + `src/entities/enemy.js` | `BuffGate` handles negative `subUnit`/non-positive `hitsPerStep`; `EnemyEntity` never heals on negative damage or `NaN`s on `maxHp=0` | `hitsPerStep: -1` infinite-looped; `subUnit: -5` flipped in 1 step; `takeDamage(-50)` healed above `maxHp`; `heal()` with `maxHp=0` produced `NaN` | Clamp `hitsPerStep >= 1`, `Math.abs(value) - 1`, `dmg >= 0`, `Math.max(1, maxHp)` |
| **CE12** | `src/systems/support-rewards.js` + `player.js` + `build-system.js` | Multi-module `grantSupport` is atomic and `droneDamageMult` cap (3) is universal | `modules: ['frostCore', 'frostCore']` applied units/gold before failing 2nd acquire; `enableDrone`/`droneCore` uncapped `droneDamageMult` | Pre-validate uniqueness & group exclusivity in `grantSupport`; cap `droneDamageMult` at `3` everywhere |
| **CE13** | `src/systems/boss-weapons.js` + `rescue-system.js` | `leadTargetZ` continuous at `duration=0`; `phase.hit` respects invuln; `roster.length===2` safe | `inBossArena && distance > 13.5` jumped `leadTargetZ(0)` to `boss.z - 13.5`; `roster.length === 2` divided by `0` → `NaN` | Use `distance` when `inBossArena`, `phase.hit = Boolean(system.damage(...))`, `Math.max(1, roster.length - 2)` |
| **CE14** | `src/platform/save-store.js` + `frame-clock.js` | Canonical rating keys, no boolean coercion, no `fps <= 0` clock freeze | `"01:normal"` created orphan key; `totalGold: true` became `1`; `FrameClock.tick(now, 0)` set `next = Infinity` forever | Enforce `/^[1-9]\d*:(normal\|hard\|nightmare)$/`, reject booleans, guard `fps > 0` |
| **CE15** | `src/core/runtime.js` + `quality-controller.js` + `resource-format.js` | Bounds-checked `ObjectPool`, re-entrant `FSM`, clean `QualityController` reset/state gating, retryable `softwareGCM` | `releaseAt(-1)` pushed `undefined` into `_free`; `sample()` polluted frames during `PAUSED`; rejected `softwareGCM` import cached forever | Bounds check `releaseAt`, re-entrancy guard `changeState`, reset `renderFPS`/`resolutionScale` & skip non-`PLAYING` in `QualityController`, clear `softwareGCM` on catch |

---

## Part C — Remaining Architectural Counterexamples (`CE16–CE18`, Documented & Preserved)

These three counterexamples exist by current architectural/balance design and are documented with executable witnesses in `tests/invariants-formal.test.js` rather than silently altering authored behavior:

1. **CE16 — `waterways.js` `shoreDistance` Centerline Discontinuity:** Because left (`side = -1`) and right (`side = +1`) shore curves are asymmetric (`shoreRadius(-1, z, p) !== shoreRadius(+1, z, p)`), `shoreDistance(x, z, p)` jumps by `2.71m` across `x = channelCenter(z, p)` on `toxic_swamp` (`z = 0`: `24.240` vs `21.529`). The water shader only samples `shoreDistance` near the banks (`< 12m`), so the centerline jump is visually invisible, though `shoreDistance` is not a true continuous SDF across the centerline.
2. **CE17 — Chapters 1–8 `hpScale` Schema Omission:** Authored chapters 1–8 omit `hpScale` (unlike procedural chapters 9–1000), causing `expedition-system.js` (`1 + (id - 1) * 0.14`) and `route-director.js` (`ch.hpScale || 1`) to use different scales (`1.98` vs `1.0` on chapter 8). Preserved so existing chapter 1–8 campaign balance and snapshots remain unchanged.
3. **CE18 — `static-batches.js` Visibility / Winding Preconditions:** `batchStaticMeshes(root)` assumes all eligible opaque static meshes in `root` are visible (`mesh.visible === true`) and have positive determinant transforms (`det(matrix) > 0`). Passing a hidden mesh bakes it into a visible batch; negative scale flips triangle winding.
