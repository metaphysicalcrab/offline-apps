// End-to-end check for Mahjong: a real browser plays against the computer
// players through the production build, the way a person would — tapping
// tiles and buttons. The unit tests cover the rules; this covers the table
// itself: that every state the game reaches can be drawn and acted on.
//
//   npm run test:e2e:mahjong            (builds first)
//   node e2e/mahjong.e2e.mjs [seed]     (uses the existing dist/)
//
// Two parts. Scenes start from a rigged deal and walk one situation — a call,
// riichi, a win, a draw, the end of the game. Then whole games are played with
// a scripted player making arbitrary legal choices. The seed fixes both the
// shuffles and those choices, so a failure can be replayed: it is printed on
// the first line.
import { createServer } from 'node:net';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { deal, discard } from '../src/game/__fixtures__/mahjongTestKit.js';

const SEED = Number(process.argv[2]) || 20261224;
const GAME_TIMEOUT_MS = 180_000;
// How long the table may sit with nothing for the player to do (and no result
// showing) before the run is called stuck.
const STUCK_AFTER_MS = 15_000;
const STEP_TIMEOUT_MS = 10_000;
const PRESS_TIMEOUT_MS = 1_500;
// The computer players pause before each move. Capping every timer keeps a
// game to seconds without changing the order anything happens in.
const TIMER_CAP_MS = 25;
const PHONE = { name: 'phone', width: 390, height: 844 };
const DESKTOP = { name: 'desktop', width: 1280, height: 800 };
// Two games on the phone, so that starting again from the standings is covered.
const FULL_GAMES = [{ viewport: PHONE, games: 2 }, { viewport: DESKTOP, games: 1 }];

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

// Runs in the page before the app: seeded Math.random, capped timers, and the
// app opened straight on Mahjong with a short game selected — and, for a
// scene, a game already in progress.
function prepare([seed, timerCap, saved]) {
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const realSetTimeout = window.setTimeout;
  window.setTimeout = (fn, ms, ...rest) => realSetTimeout(fn, Math.min(ms ?? 0, timerCap), ...rest);
  if (!localStorage.getItem('card-app-mode')) {
    localStorage.setItem('card-app-mode', JSON.stringify('mahjong'));
    localStorage.setItem('card-app-mj-settings', JSON.stringify({ length: 'east', pace: 'fast' }));
    if (saved) localStorage.setItem('card-app-mj-game', saved);
  }
}

// Opens the app and sits down at the table: a new game, or the saved one.
async function openTable(browser, appUrl, { viewport, seed, saved = null }) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    serviceWorkers: 'block',
  });
  await context.addInitScript(prepare, [seed, TIMER_CAP_MS, saved && JSON.stringify(saved)]);
  const page = await context.newPage();
  const problems = [];
  page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
  page.on('pageerror', (error) => problems.push(String(error)));
  page.on('dialog', (dialog) => dialog.accept());

  const table = {
    page,
    button: (name) => page.getByRole('button', { name, exact: true }),
    // Presses the button if it is there to be pressed.
    async press(name) {
      const button = table.button(name).first();
      if (await table.button(name).count() === 0) return false;
      // It may go between being seen and being pressed (a result sheet
      // opening over the table, say): that is a "no", not a failure.
      return button.click({ timeout: PRESS_TIMEOUT_MS }).then(() => true, () => false);
    },
    // Presses a button the scene expects, waiting for it to turn up.
    async mustPress(name) {
      await table.button(name).first().click({ timeout: STEP_TIMEOUT_MS });
    },
    sheet: (name) => page.getByRole('dialog', { name }),
    hand: () => page.locator('.mj-hand-tile'),
    async throwTile(tile) {
      await tile.click({ timeout: STEP_TIMEOUT_MS }); // pick it out…
      await tile.click({ timeout: STEP_TIMEOUT_MS }); // …and throw it
    },
    noProblems() {
      check(problems.length === 0, `the page reported an error:\n${problems.join('\n')}`);
    },
    async close() {
      table.noProblems();
      await context.close();
    },
  };

  await page.goto(appUrl, { waitUntil: 'networkidle' });
  await table.mustPress(saved ? 'Resume game' : 'New game');
  await table.hand().first().waitFor();
  return table;
}

async function seen(locator, what) {
  await locator.first().waitFor({ timeout: STEP_TIMEOUT_MS }).catch(() => { throw new Error(`expected to see ${what}`); });
}

// --- Scenes ---------------------------------------------------------------

// Hands with no pairs and no neighbours: opponents who will not call or win.
const JUNK = ['147m 147p 147s 1234z', '258m 258p 258s 1234z', '369m 369p 369s 1234z'];
// One tile from winning on 1, 4 or 7 of circles.
const READY = '234567m 23456p 88s';
// Complete but for the pair: wins on the 5 of characters.
const NEEDS_5M = '234m 678m 234p 678p 5m';
// The player to our left (seat 3, dealing) has just thrown the 5 of characters.
const leftThrows5m = (ourHand, rig = {}, gameOptions = {}, patch = {}) => discard(
  deal({ dealer: 3, hands: [ourHand, JUNK[0], JUNK[1], '5m 147m 147p 147s 123z'], draws: '9m', ...rig }, { dealer: 3, ...gameOptions }, patch),
  3, '5m',
);

// The rigged deals come with test names; seat the players as the app does.
const SEATED = ['You', 'Aiko', 'Daichi', 'Emi'];
const seated = (state) => ({
  ...state,
  players: state.players.map((player, seat) => ({ ...player, name: SEATED[seat] })),
});

const SCENES = [
  {
    name: 'riichi, then the win',
    state: () => deal({ hands: [READY, ...JUNK], draws: '1s 9m 9p 9s 4p', dora: '1z', ura: '3p' }),
    async play(t) {
      await t.mustPress('Riichi');
      await seen(t.page.getByText('Would wait on'), 'the waits a riichi would leave');
      await t.mustPress('Declare riichi');
      await seen(t.page.getByRole('group', { name: /^You, .* 24,000 points, in riichi/ }), 'our seat marked as in riichi, a stick paid');
      // Our hand is locked now: the win comes from our own draw or a discard.
      const win = t.button('Tsumo').or(t.button('Ron'));
      await seen(win, 'a winning tile on offer');
      await win.first().click();
      const sheet = t.sheet('Hand won');
      await seen(sheet, 'the result of the hand');
      // Declared on the dealer's very first discard, so it counts double.
      await seen(sheet.locator('dt', { hasText: 'Double Riichi' }), 'double riichi among the yaku');
      await seen(sheet.getByRole('group', { name: 'Ura dora indicators' }), 'the ura dora turned for a riichi win');
    },
  },
  {
    name: 'a chi with three ways to make it',
    state: () => leftThrows5m('34067m 5m 19p 19s 567z'),
    async play(t) {
      await seen(t.button('Pon'), 'the pon on offer too');
      await t.mustPress('Chi');
      const options = t.page.locator('.mj-btn--option');
      await seen(options, 'the ways to make the chi');
      check(await options.count() === 3, `expected three ways to chi, saw ${await options.count()}`);
      await options.first().click();
      const called = t.page.getByRole('group', { name: 'Your called tiles' });
      await seen(called, 'the run laid open');
      check(await called.locator('.mj-tile').count() === 3, 'the called run should show three tiles');
      // The tile just taken may not be thrown straight back.
      check(await t.page.locator('.mj-hand-tile[disabled]').count() > 0, 'a swap-call discard should be barred');
      await t.throwTile(t.page.locator('.mj-hand-tile:not([disabled])').last());
      await t.page.waitForFunction(() => document.querySelectorAll('.mj-hand-tile').length === 10, null, { timeout: STEP_TIMEOUT_MS });
    },
  },
  {
    name: 'ron, a look at the table, the next hand',
    state: () => leftThrows5m(NEEDS_5M, { dora: '4m' }, {}, { honba: 1, riichiSticks: 2 }),
    async play(t) {
      await t.mustPress('Ron');
      const sheet = t.sheet('Hand won');
      await seen(sheet.getByText('3 han 40 fu'), 'the hand valued at 3 han 40 fu');
      await seen(sheet.getByText('+7,500'), 'the win, the counter and the two sticks credited');
      await t.mustPress('See the table');
      await sheet.waitFor({ state: 'hidden', timeout: STEP_TIMEOUT_MS });
      await t.mustPress('Show the result');
      await seen(sheet, 'the result again');
      await t.mustPress('Continue');
      await sheet.waitFor({ state: 'hidden', timeout: STEP_TIMEOUT_MS });
      await seen(t.page.getByRole('group', { name: /^You, .* 32,500 points/ }), 'our new score at the table');
      await seen(t.page.getByText('East 2'), 'the deal passed on to the next hand');
    },
  },
  {
    name: 'a choice of two kans',
    state: () => deal({ hands: ['1111m 6666z 123p 45p', JUNK[1], JUNK[2], '47m 147p 147s 12345z'], draws: '7z' }),
    async play(t) {
      await t.mustPress('Kan');
      const options = t.page.locator('.mj-btn--option');
      await seen(options, 'the kans to choose from');
      check(await options.count() === 2, `expected two kans on offer, saw ${await options.count()}`);
      await options.first().click();
      const called = t.page.getByRole('group', { name: 'Your called tiles' });
      await seen(called, 'the kan laid out');
      check(await called.locator('.mj-tile').count() === 4, 'a kan should show four tiles');
      const shown = t.page.getByRole('group', { name: 'Dora indicators' }).first().locator('.mj-tile:not(.mj-tile--back)');
      check(await shown.count() === 2, 'a concealed kan should turn a second dora indicator at once');
      await seen(t.page.locator('.mj-hand-tile.is-drawn'), 'the replacement tile');
    },
  },
  {
    name: 'the wall running out',
    state: () => ({ ...deal({ hands: [READY, JUNK[0], '123m 456m 789m 1199p', JUNK[2]], draws: '1z' }), wall: [] }),
    async play(t) {
      await t.throwTile(t.page.locator('.mj-hand-tile.is-drawn'));
      const sheet = t.sheet('Hand drawn');
      await seen(sheet, 'the drawn hand');
      await seen(sheet.getByRole('region', { name: 'You: tenpai' }), 'our hand shown as ready');
      await seen(sheet.getByRole('region', { name: /: not tenpai$/ }), 'an opponent shown as not ready');
    },
  },
  {
    name: 'the last hand of the game',
    state: () => {
      const state = structuredClone(leftThrows5m(NEEDS_5M, { dora: '4m' }, { length: 'east' }));
      state.roundNumber = 3;
      state.initialDealer = 0;
      [29000, 31000, 22000, 18000].forEach((points, seat) => { state.players[seat].points = points; });
      return state;
    },
    async play(t) {
      await t.mustPress('Ron');
      await seen(t.sheet('Hand won'), 'the result of the hand');
      await t.mustPress('Continue');
      const standings = t.sheet('Final standings');
      await seen(standings.getByText('You finished first'), 'the game ending with us in front');
      await t.mustPress('Done');
      await seen(t.button('New game'), 'the menu again');
      check(await t.button('Resume game').count() === 0, 'a finished game was offered for resuming');
    },
  },
];

// --- Whole games ------------------------------------------------------------

async function playGames(browser, appUrl, viewport, games, seed) {
  const table = await openTable(browser, appUrl, { viewport, seed });
  const { page, press } = table;

  // The scripted player's own choices, separate from the page's shuffles.
  let state = seed;
  const chance = () => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };

  const counts = { hands: 0, discards: 0, calls: 0 };
  const standings = table.sheet('Final standings');

  let reloaded = false;
  for (let game = 1; game <= games; game++) {
    const deadline = Date.now() + GAME_TIMEOUT_MS;
    let lastProgress = Date.now();
    while (await standings.count() === 0) {
      check(Date.now() < deadline, `game ${game} did not finish within ${GAME_TIMEOUT_MS / 1000}s`);
      table.noProblems();

      // A game in progress must survive the app being closed and reopened.
      if (!reloaded && counts.discards >= 6) {
        reloaded = true;
        await page.reload({ waitUntil: 'networkidle' });
        check(await press('Resume game'), 'a game in progress was not offered again after a reload');
        await table.hand().first().waitFor();
        lastProgress = Date.now();
        continue;
      }

      let acted = false;
      if (await press('Continue')) { counts.hands++; acted = true; }
      if (!acted && (await press('Tsumo') || await press('Ron'))) acted = true;
      if (!acted && chance() < 0.8 && (await press('Declare riichi') || await press('Riichi'))) acted = true;
      if (!acted && chance() < 0.5 && (await press('Pon') || await press('Chi') || await press('Kan'))) { counts.calls++; acted = true; }
      if (!acted) {
        // Several ways to make the same call: take the first.
        const options = page.locator('.mj-btn--option');
        if (await options.count() > 0) { await options.first().click(); acted = true; }
      }
      if (!acted && await press('Pass')) acted = true;
      if (!acted) {
        const tiles = page.locator('.mj-hand-tile:not([disabled])');
        const available = await tiles.count();
        if (available > 0) {
          await table.throwTile(tiles.nth(Math.floor(chance() * available)));
          counts.discards++;
          acted = true;
        }
      }
      if (acted) lastProgress = Date.now();
      else {
        check(Date.now() - lastProgress < STUCK_AFTER_MS, `game ${game} stalled: nothing to do for ${STUCK_AFTER_MS / 1000}s`);
        await page.waitForTimeout(20);
      }
    }

    const title = await standings.locator('.mj-sheet-title').first().innerText();
    check(/^You finished (first|second|third|fourth)$/.test(title), `unexpected standings title: "${title}"`);
    const points = (await standings.locator('.mj-ledger-num').allInnerTexts())
      .map((text) => Number(text.replace(/,/g, '').replace('−', '-')));
    check(points.length === 4, `expected four final scores, saw ${points.length}`);
    check(points.reduce((sum, p) => sum + p, 0) === 100_000, `final scores do not add up to 100,000: ${points.join(', ')}`);

    if (game < games) {
      check(await press('New game'), 'the standings did not offer a new game');
      await table.hand().first().waitFor();
    } else {
      check(await press('Done'), 'the standings could not be closed');
      await page.getByRole('button', { name: 'New game', exact: true }).waitFor();
      check(await page.getByRole('button', { name: 'Resume game', exact: true }).count() === 0, 'a finished game was offered for resuming');
      check(await page.getByText(`Games played: ${games}`).count() === 1, 'the record does not show the games just played');
    }
  }
  check(reloaded, 'the run never got far enough to test reloading');
  await table.close();
  return counts;
}

const port = await freePort();
const app = await preview({ preview: { port, strictPort: true, host: '127.0.0.1' }, logLevel: 'silent' });
const appUrl = `http://127.0.0.1:${port}/`;
const browser = await chromium.launch();
console.log(`mahjong e2e, seed ${SEED}`);
let failures = 0;
const run = async (name, body) => {
  try {
    const note = await body();
    console.log(`  ok    ${name}${note ? ` — ${note}` : ''}`);
  } catch (error) {
    failures++;
    console.error(`  FAIL  ${name}\n        ${error.message.replace(/\n/g, '\n        ')}`);
  }
};
try {
  for (const scene of SCENES) {
    await run(scene.name, async () => {
      const table = await openTable(browser, appUrl, { viewport: PHONE, seed: SEED, saved: seated(scene.state()) });
      try {
        await scene.play(table);
        table.noProblems();
      } finally {
        await table.page.context().close();
      }
    });
  }
  for (const [i, { viewport, games }] of FULL_GAMES.entries()) {
    await run(`${games === 1 ? 'a whole game' : `${games} whole games`} on a ${viewport.name} (${viewport.width}×${viewport.height})`, async () => {
      const counts = await playGames(browser, appUrl, viewport, games, SEED + i);
      return `${counts.hands} hands, ${counts.discards} discards, ${counts.calls} calls`;
    });
  }
} finally {
  await browser.close();
  await new Promise((resolve) => app.httpServer.close(resolve));
}
console.log(failures === 0 ? 'all passed' : `${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
