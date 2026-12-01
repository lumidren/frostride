# 7. No delivery code for now

Accepted, 2026-12-01 (second review, finding S5).

## Context

A driver could mark a load delivered without reaching the receiver. A code sent to the receiver would prove the hand-over.

## Decision

Not now. A code would need a receiver phone number on every booking and a text on every trip. A delivery would also get stuck when the receiver cannot be reached, so the team would need an override. Faking a delivery today needs a GPS-faking app, a fake drive at a believable speed, and a delivery photo.

## Consequences

- Delivery rests on the GPS geofence, the speed check, the delivery photo and the temperature reading.
- Revisit this if a fake delivery ever happens. The Android app can also refuse positions from GPS-faking apps, which closes most of the gap.
