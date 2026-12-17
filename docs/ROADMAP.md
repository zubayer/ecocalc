# Known limitations and roadmap

## Known limitations (v2.0)

**Problem solver**
- Interpretation is rule-based. It handles common phrasings (first cost, annual savings or costs, gradients, salvage, rate, compounding, life, and the question type), but it can't read every textbook wording. It never invents missing values; you confirm or enter them.
- The solver builds one standard pattern (first cost, uniform net annual amount with optional gradient, salvage). Irregular problems go to the Cash Flow Studio.
- Optional AI interpretation is not implemented.

**Engineering economics scope**
- After-tax analysis uses a single incremental tax rate for income and disposal gains (capital-gains rates aren't separated). When an asset is disposed of before MACRS ends, the disposal-year half-year rule isn't applied.
- The combined tax + inflation + loan model assumes equal-payment loans, one tax rate, and a single general inflation rate for salvage and the real-dollar conversion. It isn't yet connected to the Cash Flow Studio's transaction-level models.
- Decision trees support one decision followed by chance outcomes (no sequential decisions yet).
- Monte Carlo samples inputs independently (no correlation). Life and MARR are held fixed.
- Capital rationing enumerates up to 20 projects exhaustively; larger sets would need integer programming.
- Defender-vs-challenger uses the marginal-cost rule, which assumes the defender's marginal costs increase.
- Incremental IRR needs equal study periods. Equalize the lives first in the Mutually Exclusive tab.
- Exam mode formatting applies to present-worth solutions.

**Product**
- PDF output uses the browser's print / save-as-PDF, not a PDF generator.
- No authentication or cloud sync. Projects are stored in this browser only; use JSON export to back up or move them.
- The Excel export uses SheetJS 0.18.5 from npm for **writing** only. That version has published advisories affecting **reading** untrusted files, which the app doesn't do.

## Roadmap

1. Connect the combined tax + inflation + loan model to Cash Flow Studio transactions (per-category escalation and taxability).
2. Sequential (multi-stage) decision trees and value of perfect information.
3. Correlated Monte Carlo inputs and life/MARR distributions.
4. Wider solver coverage: unknown-payment, loan, deferred-annuity and comparison word problems, plus an optional AI interpreter behind a key the user supplies.
5. Exam-mode sheets for every calculator; a printable formula sheet.
6. More practice generators (incremental IRR, B/C, replacement, MACRS), plus exam simulation with a scored timer.
7. Optional cloud sync (free-tier Supabase or Neon) with sign-in.
8. Installable PWA with offline cache.
