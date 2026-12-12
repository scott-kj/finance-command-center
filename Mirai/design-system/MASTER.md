# CIBX Accounting · Mirai

## Executive dashboard

A Thai team opens one local HTML file and chooses a synced Excel workbook. The sample dashboard is usable before a file is selected. It clearly identifies fictional data, offers no write to the shared file and resets the sample actor when entering a real workbook. The app never bundles private history.

## UI/UX Pro Max design decisions

- The banking palette uses deep navy `#071b38`, primary navy `#133d79` and restrained gold accents. The chart pairs a blue line and circular marker with an amber line and square marker. The selected navigation item has a gold edge and a blue background. Positive and negative entries use explicit signs alongside color.
- The canvas is `#f3f6fb`. Panels use white, 16px corners, fine borders and a quiet shadow. A single dark panel anchors the closing balance and its opening value. Other panels track receipts, payments and net. Small lines use the same data as the large trend.
- Embed Prompt in Thai and Latin at weights 400 through 700. Keep high contrast in the navy dark theme and honor a locally saved color preference. Inline SVG icons and charts require no network. Keyboard focus, 44px controls, semantic table headings and reduced motion remain available.
- Desktop uses a left navigation rail, file toolbar, scoped filters, four totals, trends and share, account movement, category pies, stacked expenses and recent entries. On narrow screens navigation moves above the content and panels reflow. Wide tables and long series scroll inside their panels.

## Data and interaction

The reporting scope is the date range and selected accounts. When viewing one account, transfer signs follow that side. A transfer within the selection has no net effect. Reversals reduce the original type on the reversal date. Net equals income less expenses. Closing includes opening and net transfers. The spending ratio on the net panel divides expenses by income. The ring shows each share of income plus expenses. Category shares use the selected type. Omit unreliable shares if any underlying total is negative or the denominator is zero.

The trend shows complete buckets including periods of no activity. Use the table mode to inspect exact amounts. Keyboard or pointer selection of an interval, account, category or income/expense total opens the ledger with a return action. Search, category, amount and status filters narrow the ledger and its four totals. The pie and the stacked chart offer group and subcategory views. Labels and accessible data tables supplement color. Small screens use a card layout for each transaction. Exports use the visible date and account scope. Prior-period comparison requires opening coverage for every selected account.

## Executive export

Preview A4 pages at the selected account and date scope. Render the light report palette in either screen theme using embedded Prompt. Use the same PNGs in the preview and PDF. Keep descriptions, references and actor names out of the summary. Clearly flag unsaved changes and synthetic examples.

## Operational safeguards

Keep the file name, actor and draft status visible in the file toolbar. Editing a form changes the local draft. Saving to Excel checks the file fingerprint and reads back the written data. Synchronization and single-editor handoffs are managed by the team. Ctrl+P builds a current report each time and clears it after use.
