'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { IconClose, IconUpload } from '@/components/ui/icons';
import { Field, Notice, Badge } from '@/components/ui/primitives';
import { apiFetch, jsonInit } from '@/lib/api';
import { ENTRY_LABELS, dateName, localDate, minorFromInput, money, type Entry, type EntryType, type Wallet } from './types';
import type { AccountingImportPreview } from '@/domain/accounting';
import { isAccountingDate } from '@/domain/accounting';

function FormError({message}: {message: string}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.focus(); }, [message]);
  return <div ref={ref} tabIndex={-1}><Notice tone="negative">{message}</Notice></div>;
}

function Modal({ title, children, onClose, busy = false, wide = false }: {title: string; children: ReactNode; onClose: () => void; busy?: boolean; wide?: boolean}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const element = ref.current; element?.showModal(); return () => element?.close(); }, []);
  return <dialog ref={ref} className={`accounting-dialog${wide ? ' accounting-dialog--wide' : ''}`} aria-labelledby="accounting-dialog-title"
    onCancel={event => { if (busy) event.preventDefault(); }} onClose={event => {
      // StrictMode replays the effect: cleanup queues a close event, then setup
      // opens the dialog again. Ignore that stale event while it is open.
      if (!event.currentTarget.open) onClose();
    }}
    onClick={event => { if (!busy && event.target === event.currentTarget) ref.current?.close(); }}>
    <div className="accounting-dialog-head"><h2 id="accounting-dialog-title">{title}</h2><button className="btn btn-icon" type="button" aria-label="Close dialog" disabled={busy} onClick={() => ref.current?.close()}><IconClose /></button></div>
    {children}
  </dialog>;
}

export function EntryDialog({ entry, wallets, categories, initialWallet, onClose, onSaved }: { entry?: Entry; wallets: Wallet[]; categories: string[]; initialWallet?: string; onClose: () => void; onSaved: (message: string) => void }) {
  const [type, setType] = useState<EntryType>(entry?.type ?? 'expense');
  const [walletId, setWalletId] = useState(entry?.walletId ?? initialWallet ?? wallets[0]?.id ?? '');
  const [targetId, setTargetId] = useState(entry?.transferWalletId ?? '');
  const [date, setDate] = useState(entry?.date.slice(0, 10) ?? localDate());
  const [amount, setAmount] = useState(entry ? (Math.abs(entry.amountMinor) / 100).toFixed(2) : '');
  const [direction, setDirection] = useState(entry && entry.amountMinor > 0 ? 'in' : 'out');
  const [category, setCategory] = useState(entry?.category ?? '');
  const [note, setNote] = useState(entry?.note ?? '');
  const [withPerson, setWithPerson] = useState(entry?.withPerson ?? '');
  const [eventName, setEventName] = useState(entry?.event ?? '');
  const [members, setMembers] = useState(entry?.members ?? '');
  const [excludeFromReport, setExcludeFromReport] = useState(entry?.excludeFromReport ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const errorRef = useRef<HTMLDivElement>(null);
  const selectedWallet = wallets.find(w => w.id === walletId);
  const targets = wallets.filter(w => w.id !== walletId && w.currency === selectedWallet?.currency);
  const canKeepUnlinked = Boolean(entry?.source === 'import' && !entry.transferWalletId);
  const suggestedCategories = Array.from(new Set([...categories, 'Food & drink', 'Shopping', 'Transport', 'Bills & utilities', 'Health', 'Salary', 'Other income', 'Other expense'])).sort();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = minorFromInput(amount);
    const errors: Record<string, string> = {};
    if (value === null || value <= 0) errors.amount = 'Enter an amount greater than zero, with up to two decimal places.';
    if (!walletId) errors.walletId = 'Choose a wallet.';
    if (!isAccountingDate(date)) errors.date = 'Enter a valid date between 1900 and 2200.';
    if (!category.trim() && type !== 'transfer') errors.category = 'Enter a category.';
    if (type === 'transfer' && !targetId && !canKeepUnlinked) errors.transferWalletId = 'Choose the receiving wallet.';
    setFieldErrors(errors);
    if (Object.keys(errors).length) { setError('Check the highlighted fields.'); requestAnimationFrame(() => errorRef.current?.focus()); return; }
    setError(''); setBusy(true);
    const sign = type === 'income' ? 1 : type === 'expense' ? -1 : type === 'transfer' && targetId ? -1 : direction === 'in' ? 1 : -1;
    const result = await apiFetch('/api/accounting/transactions', jsonInit(entry ? 'PATCH' : 'POST', {
      ...(entry ? { id: entry.id } : {}), date, type, amountMinor: value! * sign, walletId,
      category: type === 'transfer' ? category.trim() || 'Transfer' : category.trim(), note: note.trim(),
      transferWalletId: type === 'transfer' ? targetId || null : null,
      withPerson: withPerson.trim(), event: eventName.trim(), members: members.trim(), excludeFromReport,
    }));
    setBusy(false);
    if (result.ok) { onSaved(`${entry ? 'Transaction updated' : 'Transaction added'} for ${dateName(date)}.`); onClose(); }
    else { setError(result.error); setFieldErrors(Object.fromEntries(Object.entries(result.fieldErrors ?? {}).map(([key, messages]) => [key === 'amountMinor' ? 'amount' : key, messages.join(' ')]))); requestAnimationFrame(() => errorRef.current?.focus()); }
  }
  const attrs = (name: string) => ({ 'aria-invalid': Boolean(fieldErrors[name]), 'aria-describedby': fieldErrors[name] ? `entry-${name}-err` : undefined });
  return <Modal title={entry ? 'Edit transaction' : 'Add transaction'} onClose={onClose} busy={busy}>
    <form onSubmit={submit} className="accounting-form">
      {error && <div ref={errorRef} tabIndex={-1}><Notice tone="negative">{error}</Notice></div>}
      <div className="accounting-type-picker" aria-label="Transaction type">{(Object.keys(ENTRY_LABELS) as EntryType[]).map(item => <button type="button" key={item} disabled={busy} aria-pressed={type === item} className={type === item ? 'is-selected' : ''} onClick={() => setType(item)}>{ENTRY_LABELS[item]}</button>)}</div>
      <div className="accounting-form-grid">
        <Field id="entry-amount" label={`Amount (${selectedWallet?.currency ?? 'THB'})`} required error={fieldErrors.amount}><input id="entry-amount" autoFocus inputMode="decimal" placeholder="0.00" value={amount} onChange={e => setAmount(e.target.value)} disabled={busy} {...attrs('amount')} /></Field>
        <Field id="entry-date" label="Date" required error={fieldErrors.date}><input id="entry-date" type="date" value={date} onChange={e => setDate(e.target.value)} disabled={busy} {...attrs('date')} /></Field>
        <Field id="entry-walletId" label={type === 'transfer' ? 'From wallet' : 'Wallet'} required error={fieldErrors.walletId}><select id="entry-walletId" value={walletId} onChange={e => { setWalletId(e.target.value); setTargetId(''); }} disabled={busy} {...attrs('walletId')}>{wallets.map(w => <option key={w.id} value={w.id}>{w.name} · {w.currency}</option>)}</select></Field>
        {type === 'transfer' ? <Field id="entry-transferWalletId" label="To wallet" required={!canKeepUnlinked} error={fieldErrors.transferWalletId}><select id="entry-transferWalletId" value={targetId} onChange={e => setTargetId(e.target.value)} disabled={busy} {...attrs('transferWalletId')}><option value="">{canKeepUnlinked ? 'Already recorded separately' : 'Select receiving wallet'}</option>{targets.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
          : <Field id="entry-category" label="Category" required error={fieldErrors.category}><input id="entry-category" list="accounting-categories" maxLength={120} value={category} onChange={e => setCategory(e.target.value)} disabled={busy} {...attrs('category')} /><datalist id="accounting-categories">{suggestedCategories.map(c => <option key={c} value={c} />)}</datalist></Field>}
        {(type === 'adjustment' || type === 'review' || (type === 'transfer' && canKeepUnlinked && !targetId)) && <Field id="entry-direction" label="Money direction"><select id="entry-direction" value={direction} onChange={e => setDirection(e.target.value)} disabled={busy}><option value="out">Money out</option><option value="in">Money in</option></select></Field>}
      </div>
      <Field id="entry-note" label="Note" hint="Optional"><textarea id="entry-note" rows={3} maxLength={4000} value={note} onChange={e => setNote(e.target.value)} disabled={busy} /></Field>
      <label className="accounting-exclusion"><input type="checkbox" checked={excludeFromReport} onChange={e => setExcludeFromReport(e.target.checked)} disabled={busy} /><span>Exclude from reports<small>Keep the wallet movement; leave this entry out of income, expense and trend totals.</small></span></label>
      <details className="accounting-entry-details" open={Boolean(withPerson || eventName || members) || undefined}><summary>People & event details</summary><div className="accounting-form-grid"><Field id="entry-with" label="With"><input id="entry-with" value={withPerson} onChange={e => setWithPerson(e.target.value)} maxLength={500} disabled={busy} /></Field><Field id="entry-event" label="Event"><input id="entry-event" value={eventName} onChange={e => setEventName(e.target.value)} maxLength={500} disabled={busy} /></Field><Field id="entry-members" label="Members"><input id="entry-members" value={members} onChange={e => setMembers(e.target.value)} maxLength={500} disabled={busy} /></Field></div></details>
      {type === 'transfer' && <p className="accounting-help">Transfers do not count as income or expenses.{canKeepUnlinked && !targetId ? ' This imported row keeps its original one-sided wallet movement. Use “Already recorded separately” when the other side is also in your imported history.' : ' A receiving wallet will be credited automatically. Only select one when that receiving movement is not already recorded.'}</p>}
      {type === 'review' && <p className="accounting-help">This entry affects the wallet balance. Classify it as income, expense, transfer or adjustment when you know its purpose.</p>}
      {type === 'adjustment' && <p className="accounting-help">Adjustments change the wallet balance without changing income or expenses.</p>}
      <div className="accounting-dialog-actions"><button className="btn btn-ghost" type="button" disabled={busy} onClick={onClose}>Cancel</button><button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : entry ? 'Save changes' : 'Add transaction'}</button></div>
    </form>
  </Modal>;
}

export function WalletDialog({ wallet, onClose, onSaved }: {wallet?: Wallet; onClose: () => void; onSaved: (message: string) => void}) {
  const [name, setName] = useState(wallet?.name ?? '');
  const [currency, setCurrency] = useState(wallet?.currency ?? 'THB');
  const [opening, setOpening] = useState(((wallet?.openingBalanceMinor ?? 0) / 100).toFixed(2));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); const value = minorFromInput(opening);
    if (value === null) { setError('Enter an opening balance with up to two decimal places.'); return; }
    setBusy(true); setError('');
    const result = await apiFetch('/api/accounting/wallets', jsonInit(wallet ? 'PATCH' : 'POST', { ...(wallet ? { id: wallet.id } : {}), name: name.trim(), currency, openingBalanceMinor: value }));
    setBusy(false);
    if (result.ok) { onSaved(wallet ? 'Wallet updated.' : 'Wallet created.'); onClose(); } else setError(result.error);
  }
  return <Modal title={wallet ? 'Edit wallet' : 'Create wallet'} onClose={onClose} busy={busy}><form onSubmit={submit} className="accounting-form">
    {error && <FormError message={error} />}
    <Field id="wallet-name" label="Wallet name" required><input id="wallet-name" autoFocus required maxLength={100} value={name} onChange={e => setName(e.target.value)} disabled={busy} placeholder="e.g. Cash or daily spending" /></Field>
    <div className="accounting-form-grid"><Field id="wallet-currency" label="Currency" hint={wallet ? 'Currency stays fixed for this wallet.' : 'Reports keep currencies separate.'}><select id="wallet-currency" value={currency} onChange={e => setCurrency(e.target.value)} disabled={busy || Boolean(wallet)}>{Array.from(new Set(['THB', 'USD', 'EUR', 'GBP', 'JPY', 'SGD', 'HKD', 'AUD', 'CNY', currency])).map(c => <option key={c}>{c}</option>)}</select></Field>
    <Field id="wallet-opening" label="Opening balance" hint="Balance before the first recorded transaction; zero if unknown."><input id="wallet-opening" inputMode="decimal" value={opening} onChange={e => setOpening(e.target.value)} disabled={busy} required /></Field></div>
    <p className="accounting-help">Recorded balance = opening balance + all recorded wallet movements. Check it against your bank or cash balance before relying on it.</p>
    <div className="accounting-dialog-actions"><button className="btn btn-ghost" type="button" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : wallet ? 'Save wallet' : 'Create wallet'}</button></div>
  </form></Modal>;
}

export function DeleteDialog({ entry, currency, onClose, onSaved }: { entry: Entry; currency: string; onClose: () => void; onSaved: (message: string) => void }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function remove() {
    setBusy(true); const result = await apiFetch('/api/accounting/transactions', jsonInit('DELETE', { id: entry.id })); setBusy(false);
    if (result.ok) { onSaved('Transaction deleted.'); onClose(); } else setError(result.error);
  }
  return <Modal title="Delete transaction?" onClose={onClose} busy={busy}><div className="accounting-form">
    {error && <FormError message={error} />}<p>{entry.category} · {dateName(entry.date)} · <strong className="accounting-money">{money(entry.amountMinor, currency)}</strong></p>
    <p className="accounting-help">This removes the entry from your ledger and updates the wallet balance.{entry.transferWalletId ? ' Both wallets will be updated.' : ''}</p>
    <div className="accounting-dialog-actions"><button className="btn btn-ghost" type="button" onClick={onClose} disabled={busy}>Keep transaction</button><button className="btn btn-danger" type="button" disabled={busy} onClick={remove}>{busy ? 'Deleting…' : 'Delete transaction'}</button></div>
  </div></Modal>;
}

export function ImportDialog({ onClose, onSaved }: {onClose: () => void; onSaved: (message: string) => void}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<AccountingImportPreview | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function importFile(mode: 'preview' | 'confirm') {
    if (!file) return;
    setBusy(true); setError('');
    const body = new FormData(); body.set('file', file); body.set('mode', mode);
    if (mode === 'confirm' && preview) body.set('fingerprint', preview.fingerprint);
    const result = await apiFetch<AccountingImportPreview>('/api/accounting/import', {method: 'POST', body});
    setBusy(false);
    if (!result.ok) { setError(result.error); return; }
    if (mode === 'preview') setPreview(result.data);
    else { onSaved(result.message ?? 'Transaction history imported. Your ledger has been updated.'); onClose(); }
  }
  return <Modal title="Import transaction history" onClose={onClose} busy={busy} wide><div className="accounting-form">
    <p className="accounting-help">Choose your Money Lover CSV or Excel export. Excel imports use the Transactions sheet, including report exclusions and people or event details.</p>
    {error && <FormError message={error} />}
    <label className="accounting-file" htmlFor="accounting-csv"><IconUpload size={28} /><strong>{file?.name ?? 'Choose a CSV or Excel file'}</strong><span>Money Lover export · CSV, TSV or XLSX · kept on this computer</span><input id="accounting-csv" type="file" accept=".csv,.tsv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={busy} onChange={e => { setFile(e.target.files?.[0] ?? null); setPreview(null); setError(''); }} /></label>
    {preview && <div className="accounting-import-preview">
      <div className="accounting-import-stats"><div><strong>{preview.totalRows?.toLocaleString()}</strong><span>Rows in file</span></div><div><strong>{preview.newRows?.toLocaleString()}</strong><span>To import</span></div><div><strong>{preview.duplicateRows?.toLocaleString()}</strong><span>Already imported</span></div></div>
      {preview.updatedRows > 0 && <Notice tone="info">{preview.updatedRows.toLocaleString()} matching entries will receive details from this more complete export.</Notice>}
      {preview.dateFrom && preview.dateTo && <p>{dateName(preview.dateFrom)} – {dateName(preview.dateTo)}</p>}
      {(preview.reviewCount ?? 0) > 0 && <Notice tone="warning">{preview.reviewCount.toLocaleString()} entries need classification. They affect wallet balances and stay outside income and expense totals until reviewed.</Notice>}
      {preview.walletsToCreate.length > 0 && <div className="accounting-wallet-tags">{preview.walletsToCreate.map((w, i) => <Badge key={`${w.name}-${i}`}>New wallet: {w.name} · {w.currency}</Badge>)}</div>}
      {preview.totals.length > 0 && <div className="data-table-wrap"><table className="data-table"><caption className="accounting-preview-caption">File totals · all wallet movements</caption><thead><tr><th scope="col">Currency</th><th scope="col" className="num">Money in</th><th scope="col" className="num">Money out</th><th scope="col" className="num">Net movement</th></tr></thead><tbody>{preview.totals.map(total => <tr key={total.currency}><td>{total.currency}</td><td className="num">{money(total.inflowMinor, total.currency)}</td><td className="num">{money(total.outflowMinor, total.currency)}</td><td className="num">{money(total.netMinor, total.currency)}</td></tr>)}</tbody></table></div>}
      {preview.sample.length > 0 && <details className="accounting-entry-details"><summary>Preview sample transactions</summary><div className="data-table-wrap"><table className="data-table"><thead><tr><th scope="col">Date</th><th scope="col">Category</th><th scope="col">Wallet</th><th scope="col">Type</th><th scope="col" className="num">Amount</th></tr></thead><tbody>{preview.sample.map((row, i) => <tr key={`${row.sourceId}-${i}`}><td>{dateName(row.date)}</td><td>{row.category}</td><td>{row.wallet}</td><td>{ENTRY_LABELS[row.type]}</td><td className="num">{money(row.amountMinor, row.currency)}</td></tr>)}</tbody></table></div></details>}
      {preview.errors.length > 0 && <Notice tone="negative" title="Resolve these rows before importing"><ul className="accounting-import-warnings">{preview.errors.map((error, i) => <li key={i}>{error}</li>)}</ul></Notice>}
      {preview.warnings?.length > 0 && <ul className="accounting-import-warnings">{preview.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
      <p className="accounting-help">Reimporting the same history skips previously imported rows. Repeated entries within the original file are preserved.</p>
    </div>}
    <div className="accounting-dialog-actions"><button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>{preview ? <button type="button" className="btn btn-primary" onClick={() => importFile('confirm')} disabled={busy || (preview.newRows === 0 && preview.updatedRows === 0) || preview.errors.length > 0}>{busy ? 'Importing…' : preview.updatedRows > 0 ? 'Import and update ledger' : `Import ${preview.newRows?.toLocaleString()} transactions`}</button> : <button type="button" className="btn btn-primary" onClick={() => importFile('preview')} disabled={busy || !file}>{busy ? 'Reading file…' : 'Preview import'}</button>}</div>
  </div></Modal>;
}
