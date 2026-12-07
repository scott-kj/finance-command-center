# Arrietty — review of the current system

**Revision:** 0.2 · **Date:** 7 December 2026 · **Status:** Design analysis; implementation awaiting approval

[Visual pitch](pitch.html) · [System specification](specification.md)

The owner supplied nine screenshots of the current Money Lover experience and asked us to observe its features and improve them. This review records visible evidence, preserves useful workflows and proposes desktop improvements. Screenshots are partial views: an icon or label alone does not prove how the underlying function behaves. No screenshots, account names, transaction notes or personal amounts are reproduced in this public document.

## 1. Observed features and proposed improvements

| Reference | What is visible | Preserve | Improve for Arrietty on PC | Requirement |
|---|---|---|---|---|
| Screenshot 1 — Home | Total balance, an eye icon, search, notifications, wallet shortcuts, a category insight with average/comparison language, monthly report and Add transaction. | Quick overview, access to wallets and entry, privacy control. | A compact overview with separately labeled cash/assets, card debt and net ledger balance per currency; a privacy mask; clear report period and data-coverage status. Keep entry action in a stable toolbar. | FR-15, FR-18, FR-22 |
| Screenshot 4 — My Wallets | Total selection, included/excluded wallet sections, individual balances and negative card-like balances; edit control. | Explicit wallet selection and excluded-wallet visibility. | Distinguish inclusion in combined balance from inclusion in the default report scope. Use wallet type/currency badges, amount-owed labels, named scopes and archive states. Never hide or delete excluded history. | FR-02, FR-19 |
| Screenshot 5 — Monthly report | Month selection, calendar control, opening/ending balances, income/expense/net and category reports. | Monthly reporting and opening/ending context. | A persistent period/wallet/currency filter bar and an opening-to-ending balance bridge. Explain differences between reported net income and wallet movement. | FR-06, FR-18 |
| Screenshot 2 — Annual report | Year navigation, opening/ending balances, income versus expenses, net and category charts. | The same reporting structure at annual scale. | One date-range model for month, year, year-to-date and custom periods, with explicit start/end and as-of dates. Preserve filters while changing report view. | FR-06, FR-20 |
| Screenshot 7 — Income breakdown | Income total, Breakdown/Trend switch, category doughnut, percentages and exact category amounts. | Income category analysis with a route to detail. | Give Income the same filters, ranked bars, exact table and transaction drill-down as Expense. Charts use text labels rather than category icons alone. | FR-07, FR-08, FR-20 |
| Screenshot 6 — Income trend | Monthly columns and exact monthly rows under a year selector. | Time-series view and month-level detail. | Display aligned income/expense trend data and a complete table; clicking a month narrows the period without losing wallet/currency scope. | FR-20 |
| Screenshot 8 — Expense breakdown | Expense total, monthly average, category shares and ranked category rows. | Category totals, ranking and shares. | Prefer horizontal bars and a searchable table for many categories; show gross purchases, refunds and net expense. A visual grouping of small categories must not reclassify records into an actual Other category. | FR-07, FR-08, FR-21 |
| Screenshot 3 — Expense trend | Monthly bars/list, an annual total and monthly average; later months have zero or no visible bars. | Trend and averaging controls. | State the average denominator. Distinguish future periods, elapsed periods with no entries and periods explicitly confirmed complete. Flag incomplete/unknown coverage without calling it zero spending. | FR-20, FR-21 |
| Screenshot 9 — Wallet transactions | Selected wallet, balance, year navigation, gross inflow/outflow/net movement, grouped transactions with notes, search and Add transaction. | Wallet ledger, grouping, search and period totals. | A desktop table with optional month grouping, keyboard search, filters and a detail pane. Show report contribution beside wallet movement so transfers and exclusions are understandable. | FR-05, FR-08, FR-18 |

## 2. Three distinctions the interface must explain

### Balance movement and report net income

Opening-to-ending balance change and reported income less expenses need not match. Wallet movements may include transfers, principal, adjustments or report-excluded entries. The screenshots show both kinds of figures, but do not establish the reason for any difference in this particular history. Arrietty should show a reconciliation rather than imply that a difference is an application error.

Illustrative **synthetic** case for one currency and a fixed wallet scope:

| Item | THB |
|---|---:|
| Opening ledger balance | 40,000.00 |
| Included income | +60,000.00 |
| Included expenses, after refunds | −28,500.00 |
| Transfer into the selected scope | +8,000.00 |
| Report-excluded expense movement | −3,000.00 |
| Ending ledger balance | **76,500.00** |

Reported net income is THB 31,500.00. Net wallet movement is THB 36,500.00. The THB 5,000.00 difference is explained by the two non-reporting movements. Transfers between two selected wallets of the same currency cancel; transfers across the selected boundary do not. No THB and USD amounts are combined.

### Three different kinds of exclusion

1. **Wallet balance inclusion:** which wallets contribute to the displayed combined Accounting balance.
2. **Report wallet scope:** which wallets' report allocations are being analyzed now; a separate saved default may be used.
3. **Transaction report exclusion:** a particular entry is omitted from income/expense totals while its wallet movement remains recorded.

Archiving a wallet is a fourth, separate lifecycle action. The interface must show each setting by name and explain its effect. A report's selected wallet scope remains visible in its summary and export.

### No entries, incomplete history and zero spending

A blank or zero month in a chart only establishes that no qualifying transactions are shown in that view. It does not prove the user spent nothing or that an import is complete. Arrietty should show the last recorded date as a freshness indicator and keep a separate user-confirmed coverage period. Future months are labeled Future; elapsed periods without records are labeled No entries, with coverage status available. Zero can be shown as a calculated total while the explanatory label remains precise.

Average and comparison labels must state the denominator and period. A percentage change from a zero comparison amount is undefined and should be shown as “No comparable percentage,” with the absolute difference available. Refund-heavy periods may have negative net expenses; do not hide the sign or force those amounts into a positive pie chart.

## 3. Desktop screen proposal

- **Overview:** current scoped balances, selected-period income/expense/net, data coverage and review count. Hide monetary figures for privacy without changing filters or records.
- **Reports:** persistent scope/date/currency controls; Income / Expense / Both; Breakdown / Trend; exact category/month table and an adjacent transaction detail pane.
- **Transactions:** searchable table with optional month grouping, visible source/review/exclusion state, signed wallet movement and report contribution.
- **Wallets:** typed accounts, native currencies, amount owed where appropriate, separate balance/report-default settings and archived-wallet visibility.
- **Categories and Imports:** reviewed new taxonomy, mapping preview, original source labels and conflict explanations.

Use the existing Finance Command Center design language. The improvement is in desktop information density, consistent scope and explainable numbers. The mobile reference does not change the confirmed PC-only target.

## 4. What is not established by the screenshots

Budget and notification controls are visible, but their setup and behavior are not shown. Receipt handling, automatic bank sync, recurring rules, loan calculations, export settings and precise custom-calendar options are not demonstrated. These are not silently added to scope. Budgets and automated reminders remain deferred unless the owner chooses to add them.

The new category taxonomy remains a proposal. The screenshots do not approve individual historical mappings or authorize copying personal financial data into the public repository.

## 5. Revision outcome

Draft 0.2 adds explicit wallet scopes, a balance reconciliation bridge, symmetric income/expense breakdown and trends, clear averages/data-coverage semantics, a privacy mask and a desktop transaction workspace to the design proposal. These changes require the same explicit user approval as the rest of Arrietty. No application or financial-record changes are performed by this review.
