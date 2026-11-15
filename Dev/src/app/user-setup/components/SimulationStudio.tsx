'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import { usePortfolio } from '@/components/contexts/PortfolioContext';
import { formatTHB, formatTHBSigned, formatPct, formatMultiple, formatTHBCompact } from '@/components/ui/formatters';
import { simulateDSCRScenario, simulateSurplusAllocation, simulateRetirementTrajectory } from '@/domain/finance-engine';
import { WarningStrip } from '@/components/ui/PageState';
import { Panel, Badge, Callout, Segmented, type Tone } from '@/components/ui/primitives';

const cardStyle: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 20 };

function Slider({ id, label, value, display, min, max, step, onChange }: { id: string; label: string; value: number; display: string; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <div className="slider">
      <label htmlFor={id} className="slider-head">
        <span>{label}</span>
        <span className="v">{display}</span>
      </label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ width: '100%' }} />
    </div>
  );
}

function dscrTone(status: string): Tone {
  return status === 'Comfortable' ? 'positive' : status === 'Adequate' ? 'warning' : 'negative';
}

export default function SimulationStudio() {
  const { snapshot, isLoading, error, isEmpty } = usePortfolio();
  const uid = useId();
  const [activeMode, setActiveMode] = useState<'roadmap' | 'stress'>('roadmap');

  // ── Stress-test inputs (model assumptions the user can vary; baselines come from the snapshot) ──
  const [vacancyRate, setVacancyRate] = useState(0);
  const [maintenanceRate, setMaintenanceRate] = useState(0.05);
  const [interestShock, setInterestShock] = useState(0);

  // ── Surplus split ──
  const [dcaPct, setDcaPct] = useState(60);
  const [prepayPct, setPrepayPct] = useState(25);
  const [bufferPct, setBufferPct] = useState(15);
  const [years, setYears] = useState(10);

  // ── Trajectory inputs seeded from the profile ──
  const [retireAge, setRetireAge] = useState<number | null>(null);
  const [monthlyContribution, setMonthlyContribution] = useState<number | null>(null);
  const [assumedReturn, setAssumedReturn] = useState<number | null>(null);
  const [inflation, setInflation] = useState<number | null>(null);
  const [seededFor, setSeededFor] = useState<string | null>(null);

  useEffect(() => {
    if (!snapshot || seededFor === snapshot.asOf) return;
    setMaintenanceRate(snapshot.realEstate.assumptions.maintenanceReservePct);
    setVacancyRate(0);
    setRetireAge(snapshot.profile.targetRetirementAge);
    setMonthlyContribution(snapshot.cashflow.dcaInvestments);
    setAssumedReturn(snapshot.profile.assumedMarketReturn);
    setInflation(snapshot.profile.assumedInflationRate);
    setSeededFor(snapshot.asOf);
  }, [snapshot, seededFor]);

  const handlePctChange = (type: 'dca' | 'prepay' | 'buffer', value: number) => {
    if (type === 'dca') {
      setDcaPct(value);
      const remaining = 100 - value;
      setPrepayPct(Math.round(remaining / 2));
      setBufferPct(remaining - Math.round(remaining / 2));
    } else if (type === 'prepay') {
      setPrepayPct(value);
      setBufferPct(Math.max(0, 100 - dcaPct - value));
    } else {
      setBufferPct(value);
      setPrepayPct(Math.max(0, 100 - dcaPct - value));
    }
  };

  const re = snapshot?.realEstate ?? null;
  const cf = snapshot?.cashflow ?? null;
  const bs = snapshot?.balanceSheet ?? null;
  const profile = snapshot?.profile ?? null;

  const dscrResult = useMemo(
    () => (re && re.units.length > 0 ? simulateDSCRScenario({ grossRent: re.totalMonthlyRent, monthlyMortgage: re.totalMonthlyMortgage, outstandingLoan: re.totalOutstandingLoan, vacancyRate, maintenanceRate, interestRateShock: interestShock }) : null),
    [re, vacancyRate, maintenanceRate, interestShock],
  );

  const costOfDebt = bs?.weightedAvgCostOfDebt ?? null;
  const surplusResult = useMemo(
    () => (cf && profile && costOfDebt !== null ? simulateSurplusAllocation({ monthlySurplus: cf.liquidSurplus, mortgageInterestRate: costOfDebt, dcaReturnRate: profile.assumedMarketReturn, dcaAllocationPct: dcaPct, mortgagePrepayPct: prepayPct, cashBufferPct: bufferPct, years }) : null),
    [cf, profile, costOfDebt, dcaPct, prepayPct, bufferPct, years],
  );

  const currentAge = profile?.currentAge ?? null;
  const trajectory = useMemo(() => {
    if (!snapshot || !bs || !re || currentAge === null || retireAge === null || monthlyContribution === null || assumedReturn === null || inflation === null || retireAge <= currentAge) return null;
    return simulateRetirementTrajectory({
      currentAge,
      targetAge: retireAge,
      currentLiquidAssets: bs.tiers.liquidCash + bs.tiers.semiLiquid,
      currentRealEstateEquity: re.totalEquity,
      monthlyDCA: monthlyContribution,
      expectedEquityReturn: assumedReturn,
      expectedInflation: inflation,
      expectedRealEstateAppreciation: snapshot.projections.assumptions.realEstateGrowth,
      freedomTarget: snapshot.freedom.target,
      startYear: new Date(snapshot.asOf).getFullYear(),
    });
  }, [snapshot, bs, re, currentAge, retireAge, monthlyContribution, assumedReturn, inflation]);

  const milestones = snapshot?.freedom.milestones ?? [];
  const relevantWarnings = useMemo(() => (snapshot?.warnings ?? []).filter((w) => ['AGE_INCONSISTENT', 'LEDGER_RENT_MISMATCH', 'LEDGER_MORTGAGE_MISMATCH', 'RE_WEIGHTS_NOT_NORMALISED'].includes(w.code)), [snapshot]);

  if (isLoading) return <p className="caption" aria-busy="true">Loading portfolio…</p>;
  if (error) return <div className="notice" data-tone="negative" role="alert"><span className="notice-body">Simulations need the portfolio data, which could not be loaded.</span></div>;
  if (!snapshot || isEmpty) {
    return (
      <div>
        <h3 className="panel-title">Simulation studio</h3>
        <p className="panel-subtitle">Upload a reference workbook first — every simulation is seeded from your own figures.</p>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="flex-between flex-wrap" style={{ alignItems: 'flex-start' }}>
        <div>
          <h3 className="panel-title">Simulation studio</h3>
          <p className="panel-subtitle">What-if scenarios seeded from your current figures. Nothing here is saved.</p>
        </div>
        <Segmented
          ariaLabel="Simulation mode"
          value={activeMode}
          onChange={setActiveMode}
          options={[{ id: 'roadmap' as const, label: 'Roadmap & trajectory' }, { id: 'stress' as const, label: 'Stress test & surplus' }]}
        />
      </div>

      <WarningStrip warnings={relevantWarnings} />

      {activeMode === 'roadmap' ? (
        <div id={`${uid}-panel-roadmap`} role="tabpanel" className="stack">
          {/* Milestones from the workbook */}
          <div>
            <div className="label" style={{ marginBottom: 10 }}>Roadmap milestones</div>
            {milestones.length === 0 ? (
              <p className="caption">No milestones in the workbook yet. Add rows to the Milestones sheet or in the record editor.</p>
            ) : (
              <div className="grid-3">
                {milestones.map((m) => {
                  const tone: Tone = m.reached ? 'positive' : m.status === 'In Progress' ? 'info' : 'warning';
                  const badge = m.reached ? 'Reached' : m.status === 'In Progress' ? 'In progress' : 'Upcoming';
                  return (
                    <Panel key={m.id} variant="sunken" tight className="panel--fill">
                      <div className="flex-between" style={{ marginBottom: 8 }}>
                        <Badge tone={tone} dot>{badge}</Badge>
                        <span className="caption-mono">{m.targetYear}{m.targetAge > 0 ? ` · age ${m.targetAge}` : ''}</span>
                      </div>
                      <div>
                        <div className="entity-name">{m.milestone}</div>
                        {m.phase && <div className="caption">{m.phase}</div>}
                      </div>
                      <div className="mono" style={{ fontSize: 'var(--fs-sm)', margin: '8px 0' }}>
                        Target {formatTHBCompact(m.targetNetWorth)} · progress {formatPct(m.progress, 0)}
                      </div>
                      {m.keyActions.length > 0 && (
                        <ul className="body-secondary" style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 'var(--fs-xs)' }}>
                          {m.keyActions.map((g, i) => <li key={i}>{g}</li>)}
                        </ul>
                      )}
                    </Panel>
                  );
                })}
              </div>
            )}
          </div>

          {/* Deterministic trajectory */}
          <Panel variant="sunken">
            <div style={cardStyle}>
            <div className="flex-between flex-wrap" style={{ alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0, maxWidth: '60ch' }}>
                <h4 className="panel-title">Net-worth trajectory (deterministic)</h4>
                <p className="panel-subtitle">
                  {currentAge === null || retireAge === null
                    ? 'Set your current age and target retirement age in the profile above to run the trajectory.'
                    : trajectory
                      ? `Age ${currentAge} to ${retireAge} (${trajectory.horizonYears} years). Liquid investments compound at the assumed return; property equity grows at ${formatPct(snapshot.projections.assumptions.realEstateGrowth)} p.a. Single path — no randomness, no confidence bands.`
                      : 'Target retirement age must be later than your current age.'}
                </p>
              </div>
              {trajectory && (
                <div className="flex flex-wrap gap-3">
                  <Callout label={`Nominal at age ${retireAge}`} value={formatTHB(trajectory.finalNominalNetWorth)} tone="info" />
                  <Callout label="Inflation-adjusted (today's money)" value={formatTHB(trajectory.finalRealNetWorth)} tone="positive" />
                  <Callout label={`Reaches ${snapshot.freedom.target > 0 ? formatTHBCompact(snapshot.freedom.target) : 'target'}`} value={snapshot.freedom.target > 0 ? (trajectory.freedomMilestoneAge !== null ? `age ${trajectory.freedomMilestoneAge}` : 'not within horizon') : '—'} tone="warning" />
                </div>
              )}
            </div>

            {currentAge !== null && retireAge !== null && monthlyContribution !== null && assumedReturn !== null && inflation !== null && (
              <div className="grid-2 control-group">
                <Slider id={`${uid}-retire`} label="Target retirement age" value={retireAge} display={`age ${retireAge}`} min={currentAge + 1} max={Math.max(currentAge + 1, profile?.lifeExpectancy ?? currentAge + 60)} step={1} onChange={setRetireAge} />
                <Slider id={`${uid}-contrib`} label="Monthly contribution to investments" value={monthlyContribution} display={formatTHB(monthlyContribution)} min={0} max={Math.max(monthlyContribution, Math.max(0, cf?.liquidSurplus ?? 0) + (cf?.dcaInvestments ?? 0))} step={1000} onChange={setMonthlyContribution} />
                <Slider id={`${uid}-return`} label="Assumed market return (p.a.)" value={assumedReturn} display={formatPct(assumedReturn)} min={0} max={0.15} step={0.005} onChange={setAssumedReturn} />
                <Slider id={`${uid}-inflation`} label="Assumed inflation (p.a.)" value={inflation} display={formatPct(inflation)} min={0} max={0.1} step={0.005} onChange={setInflation} />
              </div>
            )}
            </div>
          </Panel>
        </div>
      ) : (
        <div id={`${uid}-panel-stress`} role="tabpanel" className="grid-2">
          {/* DSCR stress test */}
          <Panel variant="sunken">
            <div style={cardStyle}>
            <div>
              <h4 className="panel-title">Real-estate DSCR stress test</h4>
              <p className="panel-subtitle">
                Baseline: rent {formatTHB(re?.totalMonthlyRent ?? 0)}/mo, mortgage {formatTHB(re?.totalMonthlyMortgage ?? 0)}/mo, loans {formatTHB(re?.totalOutstandingLoan ?? 0)}. Engine DSCR {formatMultiple(re?.dscr)}.
              </p>
            </div>
            {!dscrResult ? (
              <p className="caption">No properties in the workbook — nothing to stress.</p>
            ) : (
              <>
                <div className="control-group">
                  <Slider id={`${uid}-vac`} label="Vacancy rate" value={vacancyRate} display={formatPct(vacancyRate, 0)} min={0} max={0.5} step={0.02} onChange={setVacancyRate} />
                  <Slider id={`${uid}-maint`} label="Maintenance reserve (share of rent)" value={maintenanceRate} display={formatPct(maintenanceRate, 0)} min={0} max={0.2} step={0.01} onChange={setMaintenanceRate} />
                  <Slider id={`${uid}-shock`} label="Mortgage rate shock" value={interestShock} display={`+${formatPct(interestShock, 2)}`} min={0} max={0.05} step={0.0025} onChange={setInterestShock} />
                </div>
                <div className="callout flex-between flex-wrap" data-tone={dscrTone(dscrResult.status)} role="status">
                  <div>
                    <div className="label">Stressed DSCR</div>
                    <div className="value value--lg">{formatMultiple(dscrResult.dscr)}</div>
                    <Badge tone={dscrTone(dscrResult.status)} dot>{dscrResult.status}</Badge>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="label">Net cash flow (stressed)</div>
                    <div className="num-md" style={{ color: dscrResult.netCashFlow >= 0 ? 'var(--positive)' : 'var(--negative)', marginTop: 2 }}>{formatTHBSigned(dscrResult.netCashFlow)}/mo</div>
                    <div className="caption" style={{ marginTop: 4 }}>Debt service {formatTHB(dscrResult.adjustedMortgage)}/mo · NOI {formatTHB(dscrResult.netOperatingIncome)}/mo</div>
                  </div>
                </div>
              </>
            )}
            </div>
          </Panel>

          {/* Surplus allocation */}
          <Panel variant="sunken">
            <div style={cardStyle}>
            <div>
              <h4 className="panel-title">Monthly surplus allocation</h4>
              <p className="panel-subtitle">
                Splits your liquid surplus ({formatTHBSigned(cf?.liquidSurplus ?? 0)}/mo) between investing, mortgage prepayment and cash buffer. Uses your weighted cost of debt ({formatPct(costOfDebt)}) and assumed return ({formatPct(profile?.assumedMarketReturn)}).
              </p>
            </div>
            {!surplusResult ? (
              <p className="caption">
                {costOfDebt === null ? 'No interest-bearing liabilities with a rate in the workbook, so prepayment savings cannot be estimated.' : 'Not enough data to run the allocation.'}
              </p>
            ) : (
              <>
                <div className="control-group">
                  <Slider id={`${uid}-dca`} label="Invest (DCA)" value={dcaPct} display={`${dcaPct}% · ${formatTHB(surplusResult.monthlyDCA)}`} min={0} max={100} step={5} onChange={(v) => handlePctChange('dca', v)} />
                  <Slider id={`${uid}-prepay`} label="Mortgage prepayment" value={prepayPct} display={`${prepayPct}% · ${formatTHB(surplusResult.monthlyPrepay)}`} min={0} max={100 - dcaPct} step={5} onChange={(v) => handlePctChange('prepay', v)} />
                  <Slider id={`${uid}-buffer`} label="Cash buffer" value={bufferPct} display={`${bufferPct}% · ${formatTHB(surplusResult.monthlyBuffer)}`} min={0} max={100 - dcaPct} step={5} onChange={(v) => handlePctChange('buffer', v)} />
                  <Slider id={`${uid}-years`} label="Horizon" value={years} display={`${years} years`} min={1} max={30} step={1} onChange={setYears} />
                </div>
                <div className="grid-3">
                  <Callout label={`Investments after ${surplusResult.years} yrs`} value={formatTHB(surplusResult.totalDCAValue)} tone="info" />
                  <Callout label={`Interest avoided (${surplusResult.years} yrs)`} value={formatTHB(surplusResult.totalMortgageInterestSaved)} tone="positive" />
                  <Callout label="Cash buffer built" value={formatTHB(surplusResult.totalBufferAccumulated)} tone="warning" />
                </div>
              </>
            )}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
