# MISTRADER NUMBER BATTLE monetization foundation

This branch adds first-pass Store and Premium preview screens to the existing Firebase + Vite game. Checkout and ad serving are intentionally disabled until provider accounts and server verification are configured.

## Product model
- Free 1v1 gameplay remains available without payment.
- Ads: configure Android and website placements separately. Rewarded ads may grant only non-transferable in-game cosmetic/utility rewards, never cash, gift cards, crypto, or cash-equivalent rewards.
- Premium: subscription for optional ad-free play and cosmetic profile benefits.
- Store: cosmetic-only profile frames, themes, and badges. No wagering, entry-fee matches, cash prizes, withdrawals, or peer-to-peer coin transfers.
- Virtual items and balances must be validated server-side. Never trust a balance or purchase flag supplied by the browser.

## Required implementation stages
1. Add provider configuration: AdMob app/ad-unit IDs for Android and an approved web ad provider for the website.
2. Add a purchase catalog and server endpoints. Verify every purchase receipt on a trusted server before granting entitlements.
3. Android: use Google Play Billing for digital subscriptions and items distributed in a Play app, subject to current Play policy and applicable regional programs.
4. Website: configure a supported web checkout provider and server-side webhooks. Keep web and Play purchase entitlements reconciled without bypassing store policies.
5. Add privacy policy, terms, refund/cancellation handling, age and safety controls, ad disclosures, and admin revenue reporting.
6. Build and test the Android wrapper only after the responsive website and purchase flows are stable.

## Current preview state
- Home screen links to Game Store and Premium.
- Store items and Premium checkout are marked unavailable.
- No real ad calls, purchases, billing, virtual currency ledger, or cash-out feature is enabled.
