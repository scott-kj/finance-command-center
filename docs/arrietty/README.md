# Arrietty — design review

**Draft 0.2 · 7 December 2026 · Awaiting user approval**

Arrietty proposes an Accounting module inside Finance Command Center for a single PC user: manual/imported income and expenses, multiple wallet types, THB/USD, a new category structure and period/category reporting. Accounting reports remain separate from existing planning and balance-sheet figures.

## Review materials

- [Visual pitch](pitch.html) — download/open in a browser. This self-contained HTML presentation uses invented data and works offline. GitHub's file view displays its source rather than the interactive presentation.
- [Requirements and architecture](specification.md) — confirmed needs, proposed system behavior, acceptance criteria, data model, UX flows, scope and approval decisions.
- [Current-system feature review](feature-review.md) — observations from the nine supplied screenshots and the proposed desktop improvements, with private financial details omitted.
- [Tracking issue #3](https://github.com/scott-kj/finance-command-center/issues/3) — decisions and approval record.

The private category-mapping companion is supplied locally to the owner. It contains original category vocabulary, so it is deliberately outside this public repository. No historical mappings or imports are applied by these documents.

Draft 0.2 incorporates the screenshot review: separate wallet inclusion settings, a balance bridge, income/expense breakdown and trends, coverage-aware averages and a privacy mask. Budget and notification buttons alone do not establish their underlying workflows; those additions remain outside the proposed first release.

## Approval gate

Read the proposed decisions in specification section 11. Record approval of **Arrietty specification 0.2**, or specify changes and exceptions, in the chat or tracking issue. After approval, implementation issues will reference the agreed requirements and acceptance criteria.

This branch contains design documents only. Earlier draft PR #2 is an exploratory prototype, not an approved Arrietty release. Do not infer implementation approval from its existence or from opening the HTML demonstration.
