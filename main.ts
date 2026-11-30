import { runBars } from './vendor/makefun-bars.ts';
/* Vol-Scaled True-Anchor Washout Sniper V151-24h - BTC race bot (btc-race-24h-20261130-0200) - chunk $206/bar, k_vol 3.8, anchor -79, TP +248, SL 145, latch arming, one chunk per bar, client_id fill match, staging tanpa !holding */
const MIC = 1000000n, CHUNK = 206000000n, TP = 248n, SL = 145n, TRAIL_ARM = 130n, TRAIL_GIVE = 80n, REBOUND_MIN = 20n, R30_MIN = -40n, DYN_FLOOR = 130n;
const WIN_LO = 60, WIN_HI = 1350, INS_BAR = 1436, COOLDOWN = 120, MAX_SHOTS = 2, STAGES = 3, TROUGH_WAIT = 8, ABANDON_BARS = 10;
let SYM = 'CBBTC';
const closes: bigint[] = [];
let open0 = 0n, armed = false, entered = false, trough = 0n, troughBar = -1, triggerBar = -1, filledStage = 0, pendingStage = 0, shots = 0, lastShotBar = -1000000, filledTrades = 0, exitPending = false, exitId = '';
let peak = 0n;
function isqrt(v: bigint): bigint { if (v <= 0n) return 0n; let x = v; let y = (x + 1n) / 2n; while (y < x) { x = y; y = (x + v / x) / 2n; } return x; }
function smaClamped(n: number): bigint { const k = Math.min(n, closes.length); let s = 0n; for (let j = closes.length - k; j < closes.length; j++) s += closes[j]; return k > 0 ? s / BigInt(k) : 0n; }
function maxClose(n: number): bigint { const k = Math.min(n, closes.length); let m = 0n; for (let j = closes.length - k; j < closes.length; j++) if (closes[j] > m) m = closes[j]; return m; }
function retBps(back: number): bigint { const n = closes.length; return (closes[n - 1] - closes[n - 1 - back]) * 10000n / closes[n - 1 - back]; }
await runBars({
  onHello(state) { const s0 = state.hello.symbols[0]; if (s0) SYM = s0.symbol; },
  onBatch(state, batch) {
    const i = state.seq, orders: { side: 'buy' | 'sell'; symbol: string; notional_quote_units?: bigint; qty?: bigint; max_slippage_bps: number; client_id: string }[] = [];
    for (const f of batch.fills) { if (f.status === 'filled') { filledTrades++; if (f.side === 'sell') { armed = false; entered = false; trough = 0n; troughBar = -1; triggerBar = -1; filledStage = 0; pendingStage = 0; peak = 0n; exitPending = false; exitId = ''; } else if (triggerBar >= 0 && pendingStage > 0 && f.client_id === 'c' + triggerBar + 's' + pendingStage) { filledStage = pendingStage; pendingStage = 0; } } else if (f.status === 'rejected') { if (exitPending && f.client_id === exitId) { exitPending = false; exitId = ''; } else if (triggerBar >= 0 && pendingStage > 0 && f.client_id === 'c' + triggerBar + 's' + pendingStage) { pendingStage = 0; } } }
    const c = state.close(SYM); if (c === null) return [];
    closes.push(c); if (open0 === 0n) open0 = c;
    if (state.warmingUp) return [];
    const n = closes.length; if (n < 50) return [];
    const sma360 = smaClamped(360), anchor = open0 < sma360 ? open0 : sma360;
    let sumSq = 0n; const m = Math.min(120, n - 1);
    for (let j = n - m; j < n; j++) { const r = (closes[j] - closes[j - 1]) * 10000n / closes[j - 1]; sumSq += r * r; }
    const vol60 = isqrt(sumSq / BigInt(m)) * 7746n / 1000n;
    let dyn = 38n * vol60 / 10n; if (dyn < DYN_FLOOR) dyn = DYN_FLOOR;
    const mx = maxClose(480), drop = mx > 0n ? (mx - c) * 10000n / mx : 0n;
    if (!armed && drop >= dyn && c * 10000n <= anchor * 10079n) { armed = true; trough = c; troughBar = i; }
    if (armed && c < trough) { trough = c; troughBar = i; }
    const held = state.positions.get(SYM), val = held ? state.value(SYM, held.qty) : 0n, holding = held !== undefined && val >= MIC;
    if (holding && held && held.cost > 0n) { const gain = (val - held.cost) * 10000n / held.cost; if (gain > peak) peak = gain; if (!exitPending && (gain <= -SL || gain >= TP || (peak >= TRAIL_ARM && gain <= peak - TRAIL_GIVE))) { exitId = 'x' + i; orders.push({ side: 'sell', symbol: SYM, qty: held.qty, max_slippage_bps: 100, client_id: exitId }); exitPending = true; return orders; } }
    const rebound = trough > 0n ? (c - trough) * 10000n / trough : 0n;
    if (armed && !entered && i >= WIN_LO && i <= WIN_HI && shots < MAX_SHOTS && i - lastShotBar >= COOLDOWN && troughBar >= 0 && i - troughBar >= TROUGH_WAIT && rebound >= REBOUND_MIN && retBps(5) > 0n && retBps(30) >= R30_MIN) { entered = true; triggerBar = i; shots++; lastShotBar = i; }
    if (triggerBar >= 0 && filledStage < STAGES && !exitPending) { if (filledStage === 0 && i - triggerBar > ABANDON_BARS) { triggerBar = -1; entered = false; filledStage = 0; pendingStage = 0; } else if (pendingStage === 0 && state.cash >= CHUNK) { const st = filledStage + 1; orders.push({ side: 'buy', symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: 30, client_id: 'c' + triggerBar + 's' + st }); pendingStage = st; } }
    if (i === INS_BAR && filledTrades === 0 && state.cash >= 2000000n && orders.length === 0) orders.push({ side: 'buy', symbol: SYM, notional_quote_units: 1500000n, max_slippage_bps: 30, client_id: 'ins1436' });
    return orders;
  },
});
