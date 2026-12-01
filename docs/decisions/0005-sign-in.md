# 5. Sign-in by text code for shippers and drivers; password and authenticator for the team

Accepted, 2026-12-01.

## Context

Shippers and drivers in Egypt use their phone number every day, and few want another password. The team can see every phone number, GPS track and licence photo, so their accounts need more than a password.

## Decision

- **Shippers and drivers** sign in with a 6-digit code sent by text message (Twilio). Sessions last 60 days from the last use and 90 days at most.
- **The team** signs in with an email, a password and an authenticator code. Production refuses to start without the authenticator. Team sessions last 12 hours.
- **Text limits:** there is a cap per number per day and a cap on wrong codes per number per day. There is also a ceiling on texts to new numbers. When it is full, new numbers get the same answer after the same delay as usual, and no text is sent, so a script cannot learn which numbers have accounts.

## Consequences

- Each sign-in costs one text. The ceiling is a setting.
- A real customer locked out by the limits is helped by support with `npm run sign-in:clear` (DEPLOYMENT.md).
