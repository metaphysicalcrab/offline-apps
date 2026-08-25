import { dealCard } from './blackjack.js';

export const BACCARAT_BETS = {
  PLAYER: 'player',
  BANKER: 'banker',
  TIE: 'tie',
};

// Winnings per unit staked. Banker wins pay 19:20 (the standard 5% commission);
// tie pays 8:1. resolveBet returns stake + winnings.
export const BACCARAT_PAYOUTS = {
  player: 1,
  banker: 0.95,
  tie: 8,
};

const BACCARAT_RANK_VALUES = {
  A: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7,
  8: 8, 9: 9, 10: 0, J: 0, Q: 0, K: 0,
};

export function baccaratValue(card) {
  return BACCARAT_RANK_VALUES[card.rank];
}

export function handTotal(cards) {
  let total = 0;
  for (const card of cards) {
    total += baccaratValue(card);
  }
  return total % 10;
}

// Standard punto banco tableau for the banker's third card, applied only when
// the player drew a third card. `playerThirdValue` is the baccarat value of
// the player's third card (0-9).
function bankerDrawsThird(bankerTotal, playerThirdValue) {
  if (bankerTotal <= 2) return true;
  if (bankerTotal === 3) return playerThirdValue !== 8;
  if (bankerTotal === 4) return playerThirdValue >= 2 && playerThirdValue <= 7;
  if (bankerTotal === 5) return playerThirdValue >= 4 && playerThirdValue <= 7;
  if (bankerTotal === 6) return playerThirdValue >= 6 && playerThirdValue <= 7;
  return false;
}

// Plays one full round of punto banco from the top of the shoe. The input shoe
// is never mutated; the returned shoe is what remains after the deal.
export function playRound(shoe) {
  let remaining = shoe;
  const playerCards = [];
  const bankerCards = [];

  const draw = (hand) => {
    const result = dealCard(remaining);
    remaining = result.shoe;
    hand.push(result.card);
    return result.card;
  };

  // Initial deal alternates player, banker, player, banker.
  draw(playerCards);
  draw(bankerCards);
  draw(playerCards);
  draw(bankerCards);

  let playerTotal = handTotal(playerCards);
  let bankerTotal = handTotal(bankerCards);

  // A natural 8 or 9 on either side ends the round immediately.
  const natural = playerTotal >= 8 || bankerTotal >= 8;

  if (!natural) {
    let playerThird = null;
    if (playerTotal <= 5) {
      playerThird = draw(playerCards);
      playerTotal = handTotal(playerCards);
    }

    // If the player stood, the banker plays by the same 0-5 draw / 6-7 stand
    // rule; otherwise the banker follows the third-card tableau.
    const bankerDraws = playerThird === null
      ? bankerTotal <= 5
      : bankerDrawsThird(bankerTotal, baccaratValue(playerThird));

    if (bankerDraws) {
      draw(bankerCards);
      bankerTotal = handTotal(bankerCards);
    }
  }

  let outcome;
  if (playerTotal > bankerTotal) {
    outcome = BACCARAT_BETS.PLAYER;
  } else if (bankerTotal > playerTotal) {
    outcome = BACCARAT_BETS.BANKER;
  } else {
    outcome = BACCARAT_BETS.TIE;
  }

  return { playerCards, bankerCards, playerTotal, bankerTotal, outcome, shoe: remaining };
}

// Returns the total chips handed back for a bet: 0 on a loss, stake plus
// winnings on a win, and the stake alone (push) for player/banker bets when
// the round ties.
export function resolveBet(betType, amount, outcome) {
  if (betType === outcome) {
    return amount + amount * BACCARAT_PAYOUTS[betType];
  }
  if (outcome === BACCARAT_BETS.TIE) {
    return amount;
  }
  return 0;
}
