# English localization

Base: `eafd8c32a09108844edf849792ce52156436488d` (canonical repository `lijiabao1998/defendtaipei`).

## Using the language option

Choose **English** or **繁體中文** on the title screen or in Settings. Traditional Chinese remains the default. The preference is retained in `dt.settings`; changing language reloads the page so initialized story/item labels use one consistent language. Active single-player progress is saved and resumed. A failed save/preference write cancels the reload. Switching during the prologue, multiplayer, or a save-disabled transition is deferred to avoid discarding transient state.

Translated surfaces include title/help/settings, HUD and interaction prompts, inventory, roles, survivor reports, story events and cinematics, broadcasts, map interface, vehicle/armor/FPV controls, and experimental network menu/status text. English broadcasts select an available English speech-synthesis voice. Browser voice availability is not guaranteed.

Save IDs, item attributes, story keys, container keys, street geometry and inventory/RNG behavior are unchanged. Legacy survivor identities are localized for display by stable ID without rewriting saved data. Original street signs, world textures, geographic source names and historical saved radio/event text retain their original language. Server-originated experimental multiplayer messages may also retain their original text; this change does not implement multiplayer.

## Verification

- Contracts: `node scripts/checks/i18n.mjs` (also run by CI on every pull request, next to TypeScript, formatting, `node scripts/checks/modules.mjs` and the production build).
- Browser: `node scripts/checks/english-browser.mjs` switches to English and checks the title screen, character selection, settings and key bindings, the in-game HUD (no Chinese left in it), the pause menu, and that touch-control labels fit their buttons, on desktop (1280×800) and on an emulated phone (390×844; Chromium touch emulation, not a real phone or Safari). It runs in CI as "Browser – English language and mobile layout" on every pull request; the `help-loot-layout.mjs` CI jobs also run in both languages on desktop and mobile.
- PR #14 was merged after that browser job passed in CI. The author's own sandbox could not start Chromium at the time, so the first browser verification came from CI, not from a local run.
- The module suite still includes an existing navigation partial-undo blocker reproduction; localization does not fix or claim to fix it.
