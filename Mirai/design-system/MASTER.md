# CIBX Accounting · Mirai

## Design basis

Thai executive dashboard for a small team using one offline HTML application and an Excel workbook selected on each launch. The user chose navy and gold. This is a tailored dashboard design, not an automatically generated design-system recommendation.

The invoked UI-UX-Pro-Max skill was read, including the critical quick reference and professional rules. The design-system searches returned an Enterprise Gateway / marketing pattern that did not fit this workflow. That output has not been persisted or adopted. This document uses the skill's general accessibility, semantic controls, data-table, form and responsive defaults, adapted to the user's visual preference.

## Visual language

- Navy `#122438`: navigation, primary actions and closing-balance card. Deep navy `#0B1929` is available for restrained depth.
- Gold `#B48A44`: chart series, decorative accents and meaningful icons; over 3:1 on white. Gold text uses the darker `#80602A` to meet normal-text contrast.
- Surface `#FFFFFF`, canvas `#F4F5F7`, text `#182A3E`, secondary text `#596779`.
- Positive `#187047`, negative `#A93B38`, warning `#85551D`; status always includes text. Financial sign and reversal label are explicit.
- Cards use one subtle shadow and a 14px radius. No decorative glass effects or animation that delays data.
- Thai system-font stack: Leelawadee UI, Tahoma, Segoe UI, sans-serif. No external fonts or runtime downloads. Financial figures use tabular numerals.
- Main text 16px with 1.65 line height. Compact table text 13px; metadata at least 12px. Thai body text has natural spacing, without English-style tight tracking.

Contrast measured from the implemented tokens: body on white 14.59:1; muted text on white above 5:1; gold text on white above 5:1. Chart gold on white exceeds the 3:1 graphics threshold. The sidebar's pale text is checked against navy separately.

## Layout and interaction

Wide desktop: persistent 230px navy sidebar, compact breadcrumb/status header, generous content gutters, explicit file/draft toolbar, shared report filters, four financial cards and chart/table pairs. At narrower widths cards and panels stack. At 760px the sidebar becomes an in-flow navigation strip, avoiding a hidden drawer dependency. Wide tables scroll inside their frame rather than widening the page.

The primary action is contextual: add a transaction, wallet or category. Data mutations use the root application's delegated handlers. The UI module only returns escaped HTML strings; it attaches no handlers and reads no files. Native form elements and native dialogs provide the foundation for keyboard interaction. The app manages dialog opening, focus return, Escape and error focus.

## Data meaning

- All amounts derive from domain summaries in integer satang. Formatting uses the domain's exact `money()` function; dialog amount strings do not convert through a floating-point decimal.
- Opening + income − expense + transfer in − transfer out = closing. Transfers are separate from income/expense.
- Reversals show their own badge and opposite financial sign. Both a reversal and its reversed original have edit/reverse controls disabled.
- Unavailable opening coverage is an error state, never a zero balance. Each wallet shows its reason when its selected period is unsupported. Report exports are disabled while the summary is invalid.
- Charts show data labels/table alternatives. The trend covers at most the last six calendar months inside the selected range; the full-range summary remains independent. A zero is described as recorded net activity, not proof of complete history.
- Search narrows the displayed ledger, not the financial totals or report export. That distinction is stated beside search.

## File and draft states

Welcome explains the Edge/Chrome file picker and the requirement to select Excel each launch. The operator name is entered manually and is not authenticated. The local file name stays visible on desktop.

A form commit updates the current page. A separate “บันทึกลง Excel” action writes the file. Dirty state is visible, and “สำเนาร่าง” offers an independent recovery download. No UI text claims a cloud lock or verified OneDrive synchronization. Demo data is visibly labelled and cannot save over a selected file.

## Accessibility and print

Visible focus uses a 3px gold ring. Controls have text labels and decorative SVG icons are hidden from assistive technology. Main content is `#main`, with a skip link. Message/error regions expose status without turning every financial cell into a live region. Charts have exact accessible table alternatives. Reduced-motion preference disables transitions and loading animation.

Native dialogs use `dialog-title`, visible close/cancel controls, labelled fields and `dialog-error`. Root integration is responsible for containing focus and showing validation messages without discarding input. Locked financial records also disable the form's fieldset and submit action.

Print styles hide `#app`, `#editor`, dialogs and navigation. Only the root-created `#print-report` is printed, with A4 landscape margins, repeating table headers, clear numeric columns and rows kept together. The UI says “พิมพ์ / บันทึก PDF”; the user selects Save as PDF in the browser print dialog.

## Verification scope

Syntax and pure rendering are checked locally. Root integration performs browser inspection, picker/save testing, keyboard/dialog behavior and printable report checks. No marketing search output, actual financial records, personal wallet names or private source paths belong in this design system.
