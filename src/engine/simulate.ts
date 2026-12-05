import type { AccountState, EngineEvent, PathSummary, RecordedEvent, SimConfig, TradeRecord } from './types.ts';
import { AUX_STREAM, OUTCOME_STREAM, pathRng } from './rng.ts';
import { BE, LOSS, WIN, drawOutcome, type Outcome } from './outcomes.ts';
import { sizeTrade, targetRisk, tradeCost, type Sized } from './sizing.ts';
import { getRuleset } from './rules/registry.ts';
import { withEdgeDefaults, withInstrumentDefaults } from './defaults.ts';

const MISMATCH = 0.1; // realized vs target risk tolerance before a trade is flagged

export interface ChunkOutput {
  paths: PathSummary[];
  /** Path-major, (end - start) rows of (days + 1) points. */
  equity: Float32Array;
}

/**
 * Simulates paths [start, end) of a config. Pure and synchronous: the worker, the tests
 * and the benchmark all call this directly.
 *
 * @param winRate win rate to use (the config's own, or a stress-test variant)
 * @param onProgress called with the number of paths finished so far in this range
 */
export function simulateRange(
  cfg: SimConfig,
  winRate: number,
  start: number,
  end: number,
  onProgress?: (pathsDone: number) => void,
): ChunkOutput {
  const edge = withEdgeDefaults(cfg.edge);
  const inst = withInstrumentDefaults(cfg.instrument);
  const ruleset = getRuleset(cfg.ruleset.id);
  const nPoints = cfg.days + 1;
  const tradesPerDay = Math.max(1, Math.floor(edge.tradesPerDay));
  const equity = new Float32Array((end - start) * nPoints);
  const paths: PathSummary[] = new Array(end - start);
  const riskPctBuf = new Float64Array(cfg.days * tradesPerDay);
  const outcome: Outcome = { kind: LOSS, stop: 0 };
  const sized: Sized = { lots: 0, realized: 0, skipped: false };
  const outcomeKinds = ['win', 'be', 'loss'] as const;

  for (let p = start; p < end; p++) {
    const outRng = pathRng(cfg.seed, p, OUTCOME_STREAM);
    const auxRng = pathRng(cfg.seed, p, AUX_STREAM);
    const acct: AccountState = {
      startBalance: cfg.startBalance,
      balance: cfg.startBalance,
      peak: cfg.startBalance,
      day: 0,
      tradeIndex: 0,
      tradesToday: 0,
      tradesPerDay,
      dayStartBalance: cfg.startBalance,
    };
    const state = ruleset.init(cfg.ruleset.config, acct);
    const events: RecordedEvent[] = [];
    let maxDdAbs = 0;
    let maxDdPct = 0;
    let streak = 0;
    let longestStreak = 0;
    let skipped = 0;
    let overRisk = 0;
    let underRisk = 0;
    let nRisk = 0;
    let stopped = false;
    const row = (p - start) * nPoints;
    equity[row] = cfg.startBalance;

    const trackDd = () => {
      if (acct.balance > acct.peak) acct.peak = acct.balance;
      const dd = acct.peak - acct.balance;
      if (dd > maxDdAbs) maxDdAbs = dd;
      if (acct.peak > 0 && dd / acct.peak > maxDdPct) maxDdPct = dd / acct.peak;
    };

    const apply = (evs: EngineEvent[]) => {
      for (let i = 0; i < evs.length; i++) {
        const ev = evs[i];
        events.push({ ...ev, day: acct.day, trade: acct.tradeIndex, balance: acct.balance });
        if (ev.setBalance !== undefined) {
          const delta = ev.setBalance - acct.balance;
          acct.balance = ev.setBalance;
          acct.peak += delta; // a cash flow is not a drawdown
        }
        if (ev.resetPeak) acct.peak = acct.balance;
        trackDd();
        if (ev.terminal) stopped = true;
      }
    };

    for (let day = 0; day < cfg.days; day++) {
      if (!stopped) {
        acct.day = day;
        acct.tradesToday = 0;
        acct.dayStartBalance = acct.balance;
        for (let slot = 0; slot < tradesPerDay; slot++) {
          drawOutcome(outRng, edge, winRate, outcome); // drawn even when not traded
          if (stopped) continue;
          const gate = ruleset.beforeTrade(state, acct);
          if (!gate.allowTrade) continue;
          const target = targetRisk(cfg.sizing, acct, gate, outcome.stop, inst);
          sizeTrade(target, outcome.stop, inst, sized);
          if (sized.skipped) {
            skipped++;
            continue;
          }
          if (sized.realized > target * (1 + MISMATCH)) overRisk++;
          else if (sized.realized < target * (1 - MISMATCH)) underRisk++;
          riskPctBuf[nRisk++] = sized.realized / acct.balance;

          const gross =
            outcome.kind === WIN ? edge.avgWinR * sized.realized
            : outcome.kind === BE ? 0
            : -edge.lossR * sized.realized;
          const record: TradeRecord = {
            pnl: gross - tradeCost(sized.lots, inst),
            riskTarget: target,
            riskRealized: sized.realized,
            lots: sized.lots,
            outcome: outcomeKinds[outcome.kind],
            balanceBefore: acct.balance,
          };
          acct.balance += record.pnl;
          acct.tradeIndex++;
          acct.tradesToday++;
          if (outcome.kind === LOSS) {
            streak++;
            if (streak > longestStreak) longestStreak = streak;
          } else {
            streak = 0;
          }
          trackDd();
          apply(ruleset.afterTrade(state, acct, record, auxRng));
        }
        if (!stopped) apply(ruleset.endOfDay(state, acct));
      }
      equity[row + day + 1] = acct.balance;
    }

    let riskMin = 0;
    let riskMed = 0;
    let riskMax = 0;
    if (nRisk > 0) {
      const used = riskPctBuf.subarray(0, nRisk).sort();
      riskMin = used[0];
      riskMax = used[nRisk - 1];
      riskMed = nRisk % 2 ? used[(nRisk - 1) / 2] : (used[nRisk / 2 - 1] + used[nRisk / 2]) / 2;
    }

    paths[p - start] = {
      finalBalance: acct.balance,
      maxDdAbs,
      maxDdPct,
      longestLosingStreak: longestStreak,
      tradesTaken: acct.tradeIndex,
      tradesSkipped: skipped,
      overRiskTrades: overRisk,
      underRiskTrades: underRisk,
      realizedRiskPct: { min: riskMin, median: riskMed, max: riskMax },
      events,
    };
    onProgress?.(p - start + 1);
  }
  return { paths, equity };
}
