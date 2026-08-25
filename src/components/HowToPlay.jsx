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
