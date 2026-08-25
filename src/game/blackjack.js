import { SUITS, RANKS } from '../constants.js';
import { BLACKJACK_RANK_VALUES, HAND_STATUS, BLACKJACK_ACTIONS } from '../constants.js';

export function createShoe(deckCount = 6) {
  const cards = [];
  let id = 0;
  for (let d = 0; d < deckCount; d++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        cards.push({ id: id++, suit, rank });
      }
    }
  }
  return shuffleCards(cards);
}

export function shuffleCards(cards) {
  const shuffled = [...cards];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function dealCard(shoe) {
  if (shoe.length === 0) return null;
  const newShoe = [...shoe];
  const card = newShoe.pop();
  return { card, shoe: newShoe };
}

export function calculateHand(cards) {
  let total = 0;
  let aces = 0;

  for (const card of cards) {
    const val = BLACKJACK_RANK_VALUES[card.rank];
    total += val;
    if (card.rank === 'A') aces++;
  }

  // Reduce aces from 11 to 1 as needed. After the loop, `aces` is the number
  // of aces still counted as 11 — the definition of a soft hand.
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }

  return { total, soft: aces > 0 };
}

export function isBlackjack(cards) {
  if (cards.length !== 2) return false;
  const { total } = calculateHand(cards);
  return total === 21;
}

export function isBusted(cards) {
  return calculateHand(cards).total > 21;
}

export function canSplit(hand, totalHands, resplitLimit, chips, doubleAfterSplit) {
  if (hand.cards.length !== 2) return false;
  if (totalHands >= resplitLimit) return false;
  if (chips < hand.bet) return false;
  return hand.cards[0].rank === hand.cards[1].rank;
}

export function canDouble(hand, chips) {
  if (hand.cards.length !== 2) return false;
  // "Double for less": the player may double as long as they have any chips
  // left. If they can't cover the full original bet they wager whatever
  // remains (see the DOUBLE reducer), rather than the option being hidden.
  if (chips <= 0) return false;
  return true;
}

export function canSurrender(hand, isFirstAction) {
  return hand.cards.length === 2 && isFirstAction;
}

export function shouldDealerHit(cards, standsSoft17) {
  const { total, soft } = calculateHand(cards);
  if (total < 17) return true;
  if (total === 17 && soft && !standsSoft17) return true;
  return false;
}

export function shouldOfferInsurance(dealerCards) {
  return dealerCards.length >= 1 && dealerCards[0].rank === 'A';
}

export function resolveHand(playerHand, dealerTotal, dealerBlackjack, config) {
  const { cards, bet, status, insuranceBet } = playerHand;

  if (status === HAND_STATUS.SURRENDER) {
    return { payout: Math.ceil(bet / 2), result: 'surrender' };
  }

  const playerResult = calculateHand(cards);
  const playerTotal = playerResult.total;
  // Only the original two-card deal earns the natural-blackjack bonus. A
  // two-card 21 made after a split is a regular 21 (pays 1:1), so trust the
  // status set at deal time rather than re-deriving from the cards.
  const playerBJ = status === HAND_STATUS.BLACKJACK;

  let payout = 0;
  let result = 'loss';
  // `bet` already holds the full committed wager — the DOUBLE reducer folds the
  // (possibly partial) doubled stake into it — so no extra multiplier is needed.
  const totalBet = bet;

  // Insurance pays 2:1 — the stake was already deducted when taken, so a
  // winning insurance bet returns the stake plus twice the stake.
  let insurancePayout = 0;
  if (insuranceBet > 0) {
    insurancePayout = dealerBlackjack ? insuranceBet * 3 : 0;
  }

  if (status === HAND_STATUS.BUST) {
    result = 'bust';
    payout = 0;
  } else if (playerBJ && dealerBlackjack) {
    result = 'push';
    payout = totalBet;
  } else if (playerBJ) {
    result = 'blackjack';
    payout = totalBet + Math.ceil(bet * config.blackjackPays);
  } else if (dealerBlackjack) {
    result = 'loss';
    payout = 0;
  } else if (dealerTotal > 21) {
    result = 'win';
    payout = totalBet * 2;
  } else if (playerTotal > dealerTotal) {
    result = 'win';
    payout = totalBet * 2;
  } else if (playerTotal === dealerTotal) {
    result = 'push';
    payout = totalBet;
  } else {
    result = 'loss';
    payout = 0;
  }

  return { payout: payout + insurancePayout, result };
}

export function getAvailableActions(hand, totalHands, config, chips, isFirstAction) {
  const actions = [BLACKJACK_ACTIONS.HIT, BLACKJACK_ACTIONS.STAND];

  if (canDouble(hand, chips)) {
    // If it's a split hand, only allow double if doubleAfterSplit is enabled
    if (totalHands <= 1 || config.doubleAfterSplit) {
      actions.push(BLACKJACK_ACTIONS.DOUBLE);
    }
  }

  if (canSplit(hand, totalHands, config.resplitLimit, chips, config.doubleAfterSplit)) {
    actions.push(BLACKJACK_ACTIONS.SPLIT);
  }

  if (config.surrenderAllowed && canSurrender(hand, isFirstAction) && totalHands === 1) {
    actions.push(BLACKJACK_ACTIONS.SURRENDER);
  }

  return actions;
}

export function needsNewShoe(shoe, deckCount, cutCardPercent) {
  const totalCards = deckCount * 52;
  const cutPoint = Math.floor(totalCards * (1 - cutCardPercent));
  return shoe.length <= cutPoint;
}

export function getHandDisplayTotal(cards) {
  const { total, soft } = calculateHand(cards);
  if (soft && total <= 21) {
    return `${total - 10}/${total}`;
  }
  return `${total}`;
}
