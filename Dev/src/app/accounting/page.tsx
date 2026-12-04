'use client';

import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { AppShell } from '@/components/AppShell';
import { Badge, Empty, Notice, PageHeader, Panel, Stat, StatStrip } from '@/components/ui/primitives';
import { IconRefresh, IconUpload, IconWallet } from '@/components/ui/icons';
import { apiFetch } from '@/lib/api';
import { DeleteDialog, EntryDialog, ImportDialog, WalletDialog } from '@/components/accounting/Dialogs';
import { dateName, ENTRY_LABELS, money, monthName, type AccountingData, type Entry, type EntryType, type Wallet } from '@/components/accounting/types';
import './accounting.css';

type View = 'overview' | 'transactions' | 'wallets';
type Dialog = { kind: 'entry'; entry?: Entry } | { kind: 'wallet'; wallet?: Wallet } | { kind: 'delete'; entry: Entry } | { kind: 'import' } | null;
const PAGE_SIZE = 25;
const VIEWS: {id: View; label: string}[] = [{id: 'overview', label: 'Overview'}, {id: 'transactions', label: 'Transactions'}, {id: 'wallets', label: 'Wallets'}];

export default function AccountingPage() {
  const [data, setData] = useState<AccountingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [view, setView] = useState<View>('overview');
  const [month, setMonth] = useState('latest');
  const [walletId, setWalletId] = useState('');
  const [currency, setCurrency] = useState('');
  const [type, setType] = useState('');
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [exporting, setExporting] = useState(false);
  const ledgerRef = useRef<HTMLElement>(null);

  const params = useMemo(() => {
    const values = new URLSearchParams();
    if (month !== 'latest') values.set('month', month);
    if (currency) values.set('currency', currency);
    if (walletId) values.set('walletId', walletId);
    return values.toString();
  }, [month, currency, walletId]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    apiFetch<AccountingData>(`/api/accounting?${params}`, {signal: controller.signal, cache: 'no-store'}).then(result => {
      if (controller.signal.aborted) return;
      if (!result.ok) { setError(result.error); setData(null); setLoading(false); return; }
      if (month === 'latest' && result.data.months.length) { setMonth(result.data.months[0]); return; }
      setData(result.data); setLoading(false);
    });
    return () => controller.abort();
  }, [params, revision, month]);

  useEffect(() => { setPage(1); }, [month, walletId, currency, type, category, deferredQuery, revision]);

  const activeCurrency = data?.currency ?? (currency || 'THB');
  const walletById = useMemo(() => new Map(data?.wallets.map(wallet => [wallet.id, wallet]) ?? []), [data?.wallets]);
  const wallets = data?.wallets ?? [];
  const visibleWallets = wallets.filter(wallet => wallet.currency === activeCurrency);
  const periodLabel = month === 'all' ? 'All history' : month === 'latest' ? 'Latest month' : monthName(month);
  const monthOptions = Array.from(new Set([...(data?.months ?? []), ...(/^[0-9]{4}-[0-9]{2}$/.test(month) ? [month] : [])])).sort().reverse();
  const entries = useMemo(() => {
    const search = deferredQuery.trim().toLocaleLowerCase();
    return (data?.transactions ?? []).filter(entry => (!type || entry.type === type) && (type !== 'review' || !entry.excludeFromReport) && (!category || entry.category === category)
      && (!search || `${entry.category} ${entry.note} ${entry.withPerson} ${entry.event} ${entry.members} ${walletById.get(entry.walletId)?.name ?? ''}`.toLocaleLowerCase().includes(search)));
  }, [data?.transactions, type, category, deferredQuery, walletById]);
  const pageCount = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const displayed = entries.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const balance = visibleWallets.filter(wallet => !walletId || wallet.id === walletId).reduce((total, wallet) => total + wallet.balanceMinor, 0);
  const hasHistory = (data?.months.length ?? 0) > 0;

  function saved(message: string) { setNotice(message); setRevision(value => value + 1); }
  function reviewEntries() { setType('review'); setCategory(''); setQuery(''); setView('transactions'); requestAnimationFrame(() => ledgerRef.current?.focus()); }
  function keyboardTabs(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? VIEWS.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + VIEWS.length) % VIEWS.length;
    setView(VIEWS[next].id); document.getElementById(`accounting-tab-${VIEWS[next].id}`)?.focus();
  }
  async function exportCsv() {
    setExporting(true); setError('');
    try {
      const search = new URLSearchParams(params);
      if (type) search.set('type', type); if (category) search.set('category', category); if (query.trim()) search.set('q', query.trim());
      const response = await fetch(`/api/accounting/export?${search}`, {cache: 'no-store'});
      if (!response.ok) { const body = await response.json().catch(() => null); throw new Error(body?.error ?? 'Could not export transactions.'); }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a'); link.href = url; link.download = `Accounting-${activeCurrency}-${month === 'latest' ? 'history' : month}.csv`;
      document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
      setNotice('CSV export prepared.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not export transactions.'); }
    finally { setExporting(false); }
  }

  return <AppShell><div className="accounting-workspace" data-accounting-ready={Boolean(data && !loading && !error)}>
    <PageHeader title="Accounting" thai="บัญชีรายรับรายจ่าย" subtitle="Track daily income, expenses and wallet movements."
      actions={<div className="accounting-actions"><button className="btn btn-ghost" onClick={() => setDialog({kind: 'import'})}><IconUpload />Import history</button><button className="btn btn-primary" disabled={loading || !data} onClick={() => setDialog(wallets.length ? {kind: 'entry'} : {kind: 'wallet'})}><span aria-hidden="true">+</span>{wallets.length ? 'Add transaction' : 'Create wallet'}</button></div>} />

    {notice && <Notice tone="positive" compact actions={<button className="btn btn-ghost btn-sm" onClick={() => setNotice('')} aria-label="Dismiss notification">Dismiss</button>}>{notice}</Notice>}
    {error && <Notice tone="negative" title="Something needs attention" actions={<button className="btn btn-ghost" onClick={() => setRevision(value => value + 1)}>Retry</button>}>{error}</Notice>}

    <div className="accounting-nav-row"><div className="accounting-tabs" role="tablist" aria-label="Accounting views">{VIEWS.map((item, index) => <button key={item.id} role="tab" id={`accounting-tab-${item.id}`} aria-controls={`accounting-panel-${item.id}`} aria-selected={view === item.id} tabIndex={view === item.id ? 0 : -1} onKeyDown={event => keyboardTabs(event, index)} onClick={() => setView(item.id)}>{item.label}{item.id === 'wallets' && wallets.length > 0 && <span>{wallets.length}</span>}</button>)}</div><div className="accounting-local"><IconWallet size={16} />Local ledger</div></div>

    {view !== 'wallets' && <div className="accounting-filterbar">
      <label htmlFor="accounting-period"><span>Period</span><select id="accounting-period" value={month} onChange={e => setMonth(e.target.value)}><option value="all">All history</option>{month === 'latest' && <option value="latest">Latest month</option>}{monthOptions.map(value => <option key={value} value={value}>{monthName(value)}</option>)}</select></label>
      <label htmlFor="accounting-currency"><span>Currency</span><select id="accounting-currency" value={activeCurrency} onChange={e => { setCurrency(e.target.value); setWalletId(''); }} disabled={!data?.currencies.length}>{(data?.currencies.length ? data.currencies : ['THB']).map(value => <option key={value}>{value}</option>)}</select></label>
      <label htmlFor="accounting-wallet"><span>Wallet</span><select id="accounting-wallet" value={walletId} onChange={e => setWalletId(e.target.value)}><option value="">All {activeCurrency} wallets</option>{visibleWallets.map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}</select></label>
      <button type="button" className="btn btn-icon accounting-refresh" disabled={loading} aria-label="Refresh accounting" title="Refresh accounting" onClick={() => setRevision(value => value + 1)}><IconRefresh /></button>
    </div>}

    {!data && loading && <div className="accounting-loading" role="status" aria-live="polite"><div className="accounting-skeleton" /><div className="accounting-skeleton" /><p>Loading your accounting ledger…</p></div>}
    {data && <div id={`accounting-panel-${view}`} role="tabpanel" aria-labelledby={`accounting-tab-${view}`} aria-busy={loading} className={loading ? 'accounting-content is-loading' : 'accounting-content'}>
      {loading && <span role="status" className="accounting-updating">Updating…</span>}
      {!hasHistory && !loading && view !== 'wallets' ? <Panel className="accounting-welcome"><div className="accounting-empty-icon"><IconWallet size={38} /></div><h2>Your everyday money, in one place.</h2><p>Bring in your Money Lover history or create a wallet to start recording income and expenses.</p><div className="accounting-actions"><button className="btn btn-primary" onClick={() => setDialog({kind: 'import'})}><IconUpload />Import transaction history</button><button className="btn btn-ghost" onClick={() => setDialog(wallets.length ? {kind: 'entry'} : {kind: 'wallet'})}>{wallets.length ? 'Add first transaction' : 'Create a wallet'}</button></div><p className="accounting-help">Your ledger is stored locally and included in full app backups.</p></Panel> : <>
        {view !== 'wallets' && <>
          <StatStrip columns={4} className="accounting-metrics"><Stat label="Income" value={money(data.summary.incomeMinor, activeCurrency)} tone="positive" meta={periodLabel} /><Stat label="Expenses" value={money(data.summary.expenseMinor, activeCurrency)} tone="negative" meta={periodLabel} /><Stat label="Net cash flow" value={money(data.summary.netMinor, activeCurrency)} tone={data.summary.netMinor >= 0 ? 'positive' : 'negative'} meta="Income less expenses" /><Stat label="Recorded balance" value={money(balance, activeCurrency)} meta="Opening + all history" /></StatStrip>
          {data.summary.reviewCount > 0 && <Notice tone="warning" title={`${data.summary.reviewCount.toLocaleString()} entries need review`} actions={<button className="btn btn-ghost" onClick={reviewEntries}>Review entries</button>}>Debt, card payments or investments may need a different category or type. These entries are excluded from income and expenses.</Notice>}
          <p className="accounting-scope">Transfers, adjustments and entries marked “Exclude from reports” are excluded from income and expense totals.{data.summary.excludedCount > 0 ? ` ${data.summary.excludedCount.toLocaleString()} entries carry a report exclusion in this period.` : ''} Wallet balances use all history and your opening balances.</p>
        </>}
        {view === 'overview' && <div className="accounting-charts"><TrendChart rows={data.monthly} currency={activeCurrency} /><SpendingChart rows={data.spending} currency={activeCurrency} periodLabel={periodLabel} onSelect={value => { setCategory(value); setType('expense'); setView('transactions'); }} /></div>}
        {view === 'wallets' ? <>
          <div className="accounting-wallet-heading"><div><h2>Your wallets</h2><p>Recorded balances across all history. Each currency is kept separate.</p></div><button className="btn btn-primary" onClick={() => setDialog({kind: 'wallet'})}><span aria-hidden="true">+</span>Create wallet</button></div>
          {!wallets.length ? <Panel><Empty>No wallets yet. Create one or import your transaction history.</Empty></Panel> : <div className="accounting-wallet-grid">{wallets.map(wallet => <Panel key={wallet.id} className="accounting-wallet-card"><div className="accounting-wallet-card-head"><span className="accounting-wallet-symbol"><IconWallet size={22} /></span><Badge mono>{wallet.currency}</Badge></div><h3>{wallet.name}</h3><p className="accounting-wallet-balance">{money(wallet.balanceMinor, wallet.currency)}</p><div className="accounting-wallet-opening">Opening balance <span>{money(wallet.openingBalanceMinor, wallet.currency)}</span></div><div className="accounting-wallet-card-actions"><button className="btn btn-ghost" onClick={() => { setCurrency(wallet.currency); setWalletId(wallet.id); setMonth('all'); setType(''); setCategory(''); setView('transactions'); }}>Transactions</button><button className="btn btn-ghost" onClick={() => setDialog({kind: 'wallet', wallet})} aria-label={`Edit ${wallet.name}`}>Edit wallet</button></div></Panel>)}</div>}
          <Notice tone="info">An imported history may not begin at a zero balance. Set each wallet’s opening balance to the balance immediately before its first transaction.</Notice>
        </> : <section ref={ledgerRef} tabIndex={-1} className="accounting-ledger" aria-labelledby="accounting-ledger-title">
          <Panel flush title={<h2 id="accounting-ledger-title">Transactions</h2>} subtitle={`${periodLabel} · ${entries.length.toLocaleString()} ${entries.length === 1 ? 'entry' : 'entries'}`} actions={<button className="btn btn-ghost" disabled={exporting || loading || entries.length === 0} onClick={exportCsv}>{exporting ? 'Preparing…' : 'Export CSV'}</button>}>
            <div className="accounting-ledger-filters"><label className="accounting-search" htmlFor="accounting-search"><span className="sr-only">Search transactions</span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg><input id="accounting-search" type="search" placeholder="Search notes, categories, people or events" value={query} onChange={e => setQuery(e.target.value)} /></label>
              <label htmlFor="accounting-type"><span className="sr-only">Transaction type</span><select id="accounting-type" value={type} onChange={e => setType(e.target.value)}><option value="">All types</option>{(Object.keys(ENTRY_LABELS) as EntryType[]).map(value => <option key={value} value={value}>{ENTRY_LABELS[value]}</option>)}</select></label>
              <label htmlFor="accounting-category"><span className="sr-only">Category</span><select id="accounting-category" value={category} onChange={e => setCategory(e.target.value)}><option value="">All categories</option>{data.categories.map(value => <option key={value}>{value}</option>)}</select></label>
              {(query || type || category) && <button className="btn btn-ghost" onClick={() => { setQuery(''); setType(''); setCategory(''); }}>Clear</button>}
            </div>
            {!entries.length ? <Empty>No transactions match these filters.</Empty> : <div className="data-table-wrap"><table className="data-table accounting-table"><thead><tr><th scope="col">Date</th><th scope="col">Category / note</th><th scope="col">Wallet</th><th scope="col">Type</th><th scope="col" className="num">Amount ({activeCurrency})</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead><tbody>{displayed.map(entry => {
              const amount = walletId && entry.transferWalletId === walletId ? -entry.amountMinor : entry.amountMinor;
              return <tr key={entry.id}><td className="accounting-date">{dateName(entry.date)}</td><td className="accounting-description"><span className="cell-primary">{entry.category}</span>{entry.note && <span className="cell-sub" title={entry.note}>{entry.note}</span>}{(entry.withPerson || entry.event || entry.members) && <details className="accounting-row-details"><summary>People & event</summary>{entry.withPerson && <span>With: {entry.withPerson}</span>}{entry.event && <span>Event: {entry.event}</span>}{entry.members && <span>Members: {entry.members}</span>}</details>}</td><td><span>{walletById.get(entry.walletId)?.name ?? 'Unknown wallet'}</span>{entry.transferWalletId && <span className="cell-sub">to {walletById.get(entry.transferWalletId)?.name}</span>}</td><td><Badge tone={entry.type === 'income' ? 'positive' : entry.type === 'expense' ? 'negative' : entry.type === 'review' ? 'warning' : 'neutral'}>{ENTRY_LABELS[entry.type]}</Badge>{entry.excludeFromReport && <span className="accounting-excluded">Excluded from reports</span>}</td><td className={`num accounting-amount ${amount > 0 ? 'is-positive' : amount < 0 ? 'is-negative' : ''}`}>{amount > 0 ? '+' : amount < 0 ? '−' : ''}{money(Math.abs(amount), activeCurrency)}</td><td><div className="accounting-row-actions"><button className="btn btn-ghost" onClick={() => setDialog({kind: 'entry', entry})} aria-label={`Edit ${entry.category} on ${dateName(entry.date)}`}>Edit</button><button className="btn btn-icon btn-danger" onClick={() => setDialog({kind: 'delete', entry})} aria-label={`Delete ${entry.category} on ${dateName(entry.date)}`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></svg></button></div></td></tr>;
            })}</tbody></table></div>}
            <div className="accounting-pagination"><span>{entries.length ? `${((safePage - 1) * PAGE_SIZE + 1).toLocaleString()}–${Math.min(safePage * PAGE_SIZE, entries.length).toLocaleString()} of ${entries.length.toLocaleString()}` : '0 entries'}</span><div><button className="btn btn-ghost" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>Previous</button><span aria-live="polite">Page {safePage} of {pageCount}</span><button className="btn btn-ghost" disabled={safePage >= pageCount} onClick={() => setPage(safePage + 1)}>Next</button></div></div>
          </Panel>
        </section>}
      </>}
    </div>}

    {dialog?.kind === 'entry' && <EntryDialog entry={dialog.entry} initialWallet={walletId || undefined} wallets={wallets} categories={data?.categories ?? []} onClose={() => setDialog(null)} onSaved={saved} />}
    {dialog?.kind === 'wallet' && <WalletDialog wallet={dialog.wallet} onClose={() => setDialog(null)} onSaved={saved} />}
    {dialog?.kind === 'delete' && <DeleteDialog entry={dialog.entry} currency={walletById.get(dialog.entry.walletId)?.currency ?? activeCurrency} onClose={() => setDialog(null)} onSaved={saved} />}
    {dialog?.kind === 'import' && <ImportDialog onClose={() => setDialog(null)} onSaved={message => { if (!hasHistory) setMonth('latest'); saved(message); }} />}
  </div></AppShell>;
}

function TrendChart({rows, currency}: {rows: AccountingData['monthly']; currency: string}) {
  const max = Math.max(1, ...rows.flatMap(row => [row.incomeMinor, row.expenseMinor]));
  const scaleLabel = new Intl.NumberFormat('en-GB', {notation: 'compact', maximumFractionDigits: 1}).format(max / 100);
  return <Panel className="accounting-trend" title="Income & expenses" subtitle="Up to 12 recorded months ending in the selected period" actions={<div className="accounting-legend"><span><i className="is-income" />Income</span><span><i className="is-expense" />Expenses</span></div>}>
    {!rows.length ? <Empty>No transactions for this wallet and currency.</Empty> : <>
      <div className="accounting-chart-scale"><span title={money(max, currency)}>{currency} {scaleLabel}</span><span>0</span></div>
      <div className="accounting-bar-chart" role="img" aria-label={`Monthly income and expenses in ${currency}. Exact values are in the table below.`}>{rows.map(row => <div className="accounting-bar-month" key={row.month}><div className="accounting-bar-pair"><div className="accounting-bar is-income" style={{height: `${Math.max(row.incomeMinor > 0 ? 1 : 0, row.incomeMinor / max * 100)}%`}} title={`${monthName(row.month)} income: ${money(row.incomeMinor, currency)}`} /><div className="accounting-bar is-expense" style={{height: `${Math.max(row.expenseMinor > 0 ? 1 : 0, row.expenseMinor / max * 100)}%`}} title={`${monthName(row.month)} expenses: ${money(row.expenseMinor, currency)}`} /></div><span>{monthName(row.month, true).split(' ')[0]}<small>{row.month.slice(2, 4)}</small></span></div>)}</div>
      <details className="accounting-chart-details"><summary>View monthly amounts</summary><div className="data-table-wrap"><table className="data-table"><thead><tr><th scope="col">Month</th><th scope="col" className="num">Income</th><th scope="col" className="num">Expenses</th><th scope="col" className="num">Net</th></tr></thead><tbody>{rows.map(row => <tr key={row.month}><td>{monthName(row.month, true)}</td><td className="num">{money(row.incomeMinor, currency)}</td><td className="num">{money(row.expenseMinor, currency)}</td><td className="num">{money(row.netMinor, currency)}</td></tr>)}</tbody></table></div></details>
    </>}
  </Panel>;
}

function SpendingChart({rows, currency, periodLabel, onSelect}: {rows: AccountingData['spending']; currency: string; periodLabel: string; onSelect: (category: string) => void}) {
  const total = rows.reduce((value, row) => value + row.amountMinor, 0);
  const topRows = rows.slice(0, 5);
  const rest = rows.slice(5).reduce((value, row) => value + row.amountMinor, 0);
  return <Panel title="Where your money goes" subtitle={periodLabel} className="accounting-spending">{!rows.length ? <Empty>No classified expenses in this period.</Empty> : <><div className="accounting-spending-total"><span>Classified spending</span><strong>{money(total, currency)}</strong></div><div className="accounting-spending-list">{topRows.map((row, i) => <button className="accounting-category-bar" key={row.category} onClick={() => onSelect(row.category)} title={`View ${row.category} transactions`}><span className="accounting-category-line"><span>{row.category}</span><strong>{money(row.amountMinor, currency)}</strong></span><span className="accounting-category-meter"><span style={{width: `${row.amountMinor / total * 100}%`, background: `var(--cat-${i + 1})`}} /></span><span className="accounting-category-percent">{(row.amountMinor / total * 100).toFixed(1)}%</span></button>)}</div>{rest > 0 && <div className="accounting-other-categories"><span>{rows.length - 5} other categories</span><strong>{money(rest, currency)}</strong></div>}</>}</Panel>;
}
