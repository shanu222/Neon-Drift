# NEON DRIFT

Own the night. Master the drift.

NEON DRIFT is a standalone cyberpunk drifting game for the browser. You drive a four-lane neon highway, slide the car through traffic, collect energy orbs, and chase a personal best. It is built for FreeArcadeHub: no accounts, and the web build has no ads and makes no network requests while you play. The Android app (below) adds Google AdMob ads.

## Features

- Endless Night and a 60-second Time Attack.
- Arcade handling with speed, steering, drift, and counter-steer recovery.
- Traffic, shoulder barriers, near misses, and amber energy orbs.
- Combo scoring with a capped multiplier.
- Three cosmetic cars. Handling is identical for all of them.
- Procedural canvas graphics and Web Audio music and effects. No downloaded assets.
- Keyboard, touch buttons, and optional swipe steering.
- Pause, restart, settings, and a garage.
- Local bests and unlocks, with an in-memory fallback if storage is blocked.
- Reduced motion, effect quality, volume, and vibration controls.

## Technology

- TypeScript (strict), Vite, Canvas 2D
- Web Audio API
- localStorage with validation
- Vitest and Playwright

There are no runtime dependencies.

## Project structure

```
src/
  main.ts                 boot
  app/                    state machine, session flow, records
  game/                   physics, traffic, scoring, difficulty
  rendering/              canvas scene
  audio/                  synth music and effects
  input/                  keyboard and touch
  storage/                versioned save data
  ui/                     menus, HUD, accessibility
  styles/                 layout
  tests/                  unit and fairness tests
tests/e2e/                browser tests
```

## Install

Requires Node.js 20 or newer.

```bash
npm install
```

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Local development server |
| `npm run typecheck` | Strict TypeScript check |
| `npm test` | Unit and fairness tests |
| `npm run test:e2e` | Production-like build plus browser tests |
| `npm run build` | Typecheck, bundle `dist/`, audit the bundle |
| `npm run preview` | Serve `dist/` locally |

`npm run build` fails if the bundle contains a remote URL, an ad or analytics hook, or the test-only debug bridge.

## Desktop controls

| Input | Action |
| --- | --- |
| A / Left Arrow | Steer left |
| D / Right Arrow | Steer right |
| W / Up Arrow | Boost |
| S / Down Arrow | Brake |
| Space or Shift | Drift |
| Escape or P | Pause or resume |
| Enter | Activate the focused button |
| M | Mute |
| F | Fullscreen, when the browser allows it |

Arrow keys and Space are kept from scrolling the page only while a run is active. They still work in menus and on sliders. Leaving the tab or the window clears held keys and, unless you turn it off, pauses the run.

## Touch controls

Shown automatically on a coarse pointer or a viewport narrower than 900px. Settings can force them on or off.

- Left and right arrows steer.
- BRAKE and BOOST match the keyboard.
- DRIFT is the large control.
- Optional swipe steering is off until you enable it in Settings.

The game does not lock the phone to landscape.

## How a run works

The car always rolls forward. Steering changes direction, and speed changes how hard it can yaw. At speed, a hard steer with DRIFT held rotates the body into a slide. Letting go, or steering back against the slide, brings the grip back. Holding full lock for too long widens the slide until the car spins and the combo breaks.

You have three shields. A real overlap with a traffic vehicle or a striped shoulder barrier costs one shield, knocks the speed down, and gives a short moment of invulnerability. The fourth hit ends the run. Grazing a vehicle without overlapping the smaller hitbox does not count.

The first part of a run has no traffic so the controls can be learned. Endless Night then fills in over about 7 km. Time Attack starts a little hotter and lasts 60 seconds.

Barriers sit on the shoulder, outside the four traffic lanes. Traffic always leaves a lane you can reach with the steering the car can actually produce. See [Fairness limits](#fairness-limits).

## Scoring

```
score = min(999,999,999, distance points + bonus points)

distance points = floor(metres travelled)
drift points per second = 120 × quality × speed factor × sustain
quality = 0 below 0.12 rad of slip
        = 0.5 … 1.0 from 0.12 rad to 0.55 rad
        = 0.4 above 0.80 rad
speed factor = clamp(speed / 40, 0.5, 1.5)
sustain = 1 for the first 2.4 s of a drift, then fades to 0 over 1.2 s
```

The first 0.25 s of a drift does not score. Points sit in the drift until you release it (or the slide goes neutral). They are then multiplied and banked.

| Event | Raw points |
| --- | --- |
| Banked drift | the accumulated drift points |
| Near miss | 150 |
| Energy orb | 250 |
| Clean 1 km without a hit | 500 |

A banked drift of at least 100 raw points, or a near miss, raises the combo. The multiplier is `min(5, 1 + 0.5 × combo level)` and expires after 6 seconds without another bump. A hit or a spin clears the combo and throws away the drift that was not banked yet. A wall scrape drops the unbanked drift only.

Callouts: DRIFT, NICE SLIDE (200+ raw), PERFECT DRIFT (450+ raw), NEAR MISS, COMBO xN, COMBO LOST.

## Difficulty

Difficulty is a function of distance in the current run. Restarting starts that run over. It does not jump to a harder band.

| | Endless Night | Time Attack |
| --- | --- | --- |
| Traffic-free opening | 380 m | 200 m |
| Starting level | 0 | 0.25 |
| Ramp length | 7 km | 4.5 km |
| Timer | none | 60 s |

Across the ramp, cruise speed rises from 30 to 44 m/s, traffic flow from 12 to 20 m/s, the minimum gap shrinks, and rows may block up to three of the four lanes. One lane always stays reachable.

## Cars

| Car | Unlock |
| --- | --- |
| CYAN PHANTOM | Available immediately |
| MAGENTA VIPER | 5 km driven in total |
| VIOLET SPECTER | 75 energy orbs collected in total |

Unlocks are cosmetic. Every car uses the same physics.

## Settings and accessibility

- Mute, master volume, music, and effects volume. Mute suspends the audio context.
- Motion: match the device, always reduced, or full. Reduced motion and the "reduced effects" option cut shake, rain, and most particles.
- Graphics: auto, high, or low. Auto drops to low if frames stay slow, and stays there for the session.
- Touch controls, swipe steering, vibration, and pause-when-unfocused.
- Fullscreen when the browser supports it. If it does not, the game says so and keeps running.

The menus are normal buttons and form controls with visible focus. Hazards use shape as well as colour: traffic has lights and a rear chevron on trucks, barriers are striped blocks, orbs are diamonds.

Audio starts only after a click, key, or touch. If Web Audio is missing, the game still runs in silence.

## Save data

The key is `neon-drift.save.v1`. It stores best score, best distance, best Time Attack score, best drift, totals, unlocked cars, the selected car, achievements, and settings.

Loaded data is checked. Negative numbers, non-finite numbers, unknown cars, and saves from another version are dropped. A broken save is replaced with defaults and a notice is shown. If `localStorage` is blocked, records last for the session only and a notice says so.

A run that is quit in the first second, before 15 metres, is not recorded.

## Browser support

Current Chrome, Edge, Firefox, and Safari on desktop and mobile. The game needs Canvas 2D, ES2020, and a pointer or keyboard. Audio and vibration are optional.

## Testing

```bash
npm test
npm run test:e2e
```

Unit tests cover steering, drift, speed limits, collisions, scoring, the Time Attack clock, seeds, hazard spacing, unlocks, save validation, reduced motion, and input release.

Browser tests cover the menu, both input styles, pause, restart, results, settings, a blocked storage API, reduced motion, portrait and landscape, fullscreen failure, a cross-origin iframe, and the absence of third-party requests.

The browser build is produced with `vite build --mode e2e`, which sets `VITE_E2E_HOOKS`. That bridge is not included in `npm run build`. The production audit rejects the bundle if the bridge string is present.

### Fairness limits

The traffic generator is seeded. The same seed and mode produce the same rows. Tests check that:

- vehicles and orbs stay inside the road
- each row leaves a lane that can be reached from the previous row
- the allowed lane change matches a conservative model: 6 m/s of lateral speed after 0.25 s of steering lag and the configured reaction time
- a driver who always moves toward the nearest reachable free lane can cross the generated graph
- physics can actually reach that 6 m/s lateral speed
- a stalled frame cannot push the car through the wall
- a shallow visual overlap is not a crash, and a deep overlap is

This is not a proof that every seed is solvable for every human player. The automated route uses the same lane-shift budget the generator enforces. It does not model hesitation, a spin, or looking away.

## Deploy on Vercel

The project is a static Vite app. No environment variables.

| Setting | Value |
| --- | --- |
| Framework | Vite |
| Install | `npm install` |
| Build | `npm run build` |
| Output | `dist` |

`vercel.json` sets the build command, security headers and long-lived caching for hashed assets. Do not add a server, a database, or an ad injection to the web build.

## Other static hosts

Upload the contents of `dist/`. Asset URLs are relative (`./assets/...`), so the game works at the domain root or in a subpath such as `/games/neon-drift/`. Refreshing the page loads `index.html` directly. There is no client-side router.

## FreeArcadeHub embed

Host the built game on its own origin and embed it:

```html
<iframe
  src="https://YOUR-HOST/neon-drift/index.html"
  title="NEON DRIFT"
  style="width: 100%; height: 100%; min-height: 640px; border: 0;"
  allow="fullscreen"
></iframe>
```

The game does not read or write the parent page, does not navigate the host, and does not post messages. Give the iframe the space you want it to fill. `allow="fullscreen"` is the only extra permission it needs. A `sandbox` attribute is unnecessary; if you add one, it must include `allow-scripts` or the game cannot start.

Chrome may block a public page from embedding a loopback preview (`ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS`). That is a browser rule about local addresses, not a restriction in the game. Two public origins embed normally.

## Web build: no ads and no tracking

The web build does not load ad scripts, analytics, remote fonts, remote images, or remote audio. It does not open sockets, register a service worker, or send telemetry. `npm run build` scans `dist/` for those patterns, and the ads code is tree-shaken out of it.

## Android app (Capacitor + AdMob)

The same game ships as an Android app (`com.freearcadehub.neondrift`) using Capacitor. Ads are Google AdMob and exist only in the Android build (`VITE_ANDROID=true`):

- **Banner** (adaptive, bottom) on menu, garage, settings, how-to and results screens. It is removed during play.
- **Interstitial** after the results screen, at most every 3rd finished run and never within 2 minutes of the previous one. Failures never block the game.
- **Consent**: Google's UMP consent form runs on first launch where required; *Settings → Ad privacy choices* reopens it. A *Privacy policy* button opens the hosted policy.
- IDs live in `src/ads/Ads.ts` and the manifest meta-data. Debug/test builds (`build:android-test`) use Google's sample ad units so you never click your own live ads.

Requirements: JDK 17+, Android SDK (platform 36), Node 20+.

```bash
npm run android:apk      # signed release APK  -> android/app/build/outputs/apk/release/
npm run android:aab      # signed release AAB (upload to Play) -> android/app/build/outputs/bundle/release/
npm run android:debug    # debug APK with Google TEST ads
npm run store-assets     # regenerate icons, feature graphic
```

Signing: create `android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`) next to your `.jks`. Both are git-ignored. **Back the keystore up and never lose it**; Play App Signing still needs your upload key. Bump `versionCode` in `android/app/build.gradle` for every Play upload.

Play listing text, graphics and console answers are in `store/listing/`. The privacy policy is `public/privacy-policy.html`. It ships inside both builds, so the Vercel site serves it at `/privacy-policy.html` (and `/privacy`), and the app opens it offline from Settings. Use `https://neon-drift-opal-seven.vercel.app/privacy-policy.html` as the Play Console privacy policy URL.

## Known limits

- The fairness checks are graph and model checks, not a universal solvability proof. See above.
- Synth audio sounds different across browsers, and some browsers stay silent until the first gesture.
- Vibration only runs where `navigator.vibrate` exists, and it can be turned off.
- Auto graphics quality will not climb back to high during the same session after it drops.
- There is no online leaderboard.
- Please still play it on a real phone and a desktop before a public release. Automated viewports do not cover every device.
