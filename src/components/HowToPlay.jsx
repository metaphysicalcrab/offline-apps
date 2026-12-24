import React, { useEffect } from 'react';
import { GAME_MODES } from '../constants.js';

const RULES = {
  [GAME_MODES.FREE_DRAW]: {
    title: 'Free Draw',
    icon: '♦',
    sections: [
      {
        heading: 'How it works',
        text: 'Tap "Draw" to flip cards one at a time from a standard 52-card deck. No scoring, no rules — just a simple way to draw cards for any occasion.',
      },
      {
        heading: 'Use it for',
        items: [
          'Deciding turns or settling disputes',
          'Playing any card game that needs a shared deck',
          'Practicing card counting or memorization',
        ],
      },
      {
        heading: 'Controls',
        items: [
          'Draw — flip the next card',
          'Undo — put the last card back',
          'Shuffle — reshuffle remaining cards',
          'Reset — restore the full 52-card deck',
        ],
      },
    ],
  },
  [GAME_MODES.KINGS_CUP]: {
    title: "King's Cup",
    icon: '♚',
    sections: [
      {
        heading: 'Overview',
        text: "A classic drinking/party game. Players take turns drawing cards, and each card triggers a rule. When the 4th King is drawn, the game ends!",
      },
      {
        heading: 'Default rules',
        items: [
          'A — Waterfall: everyone drinks in sequence',
          '2 — You: pick someone to drink',
          '3 — Me: you drink',
          '4 — Floor: last to touch the floor drinks',
          '5 — Guys: all guys drink',
          '6 — Chicks: all girls drink',
          '7 — Heaven: last to raise hand drinks',
          '8 — Mate: pick a drinking buddy',
          '9 — Rhyme: say a word, go around rhyming',
          '10 — Categories: pick a category, go around naming items',
          'J — Make a Rule: create a rule everyone must follow',
          'Q — Questions: ask questions around the circle',
          'K — King\'s Cup: pour into the central cup (4th King drinks it)',
        ],
      },
      {
        heading: 'Tips',
        items: [
          'Add players in Settings to track whose turn it is',
          'Tap "Edit King\'s Cup Rules" in Settings to customize',
          'Jack lets you type a new active rule on the spot',
        ],
      },
    ],
  },
  [GAME_MODES.HIGH_LOW]: {
    title: 'High-Low',
    icon: '♥',
    sections: [
      {
        heading: 'Overview',
        text: 'Guess whether the next card will be higher or lower than the current one. Build the longest streak you can!',
      },
      {
        heading: 'How to play',
        items: [
          'A card is shown face-up',
          'Tap "Higher" or "Lower" to predict the next card',
          'Correct guesses extend your streak',
          'A wrong guess resets your streak to zero',
          'Equal value counts as correct for either guess',
        ],
      },
      {
        heading: 'Card order (low to high)',
        text: 'A, 2, 3, 4, 5, 6, 7, 8, 9, 10, J, Q, K',
      },
    ],
  },
  [GAME_MODES.RIDE_THE_BUS]: {
    title: 'Ride the Bus',
    icon: '♣',
    sections: [
      {
        heading: 'Overview',
        text: 'Each rider answers four calls about cards they cannot see. Wrong call — drink. Right call — give sips to someone else.',
      },
      {
        heading: 'The four calls',
        items: [
          '1. Red or black? (2 sips)',
          '2. Higher or lower than your first card? (4 sips)',
          '3. Inside or outside your first two? (6 sips)',
          '4. Which suit? (8 sips)',
        ],
      },
      {
        heading: 'House rules',
        items: [
          'Exact ties on calls 2 and 3 count as wrong — ties drink',
          'Add players in Settings; the phone passes around the circle',
        ],
      },
    ],
  },
  [GAME_MODES.BLACKJACK]: {
    title: 'Blackjack',
    icon: '♠',
    sections: [
      {
        heading: 'Overview',
        text: 'Practice casino blackjack with full rules. Beat the dealer by getting closer to 21 without going over. Supports multiplayer across devices!',
      },
      {
        heading: 'Quick start',
        items: [
          'Place a bet using the chip buttons',
          'Tap "Deal" to start the round',
          'Choose Hit, Stand, Double, Split, or Surrender',
          'Dealer plays automatically after all players finish',
          'Winnings are added to your balance',
        ],
      },
      {
        heading: 'Practice tools',
        items: [
          'Toggle hints (💡) to see the optimal play for every hand',
          'Toggle count (🔢) to practice Hi-Lo card counting',
          'Open 📊 for the full basic strategy chart',
          'Open 📖 for detailed rules and casino etiquette',
        ],
      },
      {
        heading: 'Multiplayer',
        items: [
          'Tap "Create Room" to host a game',
          'Share the room code — or let friends scan the QR',
          'Others tap "Join Room" and enter the code',
          'Up to 6 players at one table',
        ],
      },
      {
        heading: 'Going deeper',
        items: [
          'Table Rules sets decks, S17/H17, payouts, and surrender',
          'Practice runs strategy drills and counting training',
          'Stats charts your bankroll and drill accuracy',
        ],
      },
    ],
  },
  [GAME_MODES.VIDEO_POKER]: {
    title: 'Video Poker',
    icon: '♦',
    sections: [
      {
        heading: 'Overview',
        text: 'Jacks or Better, full-pay 9/6 table. Bet 1-5 credits, get five cards, hold the ones you like, and draw replacements once.',
      },
      {
        heading: 'How to play',
        items: [
          'Set your bet, then tap Deal',
          'Tap cards to hold them',
          'Tap Draw — held cards stay, the rest are replaced',
          'Winning hands pay per the table; a pair only pays from Jacks up',
        ],
      },
      {
        heading: 'Tip',
        text: 'Max bet (5) is the only bet where the royal flush jumps from 250-per-coin to 800-per-coin. Always bet max.',
      },
    ],
  },
  [GAME_MODES.BACCARAT]: {
    title: 'Baccarat',
    icon: '♥',
    sections: [
      {
        heading: 'Overview',
        text: 'Bet on which hand lands closer to 9 — Player, Banker, or a Tie. The drawing rules are automatic; you only choose where the chips go.',
      },
      {
        heading: 'How it scores',
        items: [
          'Cards 2-9 count face value, tens and faces count 0, aces count 1',
          'Totals are mod 10 — a 7 and 8 make 5, not 15',
          'Player pays 1:1, Banker 0.95:1 (5% commission), Tie 8:1',
          'On a tie, Player and Banker bets push',
        ],
      },
      {
        heading: 'Reading the board',
        text: 'The strip up top tracks recent results — B banker, P player, T tie. Streak-chasing is superstition, but it is traditional superstition.',
      },
    ],
  },
  [GAME_MODES.HOLDEM]: {
    title: "Hold'em",
    icon: '♠',
    sections: [
      {
        heading: 'Overview',
        text: 'No-limit Texas Hold\'em. Two hole cards each, five community cards, four betting rounds — best five-card hand at showdown takes the pot.',
      },
      {
        heading: 'How to play',
        items: [
          'Blinds post automatically; the button moves each hand',
          'Check, call, bet, raise, or fold as the action reaches you',
          'All-in for less creates side pots handled automatically',
          'Play solo against NPC opponents or host a room for friends',
        ],
      },
    ],
  },
  [GAME_MODES.MAHJONG]: {
    title: 'Riichi Mahjong',
    icon: '▣',
    sections: [
      {
        heading: 'Overview',
        text: 'Riichi (Japanese) mahjong for four: you and three computer players. Everyone starts with 25,000 points. Build a winning hand before the others do — four sets and a pair — and it has to contain at least one scoring pattern (yaku).',
      },
      {
        heading: 'The tiles',
        items: [
          'Three suits numbered 1–9: characters (萬), dots and bamboo. The 1 of bamboo is a bird',
          'Honors: four winds (East, South, West, North) and three dragons (white, green, red)',
          'Four copies of every tile, 136 in all. With red fives on, one five in each suit is red — marked with a dot — and worth a bonus',
          'A set is a run of three in one suit (4-5-6), a triplet, or a kan of four. Honors cannot form runs',
        ],
      },
      {
        heading: 'A turn',
        items: [
          'Draw a tile, then discard one. Tap a tile to pick it out, tap it again (or Discard) to throw it',
          'Your newest tile sits apart at the right of your hand',
          'Discards go in front of each player. The latest one is outlined; a tile thrown straight after drawing it is slightly darker',
          'East is the dealer and goes first. The middle of the table shows each player\'s wind, name and points, and how many tiles are left',
        ],
      },
      {
        heading: 'Calling tiles',
        items: [
          'Chi: take the discard of the player on your left to finish a run',
          'Pon: take anyone\'s discard to finish a triplet',
          'Kan: four of a kind — from a discard, from your own hand, or by adding to a pon. You draw a replacement tile and a new dora is turned',
          'Ron: take anyone\'s discard to win. Ron beats pon and kan, which beat chi',
          'Called sets are laid face up and your hand is then open: no riichi, and several patterns score less or not at all',
          'After a chi or pon you may not at once discard the same tile, or the tile at the other end of that run',
        ],
      },
      {
        heading: 'Riichi',
        items: [
          'If your hand is closed and one tile from winning, you may declare riichi: tap Riichi, pick the discard, confirm',
          'It costs a 1,000-point stick, which the next winner collects',
          'Your hand is locked — from then on you throw whatever you draw unless it wins',
          'Riichi is a yaku by itself, and a riichi winner also counts the ura dora under the indicators',
        ],
      },
      {
        heading: 'Winning',
        items: [
          'Tsumo: you draw your winning tile. All three opponents pay',
          'Ron: an opponent discards it. That player pays the lot',
          'Besides four sets and a pair, seven pairs and thirteen orphans are also winning shapes',
          'No yaku, no win. Dora add value but are not yaku',
          'Once you are one tile away, the tiles you need are shown above your hand with how many are still unseen',
        ],
      },
      {
        heading: 'Furiten',
        text: 'If any tile that would complete your hand is among your own discards, you cannot win by ron on any tile — only by drawing it yourself. Passing up a winning discard has the same effect until your next discard, or for the rest of the hand once you are in riichi. The table marks you "Furiten" when this applies.',
      },
      {
        heading: 'Scoring',
        items: [
          'A hand is worth han (from yaku and dora) and fu (from its sets, wait and how it was won)',
          'The dora indicator shows the tile before the dora: a 3 makes every 4 of that suit a dora. Each one adds a han',
          '5 han is a mangan (8,000; 12,000 for the dealer). Then haneman at 6, baiman at 8, sanbaiman at 11 and yakuman at 13',
          'The dealer\'s wins are worth half as much again, and the dealer pays the largest share when someone else self-draws',
          'Honba: each counter on the table adds 300 to the next win',
        ],
      },
      {
        heading: 'Common yaku',
        items: [
          'Riichi (1) · Menzen tsumo, self-draw with a closed hand (1) · Ippatsu, winning within a turn of riichi (1)',
          'Tanyao, no 1s, 9s or honors (1) · Yakuhai, a triplet of dragons, your seat wind or the round wind (1 each)',
          'Pinfu, all runs with a two-sided wait and a valueless pair, closed (1) · Iipeikou, two identical runs, closed (1)',
          'Sanshoku, the same run in all three suits (2, 1 open) · Ittsu, 1–9 straight in one suit (2, 1 open)',
          'Chanta, a 1, 9 or honor in every set (2, 1 open) · Toitoi, all triplets (2) · Chiitoitsu, seven pairs (2)',
          'Honitsu, one suit plus honors (3, 2 open) · Chinitsu, one suit only (6, 5 open)',
          'Yakuman: thirteen orphans, four concealed triplets, big three dragons, four winds, all honors, all terminals, all green, nine gates, four kans, and winning on the very first draw',
        ],
      },
      {
        heading: 'Drawn hands',
        items: [
          'If the wall runs out, players one tile from winning share 3,000 points from those who are not',
          'The dealer stays on after winning or being ready at a draw, and a counter is added',
          'A hand is also abandoned on four identical wind discards in the first go-around, four riichi, four kans made by more than one player, or if you choose to redraw a starting hand with nine different terminals and honors',
          'Nagashi mangan: reach the draw having discarded only terminals and honors, none of them called, and you are paid a mangan',
        ],
      },
      {
        heading: 'The game',
        items: [
          'East + South is at least eight hands; East round is at least four',
          'It ends after the last hand if someone has 30,000 or more — otherwise play goes on until someone does',
          'It also ends at once if anyone drops below zero',
          'Highest score wins. A game you leave is kept on this device',
        ],
      },
      {
        heading: 'House rules',
        items: [
          'Open tanyao counts; no two-han minimum',
          'More than one player may win on the same discard',
          'Counted yakuman at 13 han; double yakuman for the hardest forms',
          'Completing big three dragons or big four winds for someone makes you pay for it',
          'A closed kan turns its dora at once; an open or added kan after the next discard',
        ],
      },
    ],
  },
  [GAME_MODES.AMERICAN_MAHJONG]: {
    title: 'Mah Jongg',
    icon: '✿',
    sections: [
      {
        heading: 'Overview',
        text: 'American Mah Jongg for four: you and three computer players. You win by making one of the hands on the card — fourteen tiles that match one line of it exactly. No other hand wins, however tidy it looks.',
      },
      {
        heading: 'The tiles',
        items: [
          '152 tiles: Craks, Bams and Dots numbered 1 to 9, four of each',
          'Four winds (N, E, W, S) and three dragons, four of each',
          'Eight flowers and eight jokers',
          'Each suit has a dragon: Red goes with Craks, Green with Bams, White with Dots',
        ],
      },
      {
        heading: 'The card',
        items: [
          'Open it any time with the Card button. Each line is a hand: groups of tiles, written out',
          'Groups in the same colour share a suit; different colours must be different suits. Which suit is up to you',
          'F is a flower, D a dragon, N E W S the winds. 111 is three of one tile, 11 a pair, 135 three single tiles',
          'Notes say when the numbers may shift ("any 3 numbers in a row") or be any number at all',
          'X hands may be built with called tiles. C hands must stay concealed until the last tile',
          'The number is what the hand is worth. Harder hands are worth more',
          'With Nearest hand on, the game shows which hand your tiles are closest to',
        ],
      },
      {
        heading: 'The Charleston',
        items: [
          'Before play, everyone passes three unwanted tiles: to the right, across, then to the left',
          'On the last pass of a round you may pass fewer of your own and make up the rest, unseen, from the tiles coming to you (a blind pass)',
          'A second round — left, across, right — happens only if all four players want it',
          'Last, you may swap up to three tiles with the player opposite, by agreement',
          'Jokers are never passed',
        ],
      },
      {
        heading: 'A turn',
        items: [
          'East starts with fourteen tiles and throws one. After that, each player in turn draws a tile and throws one',
          'Tap a tile to pick it out, tap it again (or Discard) to throw it',
          'The grid in the middle shows every tile thrown so far, and how many of each',
        ],
      },
      {
        heading: 'Calling a discard',
        items: [
          'You may take the tile just thrown to finish a group of three or more of a kind: a pung (3), kong (4) or quint (5)',
          'You need the rest of the group in your rack, jokers counting. The group is laid face up and stays as it is',
          'An exposed group commits you: it must be a whole group of the hand you finish with',
          'You cannot call for a pair or a single tile, unless it is the last tile you need: then you call Mah Jongg',
          'If two players want the tile, Mah Jongg beats a group; otherwise the player next in turn gets it',
          'After a call you throw a tile, and play goes on from you',
        ],
      },
      {
        heading: 'Jokers',
        items: [
          'A joker can be any tile in a group of three or more — never in a pair or as a single tile',
          'On your turn, if a joker lies in anyone\'s exposed group and you hold the tile it stands for, you may swap your tile for the joker',
          'A thrown joker is dead: nobody can call it',
        ],
      },
      {
        heading: 'Winning and paying',
        items: [
          'Mah Jongg on a discard: the player who threw it pays double the hand\'s value, the other two pay the value',
          'Mah Jongg on a tile you drew yourself: everyone pays double',
          'No jokers in the winning hand: every payment is doubled again (not for Singles & Pairs hands, which never have jokers)',
          'If the wall runs out, nobody wins and nothing is paid',
          'East passes to the right after every hand. Highest score after the last hand wins',
        ],
      },
      {
        heading: 'House rules',
        items: [
          'The card is this game\'s own: it is not the card of any league, and its values come from how hard each hand proved to make',
          'The game only lets you call or declare what is allowed, so a hand can never go dead',
          'A real tile is always laid down before a joker when you call',
          'The last tile of the wall, once thrown, can be taken for Mah Jongg only',
        ],
      },
    ],
  },
};

export default function HowToPlay({ mode, onClose, themeStyles }) {
  const rules = RULES[mode] || RULES[GAME_MODES.FREE_DRAW];

  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <div style={{ ...styles.overlay, ...themeStyles?.overlay }} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`How to play ${rules.title}`}
        style={{ ...styles.modal, ...themeStyles?.modal }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={styles.header}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span aria-hidden style={{ fontSize: 20, color: 'var(--brass)' }}>{rules.icon}</span>
            <span style={{ ...themeStyles?.text, fontFamily: 'var(--font-display)', fontSize: 19, letterSpacing: '0.04em' }}>{rules.title}</span>
          </div>
          <button onClick={onClose} style={styles.closeBtn} aria-label="Close how to play">×</button>
        </div>

        <div style={styles.content}>
          {rules.sections.map((section, i) => (
            <div key={i} style={styles.section}>
              <div style={{ ...themeStyles?.textAccent, fontSize: 14, fontWeight: 700 }}>
                {section.heading}
              </div>
              {section.text && (
                <div style={{ ...themeStyles?.text, fontSize: 14, lineHeight: 1.6 }}>
                  {section.text}
                </div>
              )}
              {section.items && (
                <ul style={styles.list}>
                  {section.items.map((item, j) => (
                    <li key={j} style={{ ...themeStyles?.text, fontSize: 13, lineHeight: 1.5 }}>
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>

        <div style={styles.footer}>
          <button
            onClick={onClose}
            style={{ ...styles.doneBtn, ...themeStyles?.buttonPrimary }}
          >
            Got it!
          </button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  overlay: {
    position: 'fixed',
    inset: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    animation: 'fadeIn 0.2s',
    padding: 16,
  },
  modal: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '85vh',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 20px',
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    fontSize: 24,
    cursor: 'pointer',
    opacity: 0.5,
    color: 'inherit',
  },
  content: {
    padding: '0 20px 20px',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  },
  list: {
    margin: '4px 0 0 0',
    paddingLeft: 20,
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
  },
  footer: {
    padding: '12px 20px',
  },
  doneBtn: {
    width: '100%',
    padding: '12px 16px',
    borderRadius: 12,
    border: 'none',
    fontSize: 15,
    fontWeight: 600,
    cursor: 'pointer',
    textAlign: 'center',
  },
};
