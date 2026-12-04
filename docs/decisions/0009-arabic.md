# 9. Arabic first, English one tap away

Accepted, 2026-12-04 (roadmap item 3).

## Context

Frostride sells in Egypt. Until now the apps, the website and every text message were in English only. Most truck owners, and many people at small food businesses, read Arabic far more easily ([docs/marketing/ARABIC.md](../marketing/ARABIC.md)). Large companies' operations staff may still prefer English.

## Decision

- **Both phone apps open in Arabic**, laid out from the right. A button on the sign-in screen and in Account switches to English, and the phone remembers the choice. The button is written in the other language (العربية / English), so someone who cannot read the current one can still find it. The admin panel is for the Frostride team and stays in English.
- **The website** has an Arabic page at `/ar/`, linked both ways with `hreflang`. `/` stays English.
- **Text messages** go in the language of the person's app. Each request from the apps says the language (`Accept-Language: ar` or `en`). The server keeps it per person (`users.lang`, migration 7) for texts sent later, such as "the truck is on the way". The sign-in code goes in the language of the screen that asked for it.
- **Errors from the server** come back in the language of the request.
- **English stays the key.** The code is written in English, `t('Book truck')`, and looked up in an Arabic dictionary (`ar.js` next to each app, `packages/data/src/ar.js` for shared words, `apps/server/src/ar.js` for the server). A missing Arabic text shows in English rather than breaking. Tests fail on any text with no Arabic, any placeholder lost in translation, and any English left in a screen outside `t()`.
- **Right to left without a new dependency.** MUI needs every CSS `left` turned into `right` for Arabic. The usual package for this is not installed, so `packages/ui/src/rtl.js` does it: a small plugin for the CSS compiler MUI already uses, with its own tests.
- **Font:** IBM Plex Sans Arabic (SIL Open Font License), served with the apps, and only downloaded when a page has Arabic letters. Inter still draws Latin letters and digits.
- **Digits:** Western digits (0–9) everywhere, as on Egyptian number plates and phone keyboards. Phone numbers, plates, codes and temperatures are wrapped in Unicode isolates so they keep their order inside Arabic text.
- **Words:** Egyptian Arabic, short and polite, with the terms from ARABIC.md: عربية ثلاجة, نقلة, شحنة, بالتة, نمرة, كاش. The brand in Arabic sentences is فروست رايد (the client may choose another spelling); the logo stays Frostride.

## Consequences

- A new screen text needs its Arabic line in the same change, or the tests fail.
- Changing a language reloads the app, so nothing on screen stays in the old language.
- The Android apps' own screens (Connecting, no connection) and the driver's notifications follow the language the pages chose. The pages tell the shell through `FrostrideShell.setLanguage`.
- Data stays as it is: place names, company names and notes show as people typed them. Place search asks OpenStreetMap for Arabic names when the app is in Arabic.
