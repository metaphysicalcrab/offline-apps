// Multiplayer end-to-end suite. Run with `npm run test:e2e` (builds first).
// Pass scenario ids to run a subset: `node e2e/multiplayer.e2e.mjs BJ1 HE1`.
//
// Every scenario drives separate browser contexts ("devices") through the
// production build over real WebRTC data channels — see harness.mjs.
import { startStack, newDevice, createRunner, sleep } from './harness.mjs';
import { createShoe, calculateHand } from '../src/game/blackjack.js';
import { BLACKJACK_CONFIG } from '../src/constants.js';

const only = process.argv.slice(2).map((id) => id.toUpperCase());
const stack = await startStack();
console.log(`app under test: ${stack.appUrl}`);
const { scenario, check, summarize } = createRunner({ only: only.length ? only : null });

const GAMES = {
  blackjack: { mode: 'blackjack', codePattern: /BJ-[A-Z2-9]{4}/ },
  holdem: { mode: 'holdem', codePattern: /HE-[A-Z2-9]{4}/ },
};

// ---- Flows -----------------------------------------------------------------

async function hostRoom(device, name, game = 'blackjack', openOptions = {}) {
  await device.open(GAMES[game].mode, openOptions);
  await device.button(/Create Room/).click();
  await device.page.getByPlaceholder('Your name').fill(name);
  await device.button('Create').click();
  await device.sees(/ROOM CODE/, 20000);
  const code = (await device.text()).match(GAMES[game].codePattern)?.[0];
  if (!code) throw new Error(`${device.name} never got a room code: ${await device.text()}`);
  return code;
}

async function joinRoom(device, name, code, game = 'blackjack') {
  await device.open(GAMES[game].mode);
  await device.button(/Join Room/).click();
  await device.page.getByPlaceholder('Your name').fill(name);
  await device.page.getByLabel('Room code').fill(code);
  await device.button('Join').click();
}

// Host + named guests, everyone seated in the room lobby.
async function gather(game, hostName, guestNames, { hostOpenOptions = {} } = {}) {
  const host = await newDevice(stack, hostName);
  const code = await hostRoom(host, hostName, game, hostOpenOptions);
  const guests = [];
  for (const name of guestNames) {
    const guest = await newDevice(stack, name);
    await joinRoom(guest, name, code, game);
    guests.push(guest);
  }
  for (const guest of guests) {
    if (!await guest.sees(/Joined (Room|Table)/, 20000)) {
      throw new Error(`${guest.name} could not join: ${await guest.text()} `
        + `[guest links: ${await guest.linkStates()}] [host links: ${await host.linkStates()}]`);
    }
  }
  await host.sees(new RegExp(`Players \\(${guestNames.length + 1}/6\\)`));
  return { host, guests, code, all: [host, ...guests] };
}

async function startBlackjack(table) {
  await table.host.button('Start Game').click();
  for (const device of table.all) {
    if (!await device.sees(/PLACE YOUR BET/)) throw new Error(`${device.name} never reached betting`);
  }
}

const closeAll = (...devices) => Promise.all(devices.flat().map((d) => d.close()));
const noProblems = (...devices) => {
  const problems = devices.flat().flatMap((d) => d.problems);
  check(problems.length === 0, 'no uncaught errors on any device', problems.slice(0, 4).join(' || '));
};

// Play the current blackjack hand out: whoever has controls acts.
async function playOutBlackjackHand(table, { onTurn, standOnly = false } = {}) {
  const deadline = Date.now() + 90000;
  let actions = 0;
  let sawTwoControllers = false;
  while (Date.now() < deadline) {
    if (await table.host.button(/Next Hand|New Shoe & Deal/).count()) break;
    for (const device of table.all) {
      const decline = device.button('No Thanks');
      if (await decline.count()) await decline.click().catch(() => {});
    }
    const withControls = [];
    for (const device of table.all) {
      if (await device.button('Stand').count()) withControls.push(device);
    }
    if (withControls.length > 1) sawTwoControllers = true;
    if (withControls.length === 1) {
      const device = withControls[0];
      await onTurn?.(device);
      // Alternate hit/stand to exercise both paths.
      const hit = device.button('Hit');
      if (!standOnly && actions % 2 === 0 && await hit.count()) await hit.click().catch(() => {});
      else await device.button('Stand').click().catch(() => {});
      actions++;
    }
    await sleep(300);
  }
  return {
    finished: await table.host.button(/Next Hand|New Shoe & Deal/).count() > 0,
    actions,
    sawTwoControllers,
  };
}

// Final balances from the results panel ("Gina | Win | +$25 | Balance: $1025")
// → { Gina: 1025 }.
function balancesIn(text, names) {
  const out = {};
  for (const name of names) {
    const match = text.match(new RegExp(`${name} \\| (?:(?!Balance:).)*Balance: \\$(\\d+)`));
    if (match) out[name] = Number(match[1]);
  }
  return out;
}

// Insurance only comes up when the dealer shows an Ace, so that scenario
// needs a known shoe. The host's shoe is shuffled once at startup with
// Math.random; pinning Math.random to a single value for that moment makes
// the shuffle a fixed permutation. This finds a value whose opening deal is:
// dealer Ace up with a 7/8/9 underneath (stands, no natural), nobody dealt a
// natural — and returns the hands so the test can predict every payout.
function stackedInsuranceShoe(playerCount) {
  const realRandom = Math.random;
  try {
    for (let k = 1; k < 20000; k++) {
      const value = k / 20000;
      Math.random = () => value;
      const shoe = createShoe(BLACKJACK_CONFIG.deckCount);
      const dealt = (n) => shoe[shoe.length - 1 - n]; // nth card off the shoe
      const perRound = playerCount + 1;
      const dealer = [dealt(playerCount), dealt(perRound + playerCount)];
      if (dealer[0].rank !== 'A' || !['7', '8', '9'].includes(dealer[1].rank)) continue;
      const hands = Array.from({ length: playerCount }, (_, i) => [dealt(i), dealt(perRound + i)]);
      const totals = hands.map((cards) => calculateHand(cards).total);
      if (totals.some((t) => t >= 21)) continue;
      return { value, totals, dealerTotal: calculateHand(dealer).total };
    }
  } finally {
    Math.random = realRandom;
  }
  throw new Error('no pinned shuffle gives an insurance deal — did the shoe or deal order change?');
}

// ---- Blackjack ---------------------------------------------------------------

await scenario('BJ1', 'Blackjack: three devices play two full rounds in sync', async () => {
  const table = await gather('blackjack', 'Hank', ['Gina', 'Gus']);
  const [gina, gus] = table.guests;
  for (const device of table.all) {
    const text = await device.text();
    check(['Hank', 'Gina', 'Gus'].every((n) => text.includes(n)), `${device.name}'s lobby lists all three players`, text);
  }

  await startBlackjack(table);
  check(await gina.sees(/Hank \| \$1000/) && !(await gina.text()).includes('You | $1000'),
    'guests see the host by name, not as "You"', await gina.text());
  check(await gina.sees(/Gina \(You\)/), 'a guest sees their own seat marked (You)');

  const bets = { Hank: 25, Gina: 100, Gus: 5 };
  for (let round = 1; round <= 2; round++) {
    for (const device of table.all) await device.button(`Bet $${bets[device.name]}`).click();
    for (const device of table.all) {
      check(await device.sees(/Hank \| \$25 \| Gina \| \$100 \| Gus \| \$5/),
        `round ${round}: ${device.name} sees every bet`, await device.text());
      const own = await device.page.locator('.display-num').first().innerText();
      check(own.trim() === `$${bets[device.name]}`, `round ${round}: ${device.name}'s own bet reads $${bets[device.name]}`, own);
    }
    check(await gina.button('Deal').count() === 0, `round ${round}: only the host can deal`);

    await table.host.button('Deal').click();
    const hand = await playOutBlackjackHand(table);
    check(hand.finished, `round ${round}: hand played to a result (${hand.actions} actions)`);
    check(!hand.sawTwoControllers, `round ${round}: never two devices with action buttons at once`);

    await gus.sees(/Waiting for host/);
    const names = ['Hank', 'Gina', 'Gus'];
    const reference = balancesIn(await table.host.text(), names);
    check(Object.keys(reference).length === 3, `round ${round}: host shows all three balances`, await table.host.text());
    for (const guest of table.guests) {
      await guest.sees(/Waiting for host/);
      const seen = balancesIn(await guest.text(), names);
      check(JSON.stringify(seen) === JSON.stringify(reference),
        `round ${round}: ${guest.name}'s balances match the host's`, `${JSON.stringify(seen)} vs ${JSON.stringify(reference)}`);
    }

    await table.host.button(/Next Hand|New Shoe & Deal/).click();
    for (const device of table.all) {
      check(await device.sees(/PLACE YOUR BET/), `round ${round}: ${device.name} is back at betting`);
    }
  }

  // Stats are per device: two rounds → two hands each (splits aside), never
  // the whole table's six.
  const played = Number((await gina.text()).match(/Played: (\d+)/)?.[1]);
  check(played >= 2 && played <= 4, 'a guest\'s stats count only their own hands', `Played: ${played}`);
  noProblems(table.all);
  await closeAll(table.all);
});

await scenario('BJ2', 'Blackjack: host\'s server link drops (app switched) — friends can still join', async () => {
  const host = await newDevice(stack, 'Hank');
  const code = await hostRoom(host, 'Hank');
  host.dropSignaling();
  await sleep(2500);
  const gina = await newDevice(stack, 'Gina');
  await joinRoom(gina, 'Gina', code);
  check(await gina.sees(/Joined Room/, 20000), 'a guest joins after the host\'s signaling blip', await gina.text());
  check(await host.sees(/Players \(2\/6\)/), 'host sees them arrive');

  // A join attempted *during* the blip is retried rather than failing.
  host.dropSignaling({ block: true });
  await sleep(500);
  const gus = await newDevice(stack, 'Gus');
  await joinRoom(gus, 'Gus', code);
  await sleep(1500);
  host.restoreSignaling();
  check(await gus.sees(/Joined Room/, 20000), 'a guest who dialed mid-blip still gets in', await gus.text());
  noProblems(host, gina, gus);
  await closeAll(host, gina, gus);
});

await scenario('BJ3', 'Blackjack: joining late — at betting, and mid-hand', async () => {
  const table = await gather('blackjack', 'Hank', ['Gina']);
  await startBlackjack(table);

  const late = await newDevice(stack, 'Lou');
  await joinRoom(late, 'Lou', table.code);
  check(await late.sees(/PLACE YOUR BET/, 15000), 'a late joiner lands straight at the table', await late.text());
  check(await table.host.sees(/Lou \| \$1000/), 'host seats the late joiner');

  for (const device of [table.host, table.guests[0], late]) await device.button('Bet $25').click();
  await table.host.sees(/Lou \| \$25/);
  await table.host.button('Deal').click();
  await table.host.sees(/Dealer/);

  // Someone arriving mid-hand watches, then is dealt in next round.
  const later = await newDevice(stack, 'Mia');
  await joinRoom(later, 'Mia', table.code);
  check(await later.sees(/dealt in on the next hand/, 15000), 'a mid-hand joiner is told they\'re in next hand', await later.text());

  const everyone = { ...table, all: [table.host, table.guests[0], late] };
  const hand = await playOutBlackjackHand(everyone);
  check(hand.finished, 'the hand in progress finishes normally');
  await table.host.button(/Next Hand|New Shoe & Deal/).click();
  check(await later.sees(/PLACE YOUR BET/, 10000), 'the mid-hand joiner gets a seat at the next betting round', await later.text());
  check(await table.host.sees(/Mia \| \$1000/), 'host shows their seat');
  noProblems(table.all, late, later);
  await closeAll(table.all, late, later);
});

await scenario('BJ4', 'Blackjack: a guest reloads the page and keeps seat and chips', async () => {
  const table = await gather('blackjack', 'Hank', ['Gina']);
  const [gina] = table.guests;
  await startBlackjack(table);
  // Give Gina a distinctive stack so "kept her chips" is unambiguous.
  await gina.button('＋ Add funds').click();
  await gina.page.getByLabel('Add funds amount in dollars').fill('250');
  await gina.button(/^Add \$250$/).click();
  check(await table.host.sees(/Gina \| \$1250/), 'guest top-up reaches the host');

  await gina.page.reload();
  check(await gina.sees(/PLACE YOUR BET/, 20000), 'after a reload the guest is back at the table without retyping anything', await gina.text());
  check(await gina.sees(/Gina \(You\) \| \$1250/), 'same seat, same chips', await gina.text());
  await sleep(500);
  const hostText = await table.host.text();
  check((hostText.match(/Gina/g) || []).length <= 2 && /2 players/.test(hostText), 'host still has exactly one Gina', hostText);

  await gina.button('Bet $100').click();
  check(await table.host.sees(/Gina \| \$100/), 'and the reloaded guest can bet');
  await closeAll(table.all);
});

await scenario('BJ5', 'Blackjack: wrong code is reported; sloppy-but-right code works', async () => {
  const host = await newDevice(stack, 'Hank');
  const code = await hostRoom(host, 'Hank');
  const gina = await newDevice(stack, 'Gina');

  await joinRoom(gina, 'Gina', 'BJ-ZZZZ');
  check(await gina.sees(/Room not found/, 20000), 'an unknown code says "Room not found"', await gina.text());

  await gina.page.getByLabel('Room code').fill('nope');
  await gina.button('Join').click();
  check(await gina.sees(/doesn’t look like a room code|Room not found/, 20000), 'a malformed code is rejected with a reason', await gina.text());

  // Lowercase, no prefix, no dash — what people actually type.
  await gina.page.getByLabel('Room code').fill(code.slice(3).toLowerCase());
  await gina.button('Join').click();
  check(await gina.sees(/Joined Room/, 20000), 'the bare code in lowercase joins', await gina.text());
  await sleep(13000); // outlast every timer from the failed attempts
  const text = await gina.text();
  check(/Joined Room/.test(text) && !/Could not|not found/i.test(text), 'still cleanly joined once old timers have fired', text);
  noProblems(host);
  await closeAll(host, gina);
});

await scenario('BJ6', 'Blackjack: a guest\'s game link dies mid-session and heals itself', async () => {
  const table = await gather('blackjack', 'Hank', ['Gina']);
  const [gina] = table.guests;
  await startBlackjack(table);
  await gina.button('Bet $100').click();
  await table.host.sees(/Gina \| \$100/);
  await table.host.button('Bet $25').click();
  await table.host.button('Deal').click();
  await table.host.sees(/Dealer/);

  check(await gina.killGameLink() > 0, 'severed the guest\'s WebRTC link mid-hand');
  check(await gina.sees(/Room: BJ-/, 20000) && await gina.sees(/Dealer/), 'guest reconnects on its own and still sees the hand', await gina.text());
  const hand = await playOutBlackjackHand(table);
  check(hand.finished, 'the hand finishes with the reconnected guest');
  const balances = balancesIn(await table.host.text(), ['Gina']);
  check(balances.Gina !== 1000, 'the guest\'s $100 bet was live through the drop', JSON.stringify(balances));
  await table.host.button(/Next Hand|New Shoe & Deal/).click();
  await gina.sees(/PLACE YOUR BET/);
  await gina.button('Bet $5').click();
  check(await table.host.sees(/Gina \| \$5/), 'guest actions reach the host after the reconnect');
  noProblems(table.all);
  await closeAll(table.all);
});

await scenario('BJ7', 'Blackjack: guest goes fully offline (phone locked) — table carries on, guest returns', async () => {
  const table = await gather('blackjack', 'Hank', ['Gina', 'Gus']);
  const [gina, gus] = table.guests;
  await startBlackjack(table);
  await gina.button('Bet $100').click();
  await table.host.sees(/Gina \| \$100/);
  await table.host.button('Bet $25').click();
  await gus.button('Bet $5').click();
  await table.host.button('Deal').click();
  const first = await playOutBlackjackHand(table);
  check(first.finished, 'a normal first hand');
  const ginaChips = balancesIn(await table.host.text(), ['Gina']).Gina;
  await table.host.button(/Next Hand|New Shoe & Deal/).click();
  await gina.sees(/PLACE YOUR BET/);

  await gina.goOffline();
  check(await table.host.sees(/Gina · away/, 20000), 'host marks the offline guest as away', await table.host.text());
  check(await gina.sees(/Reconnecting…/, 20000), 'the offline guest is told it is reconnecting', await gina.text());

  // The table isn't held hostage: with Gina away and unbet, the host can deal.
  await table.host.button('Bet $25').click();
  await gus.button('Bet $5').click();
  check(await table.host.sees(/\| Deal \|/, 10000), 'host can deal without the away guest', await table.host.text());
  await table.host.button('Deal').click();
  const second = await playOutBlackjackHand({ ...table, all: [table.host, gus] });
  check(second.finished, 'the hand plays out without them');

  await gina.comeOnline();
  check(await gina.sees(/Room: BJ-/, 30000), 'the guest reconnects once back online', await gina.text());
  await table.host.button(/Next Hand|New Shoe & Deal/).click();
  check(await gina.sees(new RegExp(`Gina \\(You\\) \\| \\$${ginaChips}`), 15000),
    `and is dealt back in with the $${ginaChips} they left with`, await gina.text());
  await gina.button('Bet $5').click();
  check(await table.host.sees(/Gina \| \$5/), 'and can bet again');
  await closeAll(table.all);
});

await scenario('BJ8', 'Blackjack: an away player\'s turn doesn\'t stall the hand', async () => {
  const table = await gather('blackjack', 'Hank', ['Gina']);
  const [gina] = table.guests;
  await startBlackjack(table);
  await gina.button('Bet $5').click();
  await table.host.button('Bet $5').click();
  await table.host.sees(/Gina \| \$5/);
  await gina.goOffline(); // bet placed, then vanishes
  await table.host.button('Deal').click();
  // Hank plays his own hand; Gina's seat must be auto-stood for her.
  const started = Date.now();
  const hand = await playOutBlackjackHand({ ...table, all: [table.host] });
  check(hand.finished, 'the hand completes even though a seated player is gone');
  check(Date.now() - started < 60000, `...promptly (${Math.round((Date.now() - started) / 1000)}s)`);
  await closeAll(table.all);
});

await scenario('BJ9', 'Blackjack: host closes the table — guests are told straight away', async () => {
  const table = await gather('blackjack', 'Hank', ['Gina', 'Gus']);
  const [gina, gus] = table.guests;
  await startBlackjack(table);
  // Leaving during betting asks for confirmation.
  table.host.page.once('dialog', (dialog) => dialog.accept());
  await table.host.button('Back to lobby').click();
  check(await gina.sees(/The host closed the table/, 8000), 'guest in the game sees "The host closed the table"', await gina.text());
  check(await gus.sees(/The host closed the table/, 8000), 'so does the other guest');
  check(await gina.button('Try Again').count() === 0, 'no pointless "Try Again" for a closed table');
  await gina.button('Return to Lobby').click();
  check(await gina.sees(/Play Solo/), 'the guest can get back to the lobby');
  await closeAll(table.all);
});

await scenario('BJ10', 'Blackjack: host vanishes without a goodbye — guests notice and can leave', async () => {
  const table = await gather('blackjack', 'Hank', ['Gina']);
  const [gina] = table.guests;
  await startBlackjack(table);
  await table.host.close(); // tab killed: no farewell message
  check(await gina.sees(/Reconnecting…/, 25000), 'guest shows "Reconnecting…" once the host goes quiet', await gina.text());
  gina.page.once('dialog', (dialog) => dialog.accept());
  await gina.button('Back to lobby').click();
  check(await gina.sees(/Play Solo/), 'the guest can still leave to the lobby');
  await gina.close();
});

await scenario('BJ11', 'Blackjack: host removes a player', async () => {
  const table = await gather('blackjack', 'Hank', ['Gina', 'Gus']);
  const [gina, gus] = table.guests;
  await table.host.button('Remove Gina').click();
  check(await gina.sees(/The host removed you/, 8000), 'the removed guest is told why', await gina.text());
  check(await table.host.sees(/Players \(2\/6\)/), 'host\'s list drops to two');
  check(await gus.sees(/Players \(2\/6\)/), 'the other guest\'s list updates too');
  await sleep(8000);
  check(/Players \(2\/6\)/.test(await table.host.text()), 'the removed guest does not auto-rejoin');
  await closeAll(table.all);
});

await scenario('BJ12', 'Blackjack: typed custom amounts for bets and added funds', async () => {
  const table = await gather('blackjack', 'Hank', ['Gina']);
  const [gina] = table.guests;
  await startBlackjack(table);

  // Guest types an odd bet no chip combination makes obvious.
  await gina.button(/Type a custom amount/).click();
  const betField = gina.page.getByLabel('Your bet amount in dollars');
  await betField.fill('5000');
  check(await gina.sees(/The most you can enter is \$1,000/), 'an over-stack bet is refused with the limit', await gina.text());
  check(await gina.page.getByRole('button', { name: 'Bet', exact: true }).isDisabled(), 'and cannot be confirmed');
  await betField.fill('137');
  await betField.press('Enter');
  check(await table.host.sees(/Gina \| \$137/), 'a typed $137 bet reaches the host', await table.host.text());
  check(await gina.sees(/\$137/), 'and shows on the guest');

  // Host types a bet and adds a custom amount of funds.
  await table.host.button(/Type a custom amount/).click();
  await table.host.page.getByLabel('Your bet amount in dollars').fill('42');
  await table.host.button(/^Bet \$42$/).click();
  check(await gina.sees(/Hank \| \$42/), 'the host\'s typed bet syncs to the guest');

  await table.host.button('＋ Add funds').click();
  await table.host.page.getByLabel('Add funds amount in dollars').fill('1,333');
  await table.host.button(/^Add \$1,333$/).click();
  check(await gina.sees(/Hank \| \$2333/), 'the host\'s custom top-up syncs', await gina.text());

  await gina.button('＋ Add funds').click();
  await gina.button('$5,000').click();
  await gina.button(/^Add \$5,000$/).click();
  check(await table.host.sees(/Gina \| \$6000/), 'a guest\'s preset top-up reaches the host', await table.host.text());
  check(await gina.sees(/Balance: \$6000/), 'and their own balance updates', await gina.text());

  // Clear resets the bet.
  await gina.button('Clear').click();
  check(await table.host.sees(/Gina \| \.\.\./), 'Clear resets the guest\'s bet on the host', await table.host.text());

  // Escape closes the dialog without betting.
  await gina.button(/Type a custom amount/).click();
  await gina.page.getByLabel('Your bet amount in dollars').fill('999');
  await gina.page.keyboard.press('Escape');
  await sleep(400);
  check(/Gina \| \.\.\./.test(await table.host.text()), 'Escape cancels without placing a bet');
  noProblems(table.all);
  await closeAll(table.all);
});

await scenario('BJ13', 'Blackjack: the same seat opened in a second tab takes over cleanly', async () => {
  const table = await gather('blackjack', 'Hank', ['Gina']);
  const [gina] = table.guests;
  await startBlackjack(table);
  // A duplicated tab shares the first tab's session storage (same identity).
  const session = await gina.page.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(sessionStorage))));
  const clone = await gina.context.newPage();
  await clone.addInitScript((raw) => {
    for (const [k, v] of Object.entries(JSON.parse(raw))) sessionStorage.setItem(k, v);
    localStorage.setItem('card-app-mode', JSON.stringify('blackjack'));
  }, session);
  await clone.goto(stack.appUrl);
  await clone.waitForFunction(() => document.body.innerText.includes('PLACE YOUR BET'), null, { timeout: 20000 });
  check(await gina.sees(/another tab or device/, 10000), 'the first tab steps aside and says why', await gina.text());
  await sleep(4000);
  check(/2 players/.test(await table.host.text()), 'the host still has one Gina, not two', await table.host.text());
  check((await clone.evaluate(() => document.body.innerText)).includes('PLACE YOUR BET'), 'the new tab holds the seat (no tug-of-war)');
  await closeAll(table.all);
});

await scenario('BJ14', 'Blackjack: insurance is each player\'s own call, and a no-show can\'t stall it', async () => {
  const stacked = stackedInsuranceShoe(3);
  const table = await gather('blackjack', 'Hank', ['Gina', 'Gus'], { hostOpenOptions: { fixedRandom: stacked.value } });
  const [gina, gus] = table.guests;
  await startBlackjack(table);
  for (const device of table.all) await device.button('Bet $100').click();
  await table.host.sees(/Hank \| \$100 \| Gina \| \$100 \| Gus \| \$100/);
  await table.host.button('Deal').click();
  for (const device of table.all) {
    check(await device.sees(/Insurance\?/), `${device.name} is offered insurance (dealer shows an Ace)`, await device.text());
  }

  await gina.button('No Thanks').click();
  check(await gina.sees(/waiting on insurance decisions/), 'Gina declines and is told the table is waiting on the others', await gina.text());
  await sleep(1500);
  check(await table.host.button('Take Insurance').count() === 1 && await gus.button('Take Insurance').count() === 1,
    'her "No Thanks" leaves the offer open for Hank and Gus');

  await table.host.button('Take Insurance').click();
  check(await table.host.sees(/waiting on insurance decisions/), 'Hank insures and waits', await table.host.text());
  check(await gus.button('Take Insurance').count() === 1, 'Gus still has his own decision to make');

  // Gus never answers — his phone drops off instead.
  const waitingSince = Date.now();
  await gus.goOffline();
  const present = { ...table, all: [table.host, gina] };
  let movedOn = false;
  while (!movedOn && Date.now() - waitingSince < 30000) {
    movedOn = !/insurance/i.test(await table.host.text()) && !/insurance/i.test(await gina.text());
    if (!movedOn) await sleep(250);
  }
  check(movedOn, `the hand moves on without him (${Math.round((Date.now() - waitingSince) / 1000)}s)`, await table.host.text());

  const hand = await playOutBlackjackHand(present, { standOnly: true });
  check(hand.finished, 'the hand plays out');
  const payout = (total) => (total > stacked.dealerTotal ? 200 : total === stacked.dealerTotal ? 100 : 0);
  const expected = {
    Hank: 1000 - 100 - 50 + payout(stacked.totals[0]), // the only one who paid for insurance
    Gina: 1000 - 100 + payout(stacked.totals[1]),
    Gus: 1000 - 100 + payout(stacked.totals[2]),
  };
  for (const device of present.all) {
    const got = balancesIn(await device.text(), ['Hank', 'Gina', 'Gus']);
    check(JSON.stringify(got) === JSON.stringify(expected),
      `${device.name} sees insurance charged to Hank alone: ${JSON.stringify(expected)}`, JSON.stringify(got));
  }
  noProblems(present.all);
  await closeAll(table.all);
});

await scenario('BJ15', 'Blackjack: a player who sits on the insurance offer is timed out', async () => {
  const stacked = stackedInsuranceShoe(2);
  const table = await gather('blackjack', 'Hank', ['Gina'], { hostOpenOptions: { fixedRandom: stacked.value } });
  const [gina] = table.guests;
  await startBlackjack(table);
  for (const device of table.all) await device.button('Bet $100').click();
  await table.host.sees(/Hank \| \$100 \| Gina \| \$100/);
  await table.host.button('Deal').click();
  check(await gina.sees(/Insurance\?/), 'both players are offered insurance', await gina.text());
  await table.host.button('No Thanks').click();
  // Gina is connected but never answers.
  await sleep(10000);
  check(/Insurance\?/.test(await gina.text()), 'her offer is still open after 10s');
  const started = Date.now();
  let closed = false;
  while (!closed && Date.now() - started < 20000) {
    closed = !/insurance/i.test(await gina.text()) && !/insurance/i.test(await table.host.text());
    if (!closed) await sleep(250);
  }
  check(closed, `the offer closes by itself (~${10 + Math.round((Date.now() - started) / 1000)}s after the deal)`, await gina.text());
  const hand = await playOutBlackjackHand(table, { standOnly: true });
  check(hand.finished, 'and the hand plays out');
  const payout = (total) => (total > stacked.dealerTotal ? 200 : total === stacked.dealerTotal ? 100 : 0);
  const expected = { Hank: 900 + payout(stacked.totals[0]), Gina: 900 + payout(stacked.totals[1]) };
  const got = balancesIn(await gina.text(), ['Hank', 'Gina']);
  check(JSON.stringify(got) === JSON.stringify(expected), `nobody was charged for insurance: ${JSON.stringify(expected)}`, JSON.stringify(got));
  noProblems(table.all);
  await closeAll(table.all);
});

await scenario('BJ16', 'Blackjack: a first connection attempt that goes nowhere is retried, not reported', async () => {
  const host = await newDevice(stack, 'Hank');
  const code = await hostRoom(host, 'Hank');
  const gina = await newDevice(stack, 'Gina');
  await gina.open('blackjack');
  await gina.button(/Join Room/).click();
  await gina.page.getByPlaceholder('Your name').fill('Gina');
  await gina.page.getByLabel('Room code').fill(code);
  await gina.breakNextLink();
  const started = Date.now();
  await gina.button('Join').click();
  const joined = await gina.sees(/Joined Room/, 30000);
  const seconds = Math.round((Date.now() - started) / 1000);
  check(joined, `the guest gets in on the second dial (${seconds}s)`,
    `${await gina.text()} [guest links: ${await gina.linkStates()}]`);
  check(seconds >= 5, 'the first dial really was dead (the join was not instant)');
  check(await host.sees(/Players \(2\/6\)/), 'the host seats them once');
  check(!/could not connect/i.test(await gina.text()), 'no error was shown along the way');
  noProblems(host, gina);
  await closeAll(host, gina);
});

await scenario('BJ17', 'Blackjack: typing an amount isn\'t disturbed by the table updating underneath', async () => {
  const table = await gather('blackjack', 'Hank', ['Gina']);
  const [gina] = table.guests;
  await startBlackjack(table);
  await gina.button(/Type a custom amount/).click();
  const field = gina.page.getByLabel('Your bet amount in dollars');
  await field.pressSequentially('2');
  // Another player bets — a state sync lands on Gina's device mid-entry.
  await table.host.button('Bet $25').click();
  check(await gina.sees(/Hank \| \$25/), 'the other player\'s bet arrives while the dialog is open', await gina.text());
  await table.host.button('Bet $100').click();
  await gina.sees(/Hank \| \$125/);
  await field.pressSequentially('50');
  check(await field.inputValue() === '250', 'the digits typed before and after the update are all there', await field.inputValue());
  await field.press('Enter');
  check(await table.host.sees(/Gina \| \$250/, 8000), 'and the host receives the $250 bet', await table.host.text());
  noProblems(table.all);
  await closeAll(table.all);
});

await scenario('BJ18', 'Blackjack: a player removed while disconnected is told when their device reconnects', async () => {
  const table = await gather('blackjack', 'Hank', ['Gina']);
  const [gina] = table.guests;
  await gina.goOffline();
  check(await table.host.sees(/Gina\W*reconnecting/, 30000), 'the host sees the guest drop', await table.host.text());
  await table.host.button('Remove Gina').click();
  check(await table.host.sees(/Players \(1\/6\)/), 'the host removes them');
  await gina.comeOnline();
  check(await gina.sees(/The host removed you/, 30000), 'their device reconnects and is told it was removed', await gina.text());
  await sleep(6000);
  check(/Players \(1\/6\)/.test(await table.host.text()), 'and does not slip back into the room', await table.host.text());
  await closeAll(table.all);
});

await scenario('LINK', 'Scan-to-join link: /?join=CODE opens the right game with the code filled in', async () => {
  for (const [game, joinedText] of [['blackjack', /Joined Room/], ['holdem', /Joined (Room|Table)/]]) {
    const host = await newDevice(stack, 'Hank');
    const code = await hostRoom(host, 'Hank', game);
    const qr = host.page.getByRole('img', { name: `QR code to join room ${code}` });
    check(await qr.waitFor({ timeout: 5000 }).then(() => true, () => false),
      `${game}: the host's room shows a QR code for ${code}`);
    const gina = await newDevice(stack, 'Gina');
    await gina.page.goto(`${stack.appUrl}/?join=${code}`); // what the QR encodes
    const field = gina.page.getByLabel('Room code');
    check(await field.inputValue().catch(() => null) === code, `${game}: the link lands on the join form with the code filled in`, await gina.text());
    await gina.page.getByPlaceholder('Your name').fill('Gina');
    await gina.button('Join').click();
    check(await gina.sees(joinedText, 20000), `${game}: one tap later the guest is in`, await gina.text());
    noProblems(host, gina);
    await closeAll(host, gina);
  }
});

await scenario('BJ19', 'Blackjack: after the table closes, the lobby opens on its menu — not on the spent room code', async () => {
  const host = await newDevice(stack, 'Hank');
  const code = await hostRoom(host, 'Hank', 'blackjack');
  // Gina arrives by scanned link; Gus types the code and later reloads mid-game.
  const gina = await newDevice(stack, 'Gina');
  await gina.page.goto(`${stack.appUrl}/?join=${code}`);
  await gina.page.getByPlaceholder('Your name').fill('Gina');
  await gina.button('Join').click();
  check(await gina.sees(/Joined Room/, 20000), 'a guest joins by link', await gina.text());
  const gus = await newDevice(stack, 'Gus');
  await joinRoom(gus, 'Gus', code, 'blackjack');
  const table = { host, guests: [gina, gus], all: [host, gina, gus], code };
  await startBlackjack(table);
  await gus.page.reload();
  check(await gus.sees(/PLACE YOUR BET/, 25000), 'another guest reloads and resumes the seat', await gus.text());

  host.page.once('dialog', (dialog) => dialog.accept());
  await host.button('Back to lobby').click();
  for (const [guest, how] of [[gina, 'joined by link'], [gus, 'reloaded mid-game']]) {
    check(await guest.sees(/The host closed the table/, 8000), `the guest who ${how} is told the table closed`, await guest.text());
    await guest.button('Return to Lobby').click();
    check(await guest.sees(/Play Solo/, 5000), `…and lands on the lobby menu`, await guest.text());
    check(await guest.page.getByLabel('Room code').count() === 0, `…with no join form holding the old code`, await guest.text());
  }
  // The link is spent for good: a round of solo play and back still shows the menu.
  await gina.button(/Play Solo/).click();
  await gina.button('Start Game').click();
  check(await gina.sees(/PLACE YOUR BET/, 5000), 'the guest starts a solo game', await gina.text());
  gina.page.once('dialog', (dialog) => dialog.accept());
  await gina.button('Back to lobby').click();
  check(await gina.sees(/Create Room/, 5000) && await gina.page.getByLabel('Room code').count() === 0,
    'after solo play the lobby is still the menu', await gina.text());
  noProblems(host, gina, gus);
  await closeAll(table.all);
});

// Deal (again, if a natural ends a hand early) until it is the guest's turn.
async function dealUntilGuestTurn(table, guest) {
  for (let round = 0; round < 5; round++) {
    for (const device of table.all) await device.button('Bet $25').click();
    await table.host.sees(new RegExp(`${guest.name} \\| \\$25`));
    await table.host.button(/^(Deal|New Shoe & Deal)$/).click();
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      if (await guest.button('Stand').count()) return true;
      if (await table.host.button(/Next Hand|New Shoe & Deal/).count()) break;
      for (const device of table.all) {
        const decline = device.button('No Thanks');
        if (await decline.count()) await decline.click().catch(() => {});
      }
      const stand = table.host.button('Stand');
      if (await stand.count()) await stand.click().catch(() => {});
      await sleep(250);
    }
    await table.host.button(/Next Hand|New Shoe & Deal/).click();
    await guest.sees(/PLACE YOUR BET/);
  }
  return false;
}

await scenario('BJ20', 'Blackjack: a guest who can\'t reach the host isn\'t shown buttons that do nothing', async () => {
  const table = await gather('blackjack', 'Hank', ['Gina']);
  const [gina] = table.guests;
  await startBlackjack(table);
  check(await dealUntilGuestTurn(table, gina), 'it is the guest\'s turn: Hit / Stand are showing', await gina.text());
  await gina.goOffline();
  check(await gina.sees(/Your turn — reconnecting…/, 15000), 'offline on her turn: "Your turn — reconnecting…"', await gina.text());
  check(await gina.button('Stand').count() === 0, '…and the action buttons are gone');
  await gina.comeOnline();
  // Back in time, her buttons return and she stands; back too late, the host
  // has already stood for her. Either way the hand reaches a result.
  const next = table.host.button(/Next Hand|New Shoe & Deal/);
  for (let i = 0; i < 120 && !await next.count(); i++) {
    const stand = gina.button('Stand');
    if (await stand.count()) await stand.click().catch(() => {});
    await sleep(250);
  }
  check(await next.count() > 0, 'back online, the hand carries on to a result', await table.host.text());
  await table.host.button(/Next Hand|New Shoe & Deal/).click();
  check(await gina.sees(/PLACE YOUR BET/, 30000), 'she is back for the next hand', await gina.text());

  check(await dealUntilGuestTurn(table, gina), 'her turn again', await gina.text());
  await table.host.button('Back to lobby').click(); // mid-hand: no confirmation
  check(await gina.sees(/The host closed the table/, 8000), 'the host closes the table on her turn', await gina.text());
  check(await gina.button('Stand').count() === 0 && await gina.button('Hit').count() === 0, 'her action buttons are gone', await gina.text());
  noProblems(table.all);
  await closeAll(table.all);
});

await scenario('BJ21', 'Blackjack: the host can deal without a player who is here but not betting', async () => {
  const table = await gather('blackjack', 'Hank', ['Gina', 'Gus']);
  const [gina, gus] = table.guests;
  await startBlackjack(table);
  const waiting = table.host.button('Waiting for bets...');
  check(await waiting.count() === 1 && await waiting.isDisabled(), 'nothing to deal until the host has bet', await table.host.text());
  await table.host.button('Bet $25').click();
  check(await table.host.sees(/Deal without 2 players/), 'host is in, two to go: "Deal without 2 players"', await table.host.text());
  await gina.button('Bet $100').click();
  check(await table.host.sees(/Deal without Gus/), 'one to go: the button names him — "Deal without Gus"', await table.host.text());

  await table.host.button('Deal without Gus').click();
  check(await gus.sees(/dealt in on the next hand/, 10000), 'Gus is told he is sitting this hand out', await gus.text());
  check(!(await gus.text()).includes('Net:'), 'and while he has no stack in play he is not shown a net result', await gus.text());
  const hand = await playOutBlackjackHand({ ...table, all: [table.host, gina] });
  check(hand.finished, 'Hank and Gina play the hand to a result', await table.host.text());
  const names = ['Hank', 'Gina', 'Gus'];
  check(Object.keys(balancesIn(await table.host.text(), names)).join() === 'Hank,Gina', 'the results list the two who played', await table.host.text());

  await table.host.button(/Next Hand|New Shoe & Deal/).click();
  check(await gus.sees(/PLACE YOUR BET/, 10000), 'at the next betting round Gus is back at the table', await gus.text());
  check(await table.host.sees(/Gus \| \$1000/), 'with the stack he had', await table.host.text());
  for (const device of table.all) await device.button('Bet $25').click();
  const deal = table.host.button(/^(Deal|New Shoe & Deal)$/);
  check(await deal.waitFor({ timeout: 10000 }).then(() => true, () => false), 'with everyone in, it is a plain "Deal" again', await table.host.text());
  await deal.click();
  const second = await playOutBlackjackHand(table);
  check(second.finished, 'and all three play the next hand');
  check(Object.keys(balancesIn(await table.host.text(), names)).length === 3, 'the results list all three', await table.host.text());
  noProblems(table.all);
  await closeAll(table.all);
});

await scenario('BJ22', 'Blackjack: guests see the turn clock, and a table they can\'t reach looks out of reach', async () => {
  const table = await gather('blackjack', 'Hank', ['Gina']);
  const [gina] = table.guests;
  table.host.page.on('dialog', (dialog) => dialog.accept().catch(() => {}));
  await startBlackjack(table);

  // Offline at betting: the chips are still on screen, but dimmed and dead.
  // She happens to be typing a bet when it happens.
  await gina.button(/Type a custom amount/).click();
  check(await gina.page.getByRole('dialog').count() === 1, 'she opens the bet dialog');
  await gina.goOffline();
  check(await gina.sees(/Reconnecting…/, 15000), 'offline at betting: the guest is told she is reconnecting', await gina.text());
  check(await gina.page.getByRole('dialog').count() === 0, 'the dialog she had open is closed, not left stranded');
  check(await gina.page.locator('.bj-bottom [inert]').count() === 1, 'her betting controls are taken out of reach', await gina.page.locator('.bj-bottom').innerHTML().then((h) => h.slice(0, 200)));
  await gina.button('Bet $25').click({ force: true, timeout: 2000 }).catch(() => {});
  const ownBet = async () => (await gina.page.locator('.bj-bottom .display-num').first().innerText()).trim();
  check(await ownBet() === '$0', 'tapping a chip while offline does not pretend to bet', await ownBet());
  await gina.comeOnline();
  check(await gina.sees(/Room: BJ-/, 30000), 'she reconnects', await gina.text());
  check(await gina.page.locator('.bj-bottom [inert]').count() === 0, 'and her controls are live again');

  // Her turn: she sees the same clock the host is running, down to the moment
  // the host stands for her.
  check(await dealUntilGuestTurn(table, gina), 'it is the guest\'s turn', await gina.text());
  const clockOn = async (device) => Number((await device.text()).match(/\| (\d+)s( \||$)/)?.[1] ?? NaN);
  const first = await clockOn(gina);
  check(first >= 20 && first <= 30, `she sees a turn clock (${first}s)`, await gina.text());
  const hostFirst = await clockOn(table.host);
  check(Math.abs(hostFirst - first) <= 2, `in step with the host's (${hostFirst}s)`, await table.host.text());
  let lowest = first;
  const deadline = Date.now() + 40000;
  while (Date.now() < deadline && await gina.button('Stand').count()) {
    const now = await clockOn(gina);
    if (Number.isFinite(now)) lowest = Math.min(lowest, now);
    await sleep(300);
  }
  check(await gina.button('Stand').count() === 0, 'left alone, her hand is stood for her', await gina.text());
  check(lowest <= 2, `no sooner than her own clock ran out (it had reached ${lowest}s)`);

  // The table closes at the results: nothing left on screen suggests otherwise.
  const next = table.host.button(/Next Hand|New Shoe & Deal/);
  check(await next.waitFor({ timeout: 20000 }).then(() => true, () => false), 'the hand reaches a result', await table.host.text());
  check(await gina.sees(/Waiting for host/, 5000), 'the guest waits for the host to deal', await gina.text());
  await table.host.button('Back to lobby').click();
  check(await gina.sees(/The host closed the table/, 8000), 'the host closes the table', await gina.text());
  check(!(await gina.text()).includes('Waiting for host'), 'she is no longer told to wait for the host', await gina.text());
  check(await gina.page.locator('.bj-bottom [inert]').count() === 1, 'and what is left of the table is out of reach');
  await gina.button('Return to Lobby').click();
  check(await gina.sees(/Create Room/, 5000), 'she can go back to the lobby', await gina.text());
  noProblems(table.all);
  await closeAll(table.all);
});

await scenario('BJ23', 'Blackjack: a host tab back from the background reopens its server link once, and friends can join', async () => {
  const host = await newDevice(stack, 'Hank');
  const code = await hostRoom(host, 'Hank');
  check(host.signalingConnections() === 1, 'the host starts with one connection to the server', `${host.signalingConnections()}`);

  // Behind another tab: timers are held back, so each late tick finds a long
  // gap. That must not make the host drop a link that is working fine.
  await host.setHidden(true);
  await host.nap(20000);
  await sleep(3000);
  await host.nap(20000);
  await sleep(3000);
  check(host.signalingConnections() === 1, 'hidden, with its timers held back: the connection is left alone', `${host.signalingConnections()}`);
  const early = await newDevice(stack, 'Gina');
  await joinRoom(early, 'Gina', code);
  check(await early.sees(/Joined Room/, 20000), 'a friend can join while the host tab is still hidden', await early.text());

  // Back in front. The visibility change and the next (late) tick both see a
  // tab that has just woken up; between them the link is reopened once.
  await host.nap(20000);
  await host.setHidden(false);
  await sleep(5000);
  const reopened = host.signalingConnections() - 1;
  check(reopened === 1, `back in front: the connection is refreshed once (${reopened} time${reopened === 1 ? '' : 's'})`);
  const late = await newDevice(stack, 'Gus');
  await joinRoom(late, 'Gus', code);
  check(await late.sees(/Joined Room/, 20000), 'and another friend can join straight after', await late.text());
  check(await host.sees(/Players \(3\/6\)/), 'the host sees all three');
  noProblems(host, early, late);
  await closeAll(host, early, late);
});

// ---- Hold'em ---------------------------------------------------------------

async function startHoldem(table) {
  await table.host.button('Start Game').click();
  for (const device of table.all) {
    if (!await device.sees(/POT/)) throw new Error(`${device.name} never reached the table`);
  }
}

// Play the current hold'em hand: whoever has action checks or calls (so the
// hand reaches showdown), or folds when asked to.
async function playOutHoldemHand(table, { fold = () => false } = {}) {
  const deadline = Date.now() + 90000;
  let actions = 0;
  while (Date.now() < deadline) {
    if (await table.host.button(/^(Next Hand|Deal)$/).count()) break;
    for (const device of table.all) {
      if (!await device.button('Fold').count()) continue;
      const choice = fold(device) ? device.button('Fold')
        : await device.button('Check').count() ? device.button('Check')
          : device.button(/^Call \$/);
      await choice.click().catch(() => {});
      actions++;
      break;
    }
    await sleep(250);
  }
  return { finished: await table.host.button(/^(Next Hand|Deal)$/).count() > 0, actions };
}

const totalChips = (text, names) => names
  .map((n) => Number(text.match(new RegExp(`${n}(?: \\(You\\))?[^$]*\\$(\\d+)`))?.[1] ?? NaN))
  .reduce((a, b) => a + b, 0);

await scenario('HE1', 'Hold\'em: three devices play hands to showdown; chips are conserved', async () => {
  const table = await gather('holdem', 'Hank', ['Gina', 'Gus']);
  await startHoldem(table);
  for (const device of table.all) {
    const text = await device.text();
    check(['Hank', 'Gina', 'Gus'].every((n) => text.includes(n)), `${device.name} sees all three players at the table`, text);
  }
  for (let handNo = 1; handNo <= 2; handNo++) {
    const hand = await playOutHoldemHand(table);
    check(hand.finished, `hand ${handNo} reaches a result (${hand.actions} actions)`);
    for (const device of table.all) {
      check(await device.sees(/takes? the pot/), `hand ${handNo}: ${device.name} sees who won`, await device.text());
    }
    // Total chips across the three stacks never change.
    const total = totalChips(await table.host.text(), ['Hank', 'Gina', 'Gus']);
    check(total === 3000, `hand ${handNo}: stacks still total $3000 on the host`, `total ${total} — ${await table.host.text()}`);
    await table.host.button('Next Hand').click();
    await table.host.sees(/Pre-flop/);
  }
  noProblems(table.all);
  await closeAll(table.all);
});

await scenario('HE2', 'Hold\'em: a dropped player is folded for them; they return to their seat', async () => {
  const table = await gather('holdem', 'Hank', ['Gina', 'Gus']);
  const [gina, gus] = table.guests;
  await startHoldem(table);
  await gina.goOffline();
  // Hank and Gus keep checking/calling; Gina's seat must act on its own.
  const hand = await playOutHoldemHand({ ...table, all: [table.host, gus] });
  check(hand.finished, 'the hand completes without the dropped player', await table.host.text());

  await gina.comeOnline();
  check(await gina.sees(/Hand over · HE-|Between hands · HE-|Pre-flop · HE-/, 30000), 'the dropped player reconnects to the table', await gina.text());
  await table.host.button(/^(Next Hand|Deal)$/).click();
  await table.host.sees(/Pre-flop/);
  check(await gina.sees(/Gina/) && (await gina.page.locator('.bj-bottom').innerText()).includes('Gina'),
    'and is dealt into the next hand in their own seat', await gina.text());
  const second = await playOutHoldemHand(table);
  check(second.finished, 'the next hand plays with all three');
  await closeAll(table.all);
});

await scenario('HE4', 'Hold\'em heads-up: the guest drops between hands, comes back, and is dealt in again', async () => {
  const table = await gather('holdem', 'Hank', ['Gina']);
  const [gina] = table.guests;
  await startHoldem(table);
  const first = await playOutHoldemHand(table);
  check(first.finished, 'the first hand finishes');
  const stack = Number((await gina.page.locator('.bj-bottom').innerText()).match(/\$(\d+)/)?.[1]);

  await gina.goOffline();
  check(await table.host.sees(/Gina\W*AWAY/i, 30000), 'the host sees the guest go away', await table.host.text());
  const waiting = table.host.button('Waiting for players…');
  check(await waiting.count() === 1 && await waiting.isDisabled(),
    'with nobody to play, the host is told the table is waiting instead of being offered a deal', await table.host.text());

  await gina.comeOnline();
  check(await gina.sees(/Hand over · HE-/, 30000), 'the guest reconnects to the table', await gina.text());
  const deal = table.host.button('Next Hand');
  check(await deal.waitFor({ timeout: 10000 }).then(() => deal.isEnabled(), () => false), 'the host can deal again once the guest is back');
  await deal.click();
  check(await gina.sees(/Pre-flop · HE-/, 10000) && (await gina.page.locator('.bj-bottom').innerText()).includes('Gina'),
    'and the guest is dealt back in', await gina.text());
  const text = await gina.page.locator('.bj-bottom').innerText();
  const now = Number(text.match(/\$(\d+)/)?.[1]);
  check(Math.abs(now - stack) <= 10, `with the stack they left with ($${stack}, now $${now} after blinds)`, text);
  const second = await playOutHoldemHand(table);
  check(second.finished, 'the next hand plays out heads-up');
  noProblems(table.all);
  await closeAll(table.all);
});

await scenario('HE3', 'Hold\'em: late joiner is seated next hand; custom raise and top-up sync', async () => {
  const table = await gather('holdem', 'Hank', ['Gina']);
  const [gina] = table.guests;
  await startHoldem(table);

  const late = await newDevice(stack, 'Lou');
  await joinRoom(late, 'Lou', table.code, 'holdem');
  check(await late.sees(/dealt in on the next hand/, 15000), 'a mid-hand joiner watches until the next hand', await late.text());

  // Whoever is first to act types a custom raise.
  let raiser = null;
  for (let i = 0; i < 40 && !raiser; i++) {
    for (const device of table.all) {
      if (await device.button(/Type a custom (bet|raise)/).count()) { raiser = device; break; }
    }
    if (!raiser) await sleep(250);
  }
  check(Boolean(raiser), 'someone is offered a custom bet size');
  if (raiser) {
    await raiser.button(/Type a custom (bet|raise)/).click();
    const field = raiser.page.getByRole('dialog').getByRole('textbox');
    await field.fill('73');
    await field.press('Enter');
    const other = raiser === table.host ? gina : table.host;
    check(await other.sees(/Call \$\d+/, 8000) && await other.sees(/\$73/), 'the typed $73 raise shows up on the other device', await other.text());
  }
  const hand = await playOutHoldemHand(table);
  check(hand.finished, 'the hand finishes');

  // Between hands a guest tops up a custom amount.
  await gina.button('＋ Add funds').click();
  await gina.page.getByLabel('Add funds amount in dollars').fill('640');
  const before = Number((await gina.page.locator('.bj-bottom').innerText()).match(/\$(\d+)/)?.[1]);
  await gina.button(/^Add \$640$/).click();
  check(await gina.sees(new RegExp(`\\$${before + 640}`), 8000), `guest's stack goes from $${before} to $${before + 640}`, await gina.text());
  check(await table.host.sees(new RegExp(`\\$${before + 640}`), 8000), 'and the host sees the same stack');

  await table.host.button('Next Hand').click();
  check(await late.sees(/Lou/) && await late.sees(/Pre-flop/, 10000)
    && (await late.page.locator('.bj-bottom').innerText()).includes('Lou'),
  'the late joiner is dealt into the next hand', await late.text());
  noProblems(table.all, late);
  await closeAll(table.all, late);
});

await scenario('HE5', 'Hold\'em: a guest who can\'t reach the host isn\'t shown buttons that do nothing', async () => {
  const table = await gather('holdem', 'Hank', ['Gina']);
  const [gina] = table.guests;
  await startHoldem(table);
  // Hank checks/calls (and deals) until the action is on Gina.
  const untilGinasTurn = async () => {
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline) {
      if (await gina.button('Fold').count()) return true;
      const deal = table.host.button(/^(Next Hand|Deal)$/);
      if (await deal.count() && await deal.isEnabled()) await deal.click().catch(() => {});
      else if (await table.host.button('Fold').count()) {
        const choice = await table.host.button('Check').count() ? table.host.button('Check') : table.host.button(/^Call \$/);
        await choice.click().catch(() => {});
      }
      await sleep(250);
    }
    return false;
  };
  check(await untilGinasTurn(), 'the action is on the guest: Fold / Call are showing', await gina.text());
  await gina.goOffline();
  check(await gina.sees(/Your turn — reconnecting…/, 15000), 'offline on her turn: "Your turn — reconnecting…"', await gina.text());
  check(await gina.button('Fold').count() === 0, '…and the action buttons are gone');
  await gina.comeOnline();
  check(await gina.sees(/(Hand over|Between hands|Pre-flop|Flop|Turn|River) · HE-/, 30000), 'she reconnects', await gina.text());

  check(await untilGinasTurn(), 'the action is on her again', await gina.text());
  table.host.page.once('dialog', (dialog) => dialog.accept());
  await table.host.button('Back to lobby').click();
  check(await gina.sees(/The host closed the table/, 8000), 'the host closes the table on her turn', await gina.text());
  check(await gina.button('Fold').count() === 0 && await gina.button(/^Call \$/).count() === 0, 'her action buttons are gone', await gina.text());
  noProblems(table.all);
  await closeAll(table.all);
});

// Everyone else checks or calls (and the host deals) until the action is on
// `target`.
async function untilHoldemTurn(table, target, timeout = 45000) {
  const others = table.all.filter((device) => device !== target);
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await target.button('Fold').count()) return true;
    const deal = table.host.button(/^(Next Hand|Deal)$/);
    if (await deal.count() && await deal.isEnabled()) await deal.click().catch(() => {});
    else {
      for (const device of others) {
        if (!await device.button('Fold').count()) continue;
        const choice = await device.button('Check').count() ? device.button('Check') : device.button(/^Call \$/);
        await choice.click().catch(() => {});
        break;
      }
    }
    await sleep(250);
  }
  return false;
}

await scenario('HE6', 'Hold\'em: a player who is here but not acting is timed out, and stops holding up the table', async () => {
  const table = await gather('holdem', 'Hank', ['Gina', 'Gus']);
  const [gina, gus] = table.guests;
  const active = { ...table, all: [table.host, gina] };
  await startHoldem(table);
  check(await untilHoldemTurn(table, gus), 'the action is on Gus', await gus.text());
  const startedAt = Date.now();
  const clockOn = async (device) => Number((await device.text()).match(/Blinds \$5\/\$10 \| (\d+)s/)?.[1] ?? NaN);
  const gusClock = await clockOn(gus);
  check(gusClock >= 35 && gusClock <= 45, `Gus sees a clock on his turn (${gusClock}s)`, await gus.text());
  const ginaClock = await clockOn(gina);
  check(Math.abs(ginaClock - gusClock) <= 2, `and so does the rest of the table (${ginaClock}s)`, await gina.text());

  // Gus opens the raise dialog, and then does nothing.
  await gus.button(/Type a custom (bet|raise)/).click();
  check(await gus.page.getByRole('dialog').count() === 1, 'he opens the raise dialog and leaves it');
  check(await gus.sees(/You ran out of time/, 60000), 'when it runs out he is told so', await gus.text());
  check(await gus.page.getByRole('dialog').count() === 0, 'the dialog went with the turn');
  const waited = (Date.now() - startedAt) / 1000;
  check(waited >= 35 && waited <= 55, `after the limit, not before (${waited.toFixed(0)}s)`);
  check(await gus.button('Fold').count() === 0, 'his seat has acted for him');
  check(await table.host.sees(/Gus\W*AWAY/i, 5000) || await table.host.sees(/Gus\W*Folded/i, 1000),
    'the others see his seat as away (or folded)', await table.host.text());

  // From here his seat plays on the short clock: a whole hand with him still
  // idle takes less than one full turn limit.
  const first = await playOutHoldemHand(active);
  check(first.finished, 'the hand finishes without him', await table.host.text());
  await table.host.button('Next Hand').click();
  await table.host.sees(/Pre-flop/);
  const secondStart = Date.now();
  const second = await playOutHoldemHand(active);
  const secondTook = (Date.now() - secondStart) / 1000;
  check(second.finished, 'the next hand finishes too', await table.host.text());
  check(secondTook < 40, `without another long wait for him (${secondTook.toFixed(0)}s for the whole hand)`);
  check(await table.host.sees(/Gus\W*(AWAY|Folded)/i, 3000), 'he is still shown as away', await table.host.text());

  // He comes back.
  await gus.button('I’m back').click();
  check(await gus.page.waitForFunction(() => !document.body.innerText.includes('You ran out of time'), null, { timeout: 5000 }).then(() => true, () => false),
    '"I\'m back" clears the notice', await gus.text());
  await table.host.button('Next Hand').click();
  await table.host.sees(/Pre-flop/);
  check(await untilHoldemTurn(table, gus), 'next hand the action reaches him again', await gus.text());
  const back = await clockOn(gus);
  check(back >= 35, `on a full clock (${back}s)`, await gus.text());
  check(await gus.page.getByRole('dialog').count() === 0, 'and the raise dialog from his timed-out turn has not come back by itself');
  const third = await playOutHoldemHand(table);
  check(third.finished, 'and he plays the hand himself');
  const total = totalChips(await table.host.text(), ['Hank', 'Gina', 'Gus']);
  check(total === 3000, 'the stacks still total $3000', `total ${total} — ${await table.host.text()}`);

  // Closing the table leaves nothing on a guest's screen that suggests play.
  await table.host.button('Next Hand').click();
  await table.host.sees(/Pre-flop/);
  table.host.page.on('dialog', (dialog) => dialog.accept().catch(() => {}));
  await table.host.button('Back to lobby').click();
  check(await gina.sees(/The host closed the table/, 8000), 'the host closes the table mid-hand', await gina.text());
  const after = await gina.text();
  check(!/is thinking|Waiting for (Hank|Gus)|\d+s( \||$)/.test(after), 'no "thinking", "waiting" or clock is left on a guest\'s screen', after);
  noProblems(table.all);
  await closeAll(table.all);
});

await stack.stop();
process.exit(summarize() ? 0 : 1);
