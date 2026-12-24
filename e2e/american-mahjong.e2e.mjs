// End-to-end check for American Mah Jongg: a real browser plays against the
// computer players through the production build, the way a person would —
// tapping tiles and buttons. The unit tests cover the rules; this covers the
// table itself: that every state the game reaches can be drawn and acted on.
//
//   npm run test:e2e:american-mahjong         (builds first)
//   node e2e/american-mahjong.e2e.mjs [seed]  (uses the existing dist/)
//
// Two parts. Scenes start from a rigged deal and walk one situation — the
// Charleston, a call, a joker exchange, a win, a wall game, the end of the
// game. Then whole games are played with a scripted player making arbitrary
// legal choices. The seed, printed on the first line, fixes the shuffles and
// the player's run of choices; which choice meets which moment still depends
// on timing, so a replay deals the same tiles but need not play the same game.
import { createServer } from 'node:net';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { deal, discard, throwAway } from '../src/game/__fixtures__/americanMahjongTestKit.js';
import { CARD_HANDS, cardHand } from '../src/game/americanMahjongCard.js';

const SEED = Number(process.argv[2]) || 20261224;
const GAME_TIMEOUT_MS = 240_000;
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
const RUN_VALUE = cardHand('R3').value;
const MINUS = '\u2212';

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
// app opened straight on Mah Jongg with a short game selected — and, for a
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
    localStorage.setItem('card-app-mode', JSON.stringify('american-mahjong'));
    localStorage.setItem('card-app-am-settings', JSON.stringify({ hands: 4, pace: 'fast' }));
    if (saved) localStorage.setItem('card-app-am-game', saved);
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
    usable: () => page.locator('.mj-hand-tile:not([disabled])'),
    // The Charleston's pass button, whatever it says just now.
    passButton: () => page.getByRole('button', { name: /^Pass \d/ }),
    async throwTile(tile) {
      await tile.click({ timeout: STEP_TIMEOUT_MS }); // pick it out…
      await tile.click({ timeout: STEP_TIMEOUT_MS }); // …and throw it
    },
    // Picks out tiles for a pass until `count` are chosen.
    async pick(count) {
      const chosen = page.locator('.mj-hand-tile.is-selected');
      while (await chosen.count() < count) {
        await page.locator('.mj-hand-tile:not([disabled]):not(.is-selected)').first().click({ timeout: STEP_TIMEOUT_MS });
      }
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

async function gone(locator, what) {
  await locator.first().waitFor({ state: 'hidden', timeout: STEP_TIMEOUT_MS }).catch(() => { throw new Error(`expected ${what} to go`); });
}

// --- Scenes ---------------------------------------------------------------

// One tile from FF 1111 2222 3333 in three suits: it wants a 3 Dot. With a
// joker in it, and without.
const RUN_READY = 'F*2 1c*4 2b*3 J 3d*3';
const RUN_READY_JOKERLESS = 'F*2 1c*4 2b*4 3d*3';
// The player on our left (seat 3, East) has just thrown `code`. The other
// racks are filled with tiles that can neither call nor win.
const leftThrows = (code, ourHand, rig = {}) => discard(
  deal({ dealer: 3, hands: [ourHand, '', '', code], ...rig }, { dealer: 3 }), 3, code,
);

// The rigged deals come with test names; seat the players as the app does.
const SEATED = ['You', 'Ada', 'Bea', 'Cora'];
const seated = (state) => ({
  ...state,
  players: state.players.map((player, seat) => ({ ...player, name: SEATED[seat] })),
});
const score = (points) => (points === 0 ? '0' : `${points > 0 ? '+' : MINUS}${Math.abs(points)}`);

const SCENES = [
  {
    name: 'the Charleston, from the first pass to play',
    state: null,
    async play(t) {
      const { page } = t;
      await seen(page.getByText('First Charleston'), 'the first Charleston announced');
      await seen(page.getByText(/Pass 3 tiles to \w+, on your right/), 'the pass to the right');
      check(await t.passButton().isDisabled(), 'the pass should wait for three tiles');
      const before = await t.hand().count();
      await t.pick(3);
      await t.mustPress('Pass 3');
      await seen(page.getByText(/Pass 3 tiles to \w+, opposite you/), 'the pass across');
      check(await page.locator('.mj-hand-tile.is-new').count() === 3, 'the three tiles passed to us should be marked');
      check(await t.hand().count() === before, 'a pass should leave the rack the same size');
      await t.pick(3);
      await t.mustPress('Pass 3');
      await seen(page.getByText(/Pass 3 tiles to \w+, on your left.*You may pick fewer/), 'the pass to the left, with the blind pass explained');
      await seen(t.button('Pass 3 blind'), 'a wholly blind pass on offer');
      await t.pick(1);
      await t.mustPress('Pass 1 + 2 blind');
      await seen(page.getByText('Go round again?'), 'the vote on a second Charleston');
      await t.mustPress('Stop here');
      await seen(page.getByText(/You( and \w+)* stopped the second Charleston/), 'who stopped the second Charleston');
      await seen(page.getByText(/How many tiles will you swap with \w+, opposite you/), 'the courtesy pass');
      await t.mustPress('Swap 2');
      // Our opposite number named a number too: we swap the smaller, if any.
      const discards = page.getByRole('group', { name: 'Discards' });
      const courtesy = page.getByText(/Choose [12] tiles? to swap/);
      await seen(discards.or(courtesy), 'the courtesy swap, or play');
      if (await courtesy.count() > 0) {
        const count = Number((await courtesy.first().innerText()).match(/Choose (\d)/)[1]);
        await t.pick(count);
        await t.mustPress(`Pass ${count}`);
      }
      await seen(discards, 'the discards, now that play has begun');
      check(await t.hand().count() === before, 'the Charleston should leave the rack the same size');
      check(await page.locator('.am-charleston').count() === 0, 'the Charleston should be over');
    },
  },
  {
    name: 'a kong called with jokers, and a joker taken back',
    state: () => leftThrows('3b', '3b J*2 5d', { draws: '1d 2d 4d 3b' }),
    async play(t) {
      const { page } = t;
      await seen(page.getByText('Cora threw 3 Bam.'), 'the tile on offer');
      await seen(t.button('Pung'), 'the pung on offer');
      await t.mustPress('Kong');
      const exposed = page.getByRole('group', { name: 'Your exposed tiles' });
      await seen(exposed.getByRole('img', { name: 'Kong of 3 Bam, 2 jokers' }), 'the kong laid down, real tiles and two jokers');
      await seen(page.getByText('You called 3 Bam for a kong'), 'the call announced');
      check(await t.hand().count() === 10, 'four tiles down should leave ten in the rack');
      await t.throwTile(t.button('5 Dot'));
      // Three computer players take their turns; then we draw the last 3 Bam.
      await t.mustPress('Joker for 3 Bam');
      await seen(exposed.getByRole('img', { name: 'Kong of 3 Bam, 1 joker' }), 'the joker swapped out of the kong');
      await seen(page.getByText('You swapped 3 Bam for a joker'), 'the exchange announced');
      await seen(t.button('Joker'), 'the joker in our rack');
      check(await t.button('Joker for 3 Bam').count() === 0, 'the exchange should not be offered twice');
    },
  },
  {
    name: 'Mah Jongg on a discard, a look at the table, the next hand',
    state: () => {
      const state = leftThrows('3d', RUN_READY);
      return { ...state, rules: { ...state.rules, charleston: true } };
    },
    async play(t) {
      const { page } = t;
      await seen(t.button('Pass'), 'the choice to let it go');
      check(await t.button('Pung').count() + await t.button('Kong').count() === 0, 'a tile that wins should not also be offered for a group');
      await t.mustPress('Mah Jongg');
      const sheet = t.sheet('Hand won');
      await seen(sheet.getByText('Mah Jongg! You win'), 'the win');
      await seen(sheet.getByText(/Cora threw the last tile and pays double\.$/), 'who pays double');
      await seen(sheet.getByText(score(RUN_VALUE * 4)), 'the winnings: double from the discarder, single from the others');
      await seen(sheet.getByText(score(-RUN_VALUE * 2)), 'the discarder paying double');
      check(await sheet.getByRole('group', { name: 'The winning tiles' }).locator('.mj-tile').count() === 14, 'the winning hand should show fourteen tiles');
      await t.mustPress('See the table');
      await gone(sheet, 'the result sheet');
      await seen(page.getByText('You called Mah Jongg'), 'the win announced at the table');
      await t.mustPress('Show the result');
      await seen(sheet, 'the result again');
      await t.mustPress('Next hand');
      await gone(sheet, 'the result sheet');
      await seen(page.getByText('Hand 2 of 4'), 'the next hand');
      await seen(page.getByRole('img', { name: `Your score: ${score(RUN_VALUE * 4)}` }), 'our new score at the table');
      await seen(page.getByText('The Charleston'), 'the next hand opening with the Charleston');
    },
  },
  {
    name: 'Mah Jongg picked from the wall, with no jokers',
    state: () => throwAway(deal({ dealer: 3, hands: [RUN_READY_JOKERLESS], draws: '3d' }, { dealer: 3 }), 3),
    async play(t) {
      await seen(t.page.getByText('You drew 3 Dot.'), 'the draw named');
      await t.mustPress('Mah Jongg');
      const sheet = t.sheet('Hand won');
      await seen(sheet.getByText(/You picked the last tile from the wall: everyone pays double\. No jokers in the hand/), 'a self-picked, jokerless win');
      await seen(sheet.getByText(score(RUN_VALUE * 12)), 'three players each paying four times the value');
      await seen(sheet.getByText('Hand value, doubled for no jokers'), 'the bonus named');
    },
  },
  {
    name: 'the wall running out',
    state: () => {
      const state = deal({ dealer: 0 }, { dealer: 0 });
      return { ...state, wall: state.wall.slice(-1) };
    },
    async play(t) {
      await seen(t.page.getByText('Pick a tile to throw.'), 'East to open');
      await t.throwTile(t.usable().first());
      // Ada draws the last tile and throws one; nobody can use it.
      const sheet = t.sheet('Wall game');
      await seen(sheet.getByText(/Nothing is paid/), 'a wall game');
      await t.mustPress('Next hand');
      await seen(t.page.getByText('Hand 2 of 4'), 'the next hand');
    },
  },
  {
    name: 'the last hand of the game',
    state: () => {
      const state = leftThrows('3d', RUN_READY);
      const points = [0, 20, -10, -10];
      return {
        ...state,
        handCount: state.rules.hands,
        players: state.players.map((player, seat) => ({ ...player, points: points[seat] })),
      };
    },
    async play(t) {
      await t.mustPress('Mah Jongg');
      await seen(t.sheet('Hand won'), 'the result of the hand');
      await t.mustPress('Final scores');
      const standings = t.sheet('Final standings');
      await seen(standings.getByText('You finished first'), 'our place');
      await seen(standings.getByText(score(RUN_VALUE * 4)), 'our final score');
      await t.mustPress('New game');
      await gone(standings, 'the standings');
      await seen(t.page.getByText('Hand 1 of 4'), 'a fresh game');
    },
  },
  {
    name: 'the card, and the nearest hand',
    state: () => deal({ dealer: 0, hands: ['F*2 1c*4 2b*3 3d*2'] }, { dealer: 0 }),
    async play(t) {
      const { page } = t;
      const hint = page.getByRole('button', { name: /^Nearest hand: Runs: FF 1111 2222 3333\. .* 3 tiles away\. Open the card\.$/ });
      await seen(hint, 'the nearest hand named above the rack');
      await hint.click();
      const card = t.sheet('The card');
      await seen(card.getByText('Nearest to your tiles'), 'the nearest hands spelled out');
      check(await card.locator('.am-nearest-item').count() === 4, 'four nearest hands should be laid out');
      check(await card.locator('.am-nearest-item').first().locator('.mj-tile').count() === 14, 'a hand should be laid out as fourteen tiles');
      check(await card.locator('.am-nearest-item').first().locator('.mj-tile.is-missing').count() === 3, 'the three missing tiles should be faded');
      check(await card.locator('.am-card-row').count() === CARD_HANDS.length, 'every hand on the card should be listed');
      for (const title of ['Evens', 'Odds', 'Like Numbers', 'Runs', 'Threes', 'Winds & Dragons', 'Quints', 'Singles & Pairs']) {
        await seen(card.getByRole('heading', { name: new RegExp(`^${title}`) }), `the ${title} section`);
      }
      await page.keyboard.press('Escape');
      await gone(card, 'the card');
      await t.mustPress('Card');
      await seen(card, 'the card from the status bar');
      await t.mustPress('Close the card');
      // The nearest hand can be switched off at the table.
      await t.mustPress('Menu');
      await t.sheet('Table menu').getByRole('group', { name: 'Nearest hand' }).getByRole('button', { name: 'Off' }).click();
      await t.mustPress('Back to the table');
      await gone(hint, 'the nearest hand');
    },
  },
];

// --- Whole games ----------------------------------------------------------

async function playGames(browser, appUrl, viewport, games, seed) {
  const table = await openTable(browser, appUrl, { viewport, seed });
  const { page, press } = table;
  // The scripted player's own choices, separate from the page's shuffles.
  let state = seed;
  const chance = () => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
  const pressAny = async (pattern) => {
    const button = page.getByRole('button', { name: pattern });
    if (await button.count() === 0) return false;
    return button.first().click({ timeout: PRESS_TIMEOUT_MS }).then(() => true, () => false);
  };

  const counts = { hands: 0, discards: 0, calls: 0, passes: 0, exchanges: 0, wins: 0 };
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
      if (await press('Next hand') || await press('Final scores')) { counts.hands++; acted = true; }
      if (!acted && await press('Mah Jongg')) { counts.wins++; acted = true; }
      if (!acted && await pressAny(/^Joker for /)) { counts.exchanges++; acted = true; }
      if (!acted && chance() < 0.5 && await pressAny(/^(Pung|Kong|Quint)$/)) { counts.calls++; acted = true; }
      if (!acted && await press('Pass')) acted = true;
      if (!acted && await press(chance() < 0.5 ? 'Go again' : 'Stop here')) acted = true;
      if (!acted && await pressAny(/^Swap (no tiles|\d)$/)) acted = true;
      if (!acted && await table.passButton().count() > 0) {
        // Pick tiles until the pass is allowed — and, when fewer than three
        // will do, sometimes stop short for a blind pass.
        const button = table.passButton().first();
        const unpicked = page.locator('.mj-hand-tile:not([disabled]):not(.is-selected)');
        const full = /^Pass \d$/.test(await button.innerText().catch(() => ''));
        if ((await button.isDisabled().catch(() => true)) || (!full && chance() < 0.7 && await unpicked.count() > 0)) {
          acted = await unpicked.nth(Math.floor(chance() * await unpicked.count())).click({ timeout: PRESS_TIMEOUT_MS }).then(() => true, () => false);
        } else {
          acted = await button.click({ timeout: PRESS_TIMEOUT_MS }).then(() => true, () => false);
          if (acted) counts.passes++;
        }
      }
      if (!acted && await page.locator('.am-charleston').count() === 0) {
        const tiles = table.usable();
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
    check(/^You finished (joint )?(first|second|third|fourth)$/.test(title), `unexpected standings title: "${title}"`);
    const points = (await standings.locator('.mj-ledger-num').allInnerTexts())
      .map((text) => Number(text.replace(/,/g, '').replace(MINUS, '-')));
    check(points.length === 4, `expected four final scores, saw ${points.length}`);
    check(points.reduce((sum, p) => sum + p, 0) === 0, `final scores do not add up to nothing: ${points.join(', ')}`);

    if (game < games) {
      check(await press('New game'), 'the standings did not offer a new game');
      await table.hand().first().waitFor();
    } else {
      check(await press('Done'), 'the standings could not be closed');
      await page.getByRole('button', { name: 'New game', exact: true }).waitFor();
      check(await page.getByRole('button', { name: 'Resume game', exact: true }).count() === 0, 'a finished game was offered for resuming');
      check(await page.getByText(new RegExp(`^${games} games? played`)).count() === 1, 'the record does not show the games just played');
    }
  }
  check(reloaded, 'the run never got far enough to test reloading');
  check(counts.passes > 0, 'the run never passed a tile in the Charleston');
  await table.close();
  return counts;
}

const port = await freePort();
const app = await preview({ preview: { port, strictPort: true, host: '127.0.0.1' }, logLevel: 'silent' });
const appUrl = `http://127.0.0.1:${port}/`;
const browser = await chromium.launch();
console.log(`american mahjong e2e, seed ${SEED}`);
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
      const saved = scene.state ? seated(scene.state()) : null;
      const table = await openTable(browser, appUrl, { viewport: PHONE, seed: SEED, saved });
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
      return `${counts.hands} hands, ${counts.passes} passes, ${counts.discards} discards, ${counts.calls} calls, ${counts.exchanges} joker exchanges, ${counts.wins} wins of our own`;
    });
  }
} finally {
  await browser.close();
  await new Promise((resolve) => app.httpServer.close(resolve));
}
console.log(failures === 0 ? 'all passed' : `${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
