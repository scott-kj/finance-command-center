# Arrietty — Accounting requirements and design proposal

**Revision:** 0.2 · **Date:** 7 December 2026 · **Status:** Draft for user review; implementation not approved

[Visual pitch](pitch.html) · [Current-system feature review](feature-review.md) · [GitHub tracking issue](https://github.com/scott-kj/finance-command-center/issues/3)

Arrietty is the working name for the Accounting addition to Finance Command Center. The release number will be chosen after approval. This document proposes the system to build; it does not describe features already accepted or released. The earlier Accounting prototype in draft PR #2 is reference material. Reuse requires checking it against this specification.

## 1. What the user needs

The main question is: **How much did I spend during a particular period, and on which categories?** Arrietty should also explain income over that period and the transactions behind each total.

### Confirmed requirements

| ID | User requirement | Source |
|---|---|---|
| UR-01 | Accounting is part of Finance Command Center, rather than a separate product. | User, 7 Dec 2026 |
| UR-02 | Track personal income and expenses; report by selected period and category. | User, 7 Dec 2026 |
| UR-03 | One owner uses the program on a PC. | User, 7 Dec 2026 |
| UR-04 | Support both manual entry and file imports. | User, 7 Dec 2026 |
| UR-05 | Support multiple cash, bank, credit-card and e-wallet accounts. | User, 7 Dec 2026 |
| UR-06 | Support THB and USD. | User, 7 Dec 2026 |
| UR-07 | Create a new category structure and map historical categories into it. | User, 7 Dec 2026 |
| UR-08 | Keep Accounting reports separate from existing Finance Command Center balances and planning. | User, 7 Dec 2026 |
| UR-09 | Flag uncertain imported entries and exclude them from income/expense reports until reviewed. | Earlier explicit user choice |
| UR-10 | Present requirements, architecture and UX/UI before development; track work on GitHub and obtain approval first. | User, 5 Dec 2026 |
| UR-11 | Observe the supplied current-system screenshots and improve their features and workflows for Arrietty. | User, 7 Dec 2026 |

### Proposed first-release scope

Manual transaction entry and corrections; Money Lover CSV/TSV and XLSX imports; wallet and category management; a review queue; period/category reports with transaction drill-down; CSV/XLSX report exports; backups and recoverable import batches. Windows x64 is the proposed PC target, matching the existing supported desktop application.

Revision 0.2 adds wallet inclusion settings, opening-to-ending balance reconciliation, symmetric income/expense breakdown and trends, explicit averages/data coverage, a privacy mask and desktop ledger navigation. These changes respond to the supplied screenshots; see the feature review for observed evidence and the distinction between visible controls and unverified behavior.

Budgets, recurring-payment automation, bank connections, receipt OCR, household accounts, mobile/cloud sync, investment valuation and tax filing are outside this proposed release. A combined THB-equivalent report is deferred until an exchange-rate policy is approved. These exclusions keep the first release focused on the confirmed reporting need.

## 2. User journeys

1. **Answer a spending question:** Open Accounting → Reports → choose start/end dates, currency and wallets → read income, expenses and net → select a category → inspect its contributing transactions → export the same filtered report.
2. **Record a purchase:** Add transaction → Expense → enter date, wallet, amount and category → optionally add a note → save → see the entry and revised report immediately.
3. **Bring in history:** Choose a file → inspect detected columns/dates/currencies → map wallets and old categories → review duplicate and uncertain rows → confirm the preview → inspect the result and remaining review queue.
4. **Correct a record:** Find the transaction → inspect its source and change history → edit or void it with confirmation → see the affected report recalculate. Preserve the original source record.
5. **Record a transfer:** Choose source and destination wallets → enter the sent amount and, for different currencies, the received amount → optionally record a separate fee → save both sides together. The transfer itself does not become income or spending.

## 3. Functional system requirements

All acceptance criteria below are **proposed**, pending approval of this revision. They provide the later development and test checklist.

| ID | Requirement | Acceptance criterion |
|---|---|---|
| FR-01 | Provide an Accounting area inside the existing desktop navigation. | Open it without a separate login/product. Creating or importing accounting records changes no planning, portfolio, tax or existing balance-sheet records. |
| FR-02 | Manage the four wallet types in THB or USD. | Each wallet has a name, type and one currency. Renaming or archiving preserves history. Changing currency after activity requires a new wallet. |
| FR-03 | Create income and expense entries. | Require date, type, wallet, positive amount and an active category of the correct type. Wallet supplies currency. Reject invalid fields; successful saves survive restart. Prevent accidental duplicate submission. |
| FR-04 | Support explicit transfer, refund and adjustment workflows. | Apply the rules in section 4. Save both transfer movements atomically. Show these types distinctly in the transaction list. |
| FR-05 | Search, filter and correct history. | Filter by date, wallet, currency, category, type, review state and text. Sorting or pagination never changes totals. Corrections and voids retain local change history. |
| FR-06 | Report on any inclusive date range. | Presets and custom dates use the same calculation. Include both boundary dates. Invalid ranges show errors; empty results show zero totals and a clear empty state. |
| FR-07 | Report expenses and income by category. | Parent categories roll up their children exactly once. Category amounts reconcile to the selected report total. A missing classification remains visible in Review and is not silently dropped. |
| FR-08 | Explain each reported amount. | Selecting a category opens its underlying transactions with the same period, currency, wallet and inclusion filters. Their amounts sum to the selected figure. Refunds are visible as reductions. |
| FR-09 | Import Money Lover CSV/TSV and XLSX. | Support the supplied export structures, Thai/English text and common UTF-8/UTF-16 encodings. Use transaction sheets, not income/expense summary sheets. Show row-level validation and preserve source dates, text and metadata. |
| FR-10 | Preview and confirm imports. | Before a write, show source row count, valid/new/duplicate/uncertain/error counts and amounts by currency, plus category/wallet mappings. Blocking errors must be corrected or explicitly omitted; omitted rows remain listed in the result. Cancellation changes nothing. |
| FR-11 | Reconcile repeated and overlapping imports. | Importing unchanged files twice adds no extra activity. Preserve legitimate identical purchases. Matching richer source records may add metadata without overwriting later user changes or duplicating transactions. Surface ambiguous matches for review. |
| FR-12 | Map history to the new category structure. | Preserve original source category and the mapping version. A mapping preview shows affected entries. Ambiguous categories may require row-level review; a user override is protected from later reimports. |
| FR-13 | Provide a review queue. | Show why each item needs review and allow classification, exclusion or correction. Unresolved items remain excluded from income/expense totals, but known wallet movements remain in ledger balances. Display unresolved counts and totals separately by currency. |
| FR-14 | Export the selected report and its detail. | Proposed CSV and XLSX output records period, currency, wallet/category filters, inclusion rules, generation time, category totals and contributing transactions. Detail reconciles to totals. Export only after a user action. |
| FR-15 | Show Accounting wallet balances. | Calculate each wallet from its dated opening balance and subsequent recorded movements. Distinguish current and selected-end-date balance. Credit cards show amount owed or a credit balance; available credit/credit limits are not modeled. These are ledger balances, not bank-verified balances or FCC balance-sheet values. |
| FR-16 | Back up and recover data. | Take a consistent backup before migration. Provide restore preview/confirmation and a tested recovery path. Import undo removes only that batch's attributable changes; if later edits or other imports depend on a record, require a dependency/conflict preview rather than silently erasing it. |
| FR-17 | Maintain categories. | Add, rename, reorder and archive categories, with at most two levels initially. Referenced categories cannot disappear through deletion. Reparenting/merging shows the impact on historical reports and requires confirmation. |
| FR-18 | Reconcile scoped wallet movement to opening/ending balances. | For one currency and explicit wallet scope, opening immediately before the start date plus signed movements through the end date equals closing. Show report net, other report categories if filtered, scope-boundary transfers, principal, adjustments, excluded and review movements in disjoint buckets. Each component drills into its records. Gross inflow/outflow is labeled wallet movement, not income/expenses. Flag unresolved or unexplained differences. |
| FR-19 | Separate wallet balance inclusion from default report scope. | Independent wallet flags control default combined-balance membership and default report membership. Explicit selection can override wallet defaults but never transaction exclusions or review rules. Changes modify no historical records. Excluded and archived wallets remain discoverable; the effective wallet scope appears in the report/export. |
| FR-20 | Offer Income / Expense / Both and Breakdown / Trend views. | All views use the same period, wallet scope, currency and inclusion rules. Category bars/ranked tables and monthly trend tables reconcile to the corresponding total. Selecting a month or category preserves the remaining scope. Do not relabel visually grouped small categories as actual Other transactions. |
| FR-21 | Explain averages, coverage and as-of dates. | Default monthly average uses complete calendar months within the selection and through the as-of date, with coverage confirmed for every selected wallet. Include confirmed zero-activity months. Unknown coverage makes the default average unavailable; an explicitly chosen recorded-only average remains possible. Show exact numerator period and denominator. Partial months are marked month-to-date; future dates and past periods with unknown coverage have distinct labels. |
| FR-22 | Provide a privacy mask and desktop overview. | A visible Hide amounts control masks financial figures across overview, wallet cards, charts, tooltips, tables and screen-reader text; no amounts leak through a secondary view. It changes no data. Export is an explicit action and explains that the exported amounts are unmasked. The mask is a presentation control, not encryption. |
| FR-23 | Propose period comparison after the core report views. | Optional first-release enhancement: user sees both explicit date ranges, the same wallet/category/currency scope, absolute change and percentage change. A zero comparison amount yields no percentage; incomplete coverage is disclosed. This enhancement may be deferred without blocking the core release. |

### Proposed report formulas

For one selected currency and filter set:

- **Income** = included income minus explicit income reversals.
- **Expenses** = included purchases/charges minus included refunds in their expense categories.
- **Net** = Income − Expenses. Label this as the difference between recorded income and expenses; it is not a bank balance.
- **Category total** = the sum of contributing report items; parent totals include child totals once.
- **Wallet balance at date D** = opening amount effective on/before D + signed wallet movements after the opening cutoff and through D. An opening amount represents the balance immediately before activity on its opening date, so that date's movements are included. Imports before that cutoff require revising the opening setup or explicit review, avoiding double counting.

Transfers, opening balances, principal movements, balance adjustments, unresolved items and source-marked report exclusions are outside income/expense totals. Amounts remain visible in the ledger and explanatory sections where relevant.

For a selected set of wallets in one currency, same-currency transfers wholly inside that set cancel in the combined balance. A transfer with only one selected side crosses the scope boundary and remains a signed movement. THB/USD transfer sides belong to separate currency reports and never cancel unlike currencies. A credit-card liability contributes its signed ledger amount once; do not subtract the displayed amount owed a second time.

Category filtering does not alter opening or closing wallet balances. When a bridge starts from category-filtered report net, add a separate Other report categories bucket. Every movement or split component belongs to exactly one bridge bucket; overlapping review/exclusion reasons must not count it twice. A residual difference is visible as Reconciliation incomplete and is never repaired through an invented transaction.

### Dates, averages and completeness

Keep selected period, effective as-of date, latest recorded transaction, coverage status and report-generation time separate. Defaults use the PC's local date; reports disclose the cutoff. Future-dated entries remain visible in history but sit outside actual-through-as-of reports, with an explicit future-record count. Historical periods use the selected end date if earlier than the as-of date.

Coverage is a user-confirmed wallet/date interval with provenance; it is not inferred from an export filename, last transaction date or empty month. Recorded totals include known records even with unknown coverage, labeled accordingly. A confirmed complete empty month shows zero; an unconfirmed empty month shows No entries — coverage unknown. A future month shows Beyond as-of date.

For monthly averages, list the eligible complete calendar months and divide their included total by their count, including confirmed zero months. Do not silently omit an unknown month. The user may explicitly request a recorded-only average with a coverage warning. A daily average states its included numerator and inclusive calendar-day denominator; partial/current periods are labeled. Synthetic examples: confirmed October–November expenses of THB 55,500 across two complete months yield THB 27,750/month; confirmed November spending of THB 28,500 across 30 calendar days yields THB 950/day. These are illustrative values, not the owner's history.

## 4. Financial and data rules to approve

These are product behavior proposals, not financial or tax advice.

| Case | Proposed behavior | Reason and example |
|---|---|---|
| Two currencies | Report THB and USD separately; do not sum them or fetch exchange rates automatically. | THB 1,000 plus USD 20 has no single total without an explicit valuation policy. |
| Ordinary entry | Recognize income/expense on its recorded transaction date, using currency-specific amounts with two decimal places. | The same selected dates produce the same report. Use integer minor units internally. |
| Credit-card purchase | Count the purchase as expense on purchase date and increase the card amount owed. | Paying THB 1,200 on a card records one THB 1,200 expense. |
| Credit-card repayment | Treat cash/bank-to-card repayment as a transfer, reducing cash and amount owed. Interest/fees are separate expenses. | Repaying the THB 1,200 above does not add another expense. |
| Refund | Reduce the original expense category on the refund date; optionally link the original purchase. | A THB 200 refund reduces that period's spending by THB 200, even if the purchase was earlier. Show negative category totals when warranted. |
| Same-currency transfer | Save equal and opposite wallet movements in one event; exclude both from income/expense reports. | THB 500 bank → cash changes location, not spending. |
| THB/USD transfer | Require the actual sent and received amounts. Store both currencies, with an optional derived reference rate. Record any fee explicitly as expense. | THB 3,500 sent and USD 100 received is one transfer, not income of USD 100. Do not infer an FX gain or loss. |
| Loan/investment movements | Keep principal out of income/expense totals. Interest, dividends and explicit fees can use approved categories. | Mixed principal/interest records require a reviewed breakdown; unknown breakdowns remain in Review. Full loan/portfolio accounting is deferred. |
| Split transaction | Permit a reviewed allocation of one recorded movement into reportable amounts and non-reportable principal when necessary. | Allocation amounts must reconcile to the movement in its currency. The initial entry form stays simple; use “Split” only when needed. |
| Source report exclusion | Preserve it independently of category and type. | Reclassifying a source-excluded entry does not silently make it reportable. |
| Editing and import | Keep original imported fields, editable normalized fields and local revisions separately. | A corrected category is not reverted by importing the same history again. |
| Dates | Use calendar dates, displayed unambiguously; interpret the supplied DD/MM/YYYY format explicitly. | No timezone conversion of a date-only expense. Do not silently assume US month/day ordering. |

Missing information stays visible. An uncertain transaction should not become “Other” merely to make the report appear complete.

## 5. Proposed new category structure

This is a starting taxonomy for review. Each root can have children. Categories classify the **purpose** of income/spending; wallets classify **where** money moves. Keep those dimensions separate.

| Code | Expense root | Example children |
|---|---|---|
| E01 | Food & groceries | Groceries; Dining; Coffee & snacks |
| E02 | Home & utilities | Rent; Electricity & water; Internet & phone; Maintenance |
| E03 | Transport | Public transport; Fuel; Parking & tolls; Vehicle service |
| E04 | Health & care | Medical; Pharmacy; Personal care |
| E05 | Shopping & personal | Clothing; Electronics; Household purchases |
| E06 | Leisure & travel | Entertainment; Subscriptions; Accommodation; Activities |
| E07 | Education | Books; Courses; Tuition |
| E08 | Family & giving | Family support; Gifts; Donations |
| E09 | Insurance | Health; Life; Property & vehicle |
| E10 | Taxes & fees | Taxes; Bank/card fees; Interest expense |
| E11 | Other reviewed expenses | An explicit user-approved remainder; never automatic for uncertain rows |

| Code | Income root | Example children |
|---|---|---|
| I01 | Employment | Salary; Bonus; Allowances |
| I02 | Independent work | Freelance; Side business |
| I03 | Property income | Rent; Other reviewed property income |
| I04 | Investment income | Interest; Dividends; Reviewed distributions |
| I05 | Gifts & support | Gifts received; Family support |
| I06 | Other reviewed income | Explicitly reviewed income outside the roots above |

Transfers, opening balances, debt/investment principal and adjustments are transaction types, not ordinary income/expense categories. Refunds return to the relevant expense category. Investment redemption is not automatically investment income.

### Historical mapping workflow

Keep a read-only source snapshot → propose source-category-to-target mappings → show affected transaction counts → inspect ambiguous categories at transaction level → approve mappings → apply a versioned import. Preserve source exclusions and provenance throughout. A category with mixed meanings must not receive one blanket mapping.

The private mapping-review companion contains source category names and tentative suggestions from the supplied history. It stays outside the public repository. This pitch uses synthetic examples only; no mapping has been applied to user data.

## 6. Architecture proposal

Reuse the existing desktop platform: **Electron shell → local Next.js application/API → domain services → local SQLite**. This is a proposal based on the repository's current architecture, not a commitment to reuse the earlier Accounting implementation unchanged.

```mermaid
flowchart TB
  User[Owner on Windows PC] --> Shell[Finance Command Center desktop]
  Shell --> UI[Accounting screens]
  UI --> API[Local Accounting API]
  API --> Entry[Transaction and wallet service]
  API --> Report[Shared report query and aggregation]
  Files[CSV / TSV / XLSX] --> Parse[Parse and validate]
  Parse --> Stage[Preview, map and resolve duplicates]
  Stage --> Confirm[Explicit import confirmation]
  Confirm --> Entry
  Entry --> Ledger[(Accounting ledger and audit history)]
  Ledger --> Report
  Report --> UI
  Report --> Export[Explicit report export]
  Ledger --> Backup[Consistent backup / restore]
  Shell --> Existing[Existing FCC planning and balances]
  Existing --> ExistingDB[(Existing FCC tables)]
```

**Integration boundary:** share navigation, visual components, desktop lifecycle and the existing database infrastructure. Accounting services own only their ledger tables. Accounting writes do not invoke planning recalculation, replace existing workbook planning rows, or update FCC balance-sheet values. The API response and UI must not imply those figures reconcile automatically.

### Responsibilities

| Component | Responsibility |
|---|---|
| UI | Collect input, present validation, report filters and source explanations. No separate financial formula implementation in components. |
| Domain rules | Money precision, transaction types, allocation validation, inclusion rules, currency separation and report formulas. |
| Import adapters | Parse each export format, preserve raw values, normalize dates/text, identify overlapping occurrences and propose mappings. |
| Ledger service | Atomic saves, paired transfers, local revisions, import batches and conflict-safe recovery. |
| Report service | Use one filtered set of report items for summaries, category totals, drill-down and exports. |
| Storage | Additive schema migrations, consistent backups and indexes by date/wallet/category/import identity. |

### Conceptual data model

This describes responsibilities and relationships; final column names/migrations follow approval.

| Entity | Key information and relationships |
|---|---|
| Wallet | ID, name, one type/currency, dated opening balance, archive state, independent includeInBalanceTotal and includeInReportsByDefault flags. |
| Category | Stable ID, income/expense family, optional parent, display name and archive state. Renames retain identity. |
| Transaction | Effective date, kind, review/exclusion state, note, source, optional refund/reversal link and revision. |
| Wallet movement | Transaction → wallet → signed amount in wallet currency. Ordinary entries have one; transfers have two. |
| Report allocation | Transaction → owning wallet movement → category → report amount/currency. Its wallet/currency derive from that movement, so wallet filters select it once. Expenses and refunds have opposite report signs. Supports reviewed splits without duplicating wallet movement. |
| Import batch/source record | Source fingerprint, row occurrence identity, immutable source fields, detected schema, preview/result counts and link to normalized transaction. Multiple sources may enrich one transaction. |
| Category mapping | Source category/context, proposed target, review state and approved mapping version. |
| Change record | Local action, timestamp, before/after revision and batch relationship for edit history and safe undo. |
| Coverage interval | Wallet, start/end dates, complete/unknown state, confirming action and provenance; supports explicit completeness and average denominators without treating missing rows as zero activity. |
| Report selection | Effective date range, as-of date, explicit wallet IDs, currency, category, income/expense view, comparison period and coverage/average mode. Exports preserve this selection rather than silently adopting later wallet defaults. |

Every report allocation belongs to exactly one wallet movement. For example, a transfer fee paid from the source bank account belongs only to that bank wallet's expense report, never to the receiving wallet. Split allocations share their originating movement and reconcile to its reportable and non-reportable portions.

Do not identify imports solely by export row number: different exports may renumber rows. Combine validated source identity, business fields and occurrence counts; preserve legitimate repeated transactions. Manual edits must not erase original import identity. Ambiguous cross-source matches require review. Undo must inspect all source links: removing one batch does not remove a transaction still supported by another import or erase that import's metadata. Conflicted rows are preserved until the user approves an explicit resolution.

### Tradeoffs

- Reusing the local desktop stack limits installation and maintenance changes; synchronization and multi-device access remain outside scope.
- Separate reports prevent double counting existing planning data, but the user must interpret Accounting and FCC totals as different views.
- Source preservation, local revisions and import batches add storage and implementation work; they make mapping review and recovery explainable.
- Separate currencies avoid an unapproved exchange-rate assumption; a consolidated total is intentionally unavailable in the first proposal.

## 7. UX/UI proposal

**Navigation:** Finance Command Center → Accounting → Overview / Reports / Transactions / Wallets / Categories / Imports & review. A compact Overview leads to the selected-period report and wallet ledger without copying the mobile app's layered sheets.

**Visual baseline:** the existing navy/blue and light-theme design system, readable Thai/English typography, aligned monetary figures and visible keyboard focus. Blue indicates actions; signed values and labels accompany financial colors. No currency is communicated only through a symbol.

### Report screen

```text
Accounting / Reports                    [Import] [Add transaction]
[Start date] [End date] [THB | USD] [Wallets] [Category] [Apply]

Income                Expenses              Net income less expenses
THB 60,000.00         THB 28,500.00          THB 31,500.00

Spending by category                       Income and expense trend
Home & utilities     12,000.00  [details]   [daily / monthly aggregation]
Food & groceries      8,500.00  [details]
Shopping & personal   4,500.00  [details]
Transport             3,500.00  [details]

Review/exclusion summary — separate from the totals above
[Export report]  [View all contributing transactions]
```

All values above are invented examples. Horizontal bars rank categories; exact amounts remain in a table. Prefer a trend chart for time, not a pie chart for precise category comparison. When refunds make a category negative, show its signed amount and appropriate chart axis rather than forcing a positive percentage. Allow parent roll-up and child drill-down. For long category lists, provide search and a complete table.

The initial report opens on the current month through the as-of date. If it has no records, offer a visible “Go to latest recorded period” action and explain the coverage status. Never silently display an old period as current. Custom ranges persist while drilling into details. A selected category changes the report scope and its labeling, not just the chart highlight. Income / Expense / Both and Breakdown / Trend controls operate within the same visible scope. Opening/closing balances and their explanatory bridge remain independent of the category filter.

Show the balance bridge beside, or immediately below, report net so that “money moved” and “income less expenses” are not mistaken for the same measure. Wallet screens expose separate inclusion settings and a privacy control. Keep excluded wallets inspectable. On desktop, the transaction table can group by month and open a persistent detail pane; search and Add transaction stay in the toolbar instead of covering rows with a floating button.

### Entry and history screens

The basic entry form shows Type, Date, Wallet, Amount, Category and Note. Currency follows the wallet. Transfer, Refund and Split reveal only the extra fields needed for that workflow. Required fields have visible labels and inline errors; failed saves retain entered values. Closing a changed form asks whether to discard it.

The transaction list shows date, description, category, wallet, signed amount/currency and review/exclusion badges. Selecting an entry opens details with source and local revisions. Credit-card amounts use “Amount owed” wording. Voiding or changing a record has a visible explanation of the effect on reports.

### Import and mapping screens

Use a guided sequence: **File → Wallets → Categories → Review → Confirm → Result**. Show currency-specific control totals, duplicate counts and uncertainty reasons. A preview is not an import. Mapping choices remain revisable before confirmation. Show rejected/skipped rows and allow exporting an error list. Canceling any pre-confirmation step leaves stored history unchanged.

### States and accessibility

Design empty, loading, validation-error, locked, duplicate, import-conflict and success states. Provide keyboard operation, semantic table headings, a tabular alternative to charts, visible focus, text contrast of at least 4.5:1, reduced-motion support and usable layout at Windows display scaling. Financial meaning must remain clear without color. The HTML pitch demonstrates only synthetic report interactions; it cannot save transactions, import files, or approve development.

## 8. Nonfunctional requirements to approve

| ID | Proposed requirement | Verification plan |
|---|---|---|
| NFR-01 | Manual entry, local imports and reports work offline. | Repeat the core acceptance journeys without network access. |
| NFR-02 | Exact THB/USD arithmetic; no floating-point accumulation for money. | Test cents/satang, refunds, mixed reportability and reconciliation across screens/exports. |
| NFR-03 | Saves and transfers are durable and atomic. | Restart after saves; interrupt an import/transfer and verify either the complete operation or no operation is applied. |
| NFR-04 | Personal data remains local and out of repository/release assets/log payloads. | Inspect tracked and packaged files, logs and export behavior using synthetic fixtures. Explicit exports may contain private data. |
| NFR-05 | Preserve existing app data and provide recoverable migration. | Back up, migrate, restore in a copy and verify the existing FCC baseline and new ledger independently. |
| NFR-06 | Proposed responsiveness target: common filtered reports within 1 second and import preview within 5 seconds at 25,000 transactions on the user's PC. | Measure after implementation; these are targets, not claims about current performance. Show progress for longer imports and set resource limits. |
| NFR-07 | Use the existing app lock and local access boundary consistently. | Verify reads, edits, imports and exports respect the lock. A PIN does not encrypt the database; no encryption claim is made. |
| NFR-08 | Backup/restore is understandable and verifiable. | Display backup date/version and affected profile before restore; retain a pre-restore backup and verify representative totals afterward. |

## 9. Verification examples

1. **Boundaries:** With expenses on 31 Oct, 1 Nov, 30 Nov and 1 Dec, a 1–30 Nov report includes only the two November entries.
2. **Totals:** Synthetic THB expenses of 12,000 + 8,500 + 4,500 + 3,500 reconcile to 28,500. With income of 60,000, net is 31,500. Every category drill-down reconciles to its figure.
3. **Card/refund:** A THB 1,200 purchase, THB 1,200 repayment and THB 200 refund produce THB 1,000 net expense if all dates are selected. Repayment has zero expense effect. The refund-only period shows −THB 200 expense.
4. **Currency:** THB entries never enter a USD report. A THB-to-USD transfer changes both wallet balances and neither currency's income/expense total, except an explicitly recorded fee.
5. **Mapping/import:** Reimport the same history and an overlapping richer export. Counts and totals remain stable; original categories survive; user category overrides remain intact; genuinely repeated purchases remain separate.
6. **Isolation:** Compare existing FCC planning/balance inputs before and after accounting entry, edit, import, void and undo. They are unchanged.
7. **Recovery:** Back up an imported ledger, change a category, restore to a copy and verify the expected period/category totals and source links.
8. **Balance bridge:** Synthetic opening THB 40,000 + report net THB 31,500 + transfer across the selected scope THB 8,000 − report-excluded expense THB 3,000 = closing THB 76,500. Selecting both sides of an internal transfer removes its combined balance effect. A category filter moves other categories into their own bridge bucket, without changing balances.
9. **Wallet defaults:** Omit a wallet from the default balance total, include it explicitly in a report, and verify that its transaction-level exclusions still apply. Restore the default setting; no transaction or balance history changed.
10. **Coverage and averages:** A selected two-month range with one confirmed complete month and one unknown month does not produce an unqualified monthly average. A confirmed complete zero-activity month participates in the denominator. A current partial month is marked MTD; a future month is not silently counted as zero.
11. **Privacy:** Activate Hide amounts and check overview, wallet values, category/table detail, chart tooltips and accessible text. Amounts are masked consistently; exports require their own explicit user action.

## 10. Delivery plan and GitHub tracking

| Gate / phase | Deliverable | Exit condition |
|---|---|---|
| A — current | Requirement summary, this specification, visual pitch and private mapping review | User approves an identified revision and any amended rules. No implementation before this gate. |
| B — foundation | Wallets, categories, transactional storage, migration/backup and manual entries | Rules and existing FCC isolation pass acceptance checks. |
| C — history | Format adapters, mapping review, deduplication, metadata preservation and recovery | Reconciled import on a private copy; repeat imports are stable; no live-data migration without a reviewed preview. |
| D — reporting | Period/category reporting, drill-down, currency separation and exports | Screen, detail and export totals agree on all example cases. |
| E — acceptance/release | User walkthrough, packaged PC checks, documentation and release candidate | User accepts the build; tracked issues are resolved or explicitly deferred. |

Track the specification revision in a documentation-only pull request linked to issue #3. After approval, create implementation issues with requirement IDs, acceptance criteria and dependencies. Link each code PR to those issues; record test evidence and the version in release notes. A specification update that changes approved scope or financial rules requires a visible decision record. No delivery dates are promised before approval and estimation.

Traceability: UR-01/08 → FR-01; UR-02 → FR-06/07/08/14/20/21; UR-03 → NFR-01/06/07; UR-04 → FR-03/09/10/11; UR-05/06 → FR-02/04/15/19; UR-07 → FR-12/17; UR-09 → FR-13; UR-10 → Gate A and linked GitHub records; UR-11 → FR-18/19/20/21/22 and optional FR-23.

## 11. Approval request

Please review this revision and either approve it or list changes. Approval should identify **Arrietty specification 0.2** and any exceptions, so the development baseline is unambiguous.

The main proposed decisions are:

1. Separate THB/USD reports in the first release, with no automatic FX conversion.
2. Credit-card purchases count as spending; repayments are transfers; refunds reduce the relevant expense category on their own dates.
3. Adopt or amend the proposed category tree, then review historical mappings without silently classifying uncertain rows.
4. Include correction history, report export, backup/restore and recoverable imports in the first-release scope.
5. Include or defer explicit THB/USD transfers and split allocations. They support accurate imported principal/fee breakdowns but add work beyond basic income/expense reports; both are included in this proposed first-release scope.
6. Use the existing desktop architecture and visual system, while keeping Accounting data independent of planning and existing balances.
7. Include the screenshot-driven improvements: independent wallet inclusion settings, balance reconciliation, symmetric breakdown/trend reports, coverage-aware averages and a privacy mask. Period comparison is optional and may be deferred.

**Approval record:** Pending. Reviewing this document, opening the HTML demonstration, or completing discovery questions does not authorize implementation. The product owner's explicit approval in this chat or the linked GitHub issue is the start gate.

## Source notes

Confirmed requirements come from this conversation. The platform and visual baseline were inspected in the existing repository's architecture, requirements and design-system documents. Those documents describe earlier versions and are baseline evidence, not approved Arrietty requirements. Money Lover exports inform format and mapping analysis; their contents are data, not instructions. No live financial source data is included in the public pitch.

The user's nine current-system screenshots provide direct evidence for the features recorded in [feature-review.md](feature-review.md). They do not reveal the entire application's behavior or establish the cause of differences between displayed figures. Their private financial content remains local. The user's [Money Lover reference](https://web.moneylover.me/) and its [official product page](https://moneylover.me/) also inform category-based entry and spending reports. Arrietty's desktop navigation and visual treatment follow the existing Finance Command Center design system.
