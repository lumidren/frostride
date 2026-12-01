# 6. Money: whole pounds, cash or invoice, weekly payouts

Accepted, 2026-12-01.

## Context

Most shippers pay truck drivers in cash today. Some companies need an invoice. Card payments would need a payment provider contract, which the client does not have yet.

## Decision

- Prices are whole Egyptian pounds. The fare is road distance × rate per km, plus a temperature extra in percent, never below the minimum fare. The total is rounded to 10 once from the exact fare, and the extra line is the total minus the rounded base, so the two lines add up (when the minimum applies, the receipt says so).
- The shipper pays the driver in cash, or by invoice once the team turns invoices on for that company. "Invoices paid" marks only the amount the team was shown.
- A driver earns a set share of each fare. Pay weeks run from Saturday 00:00 to Saturday 00:00, Cairo time, through daylight-saving changes. The team marks each week settled: Frostride pays the driver, or the driver pays Frostride the commission on the cash they kept.

## Consequences

- There is no card data anywhere, so no card-industry rules (PCI) apply.
- Cash commission is tracked but collected by hand. Automating it is on the roadmap.
