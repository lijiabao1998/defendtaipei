# Story module

Four acts (`events/catalog.ts`):

| Act | Title | Events | How it plays |
| --- | --- | --- | --- |
| 1 | 前兆 Warning Signs | `act1.ts`: drill news, panic buying, siren test | manual only (`?storydebug=1`) |
| 2 | 警報 Alarm | `act2.ts`: martial law, the radio's "water and power are normal", the neighbourhood chat, the power company's text, the blackout, the water department leaving, Voice of Freedom, the water cut (days 1–5) | **by game time** |
| 3 | 圍城 Under Siege | `act3.ts`: the airdrop announcement and the airdrop, rain-water advice, three districts reclaimed, the evacuation rumour, the evacuation window opening and closing (days 4–8) | **by game time** |
| 4 | 結局 Endings | `act4.ts`: the all-clear | manual only (`?storydebug=1`) |

## The timeline (acts 2 and 3)

Since v24.42.1 the occupation timeline is story data, not a list inside `core/main.ts`. Each event has `at` (game minutes since day 1 00:00), `who` (the sender shown above the message; 📻 senders also go to the radio log), `text` and `emits`. `STORY_TIMELINE` lists them in the order the game checks them every frame; `core/main.ts` plays every event whose time has come and that is not yet in the save's `ut.ev`, shows it on the phone if it is less than two hours old, and calls `playStoryEffects`.

Effects go out through `core/bus.ts`:

| Story emit | Bus event | What the game does |
| --- | --- | --- |
| `utility.off` | `utility` | the power or the water goes off for good |
| `airdrop.drop` | `airdrop` | a supply crate lands near the player |
| `time.slow` | `slowdown` | fast-forward drops to normal speed, a sleeping player wakes, the reason goes to the log |
| `alert.issue` / `alert.clear` | `alert` | siren, test tone, all-clear |
| `broadcast.play` | `broadcast` | a 北廣 AM765 script |

The event IDs of acts 2 and 3 (`a`, `b`, `P`, `AD`, `W`, …) are the keys saves have always used in `ut.ev`; do not rename them. `events/timeline.ts` holds the fixed times (blackout, water cut, evacuation window), which the game also uses outside the story. `index.check.ts` pins IDs, times and order to the pre-v24.42.1 values.

## Developer test interface (acts 1 and 4)

Open the game with `?storydebug=1`, start a game, then fire an explicit ID in the browser console:

```js
window.__game.storyEvent('act1_siren_test')
```

Acts 1 and 4: `act1_drill_news`, `act1_panic_buying`, `act1_siren_test`, `ending_all_clear`. The timeline events of acts 2 and 3 can be fired the same way (their effects run; the timeline's own record in `ut.ev` is separate). The ending can be fired directly for testing and does not prove that a victory condition exists. Without the flag, the hook and story broadcast subscription are absent. The return value reports whether the event fired and whether its immediate save succeeded; saving disabled or a storage error is reported as unsaved.

Manual progress is an optional `story` array in the existing game save. A loaded save without this field starts with empty story progress; a new game resets it. Saves made with the flag off retain the loaded field. Death uses the existing save deletion. Restoring progress does not replay effects. `scripts/checks/story-lifecycle.mjs` (CI) covers this lifecycle.
