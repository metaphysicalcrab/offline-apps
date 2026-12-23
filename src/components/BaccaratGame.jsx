import React, { useState, useCallback } from 'react';
import { createShoe, needsNewShoe } from '../game/blackjack.js';
import { BACCARAT_BETS, playRound, resolveBet } from '../game/baccarat.js';
import { useLocalStorage } from '../hooks/useLocalStorage.js';
import { STORAGE_KEYS, CHIP_DENOMINATIONS, HAPTIC_PATTERNS } from '../constants.js';
import { MAX_ADD_FUNDS, isValidAmount, betPresets } from '../game/amounts.js';
import CardGlyph from './CardGlyph.jsx';
import AmountDialog from './AmountDialog.jsx';
import AddFundsButton from './AddFundsButton.jsx';

const DECKS = 8;
const CUT_PERCENT = 0.8;
const STARTING_CHIPS = 1000;
const HISTORY_MAX = 60;

const BET_SPOTS = [
  { key: BACCARAT_BETS.PLAYER, label: 'Player', odds: '1:1', color: 'var(--pine)' },
  { key: BACCARAT_BETS.TIE, label: 'Tie', odds: '8:1', color: 'var(--gold)' },
  { key: BACCARAT_BETS.BANKER, label: 'Banker', odds: '0.95:1', color: 'var(--oxblood)' },
];

const OUTCOME_STYLE = {
  player: { letter: 'P', color: 'var(--win)' },
  banker: { letter: 'B', color: 'var(--loss)' },
  tie: { letter: 'T', color: 'var(--gold)' },
};

export default function BaccaratGame({ themeStyles, audio, haptics }) {
  const [chips, setChips] = useLocalStorage(STORAGE_KEYS.BACCARAT_CHIPS, STARTING_CHIPS);
  const [history, setHistory] = useLocalStorage(STORAGE_KEYS.BACCARAT_HISTORY, []);
  const [shoe, setShoe] = useState(() => createShoe(DECKS));
  const [bets, setBets] = useState({ player: 0, banker: 0, tie: 0 });
  const [lastBets, setLastBets] = useState(null);
  const [chipValue, setChipValue] = useState(25);
  const [round, setRound] = useState(null); // playRound result
  const [returned, setReturned] = useState(0);
  const [phase, setPhase] = useState('betting'); // 'betting' | 'result'
  const [showChipDialog, setShowChipDialog] = useState(false);

  const totalBet = bets.player + bets.banker + bets.tie;

  const addToBet = useCallback((spot) => {
    if (totalBet + chipValue > chips) return;
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    setBets((prev) => ({ ...prev, [spot]: prev[spot] + chipValue }));
  }, [chips, chipValue, totalBet, haptics]);

  const clearBets = useCallback(() => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    setBets({ player: 0, banker: 0, tie: 0 });
  }, [haptics]);

  const handleDeal = useCallback(() => {
    if (totalBet === 0 || totalBet > chips) return;
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    audio?.playFlip?.();

    let workingShoe = shoe;
    if (needsNewShoe(workingShoe, DECKS, CUT_PERCENT)) {
      workingShoe = createShoe(DECKS);
    }

    const result = playRound(workingShoe);
    const back = Object.entries(bets)
      .reduce((sum, [type, amount]) => sum + (amount > 0 ? resolveBet(type, amount, result.outcome) : 0), 0);
    const net = back - totalBet;

    setChips((c) => c - totalBet + back);
    setShoe(result.shoe);
    setRound(result);
    setReturned(back);
    setLastBets(bets);
    setHistory((prev) => [...prev, result.outcome].slice(-HISTORY_MAX));
    setPhase('result');

    if (net > 0) {
      audio?.playSuccess?.();
      haptics?.vibrate?.(HAPTIC_PATTERNS.success);
    } else if (net < 0) {
      haptics?.vibrate?.(HAPTIC_PATTERNS.fail);
    }
  }, [bets, chips, shoe, totalBet, audio, haptics, setChips, setHistory]);

  const handleNextRound = useCallback(() => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    setBets({ player: 0, banker: 0, tie: 0 });
    setRound(null);
    setPhase('betting');
  }, [haptics]);

  const handleRebet = useCallback(() => {
    if (!lastBets) return;
    const total = lastBets.player + lastBets.banker + lastBets.tie;
    if (total > chips) return;
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    setBets(lastBets);
    setRound(null);
    setPhase('betting');
  }, [lastBets, chips, haptics]);

  const handleRecharge = useCallback((amount) => {
    if (!isValidAmount(amount, { max: MAX_ADD_FUNDS })) return;
    haptics?.vibrate?.(HAPTIC_PATTERNS.success);
    audio?.playSuccess?.();
    setChips((c) => c + amount);
  }, [audio, haptics, setChips]);

  const isCustomChip = !CHIP_DENOMINATIONS.includes(chipValue);
  const roomToBet = chips - totalBet;

  const net = phase === 'result' ? returned - totalBet : 0;
  const isBroke = chips <= 0;

  return (
    <div className="bj-shell" style={styles.container}>
      {/* Scoreboard — pinned top */}
      <div className="bj-top" style={styles.topZone}>
        <div style={styles.roadStrip} aria-label="Recent results">
          {history.length === 0 && (
            <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>No rounds yet this table</span>
          )}
          {history.slice(-30).map((o, i) => (
            <span key={i} aria-hidden style={{
              ...styles.roadDot,
              color: OUTCOME_STYLE[o].color,
              borderColor: `color-mix(in srgb, ${OUTCOME_STYLE[o].color} 45%, transparent)`,
            }}>
              {OUTCOME_STYLE[o].letter}
            </span>
          ))}
        </div>
      </div>

      {/* Hands — middle */}
      <div className="bj-middle" style={styles.middleZone}>
        {round ? (
          <>
            <div style={styles.handsRow}>
              {[
                { label: 'Player', cards: round.playerCards, total: round.playerTotal, won: round.outcome === 'player' },
                { label: 'Banker', cards: round.bankerCards, total: round.bankerTotal, won: round.outcome === 'banker' },
              ].map((h) => (
                <div key={h.label} style={{
                  ...styles.handCol,
                  ...(h.won ? styles.handColWin : {}),
                  ...(round.outcome === 'tie' ? styles.handColTie : {}),
                }}>
                  <span style={{ ...themeStyles?.textMuted, fontSize: 11, letterSpacing: '0.18em', fontWeight: 600 }}>
                    {h.label.toUpperCase()}
                  </span>
                  <div className="bj-card-animate" style={{ display: 'flex', gap: 5 }}>
                    {h.cards.map((c, i) => <CardGlyph key={c.id ?? i} card={c} width={52} />)}
                  </div>
                  <span style={{ ...themeStyles?.text, fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 22, fontWeight: 700 }}>{h.total}</span>
                </div>
              ))}
            </div>

            <div style={{ textAlign: 'center', animation: 'slideUp 0.25s ease-out' }} aria-live="polite">
              <div style={{
                fontSize: 17,
                fontWeight: 700,
                color: OUTCOME_STYLE[round.outcome].color,
              }}>
                {round.outcome === 'tie' ? 'Tie' : `${round.outcome === 'player' ? 'Player' : 'Banker'} wins`}
              </div>
              <div style={{
                fontSize: 14,
                fontWeight: 600,
                marginTop: 2,
                color: net > 0 ? 'var(--win)' : net < 0 ? 'var(--loss)' : 'var(--neutral)',
              }}>
                {net > 0 ? `+$${net}` : net < 0 ? `-$${Math.abs(net)}` : 'Push'}
              </div>
            </div>
          </>
        ) : (
          <div style={{ textAlign: 'center' }}>
            <div aria-hidden style={{ fontSize: 17, letterSpacing: 10, color: 'var(--brass)', paddingLeft: 10 }}>♥♠</div>
            <div style={{ ...themeStyles?.textMuted, fontSize: 13, marginTop: 8, maxWidth: 280 }}>
              Place chips on Player, Banker, or Tie — the tableau plays itself.
            </div>
          </div>
        )}
      </div>

      {/* Betting — pinned bottom */}
      <div className="bj-bottom" style={styles.bottomZone}>
        {phase === 'betting' ? (
          <>
            <div style={styles.spotsRow}>
              {BET_SPOTS.map((spot) => (
                <button
                  key={spot.key}
                  onClick={() => addToBet(spot.key)}
                  style={{
                    ...styles.spot,
                    borderColor: bets[spot.key] > 0
                      ? `color-mix(in srgb, ${spot.color} 60%, transparent)`
                      : 'var(--line-strong)',
                    background: bets[spot.key] > 0
                      ? `color-mix(in srgb, ${spot.color} 12%, transparent)`
                      : 'var(--surface)',
                  }}
                  aria-label={`Bet $${chipValue} on ${spot.label}`}
                >
                  <span style={{ ...themeStyles?.text, fontFamily: 'var(--font-display)', fontSize: 15, letterSpacing: '0.05em' }}>
                    {spot.label}
                  </span>
                  <span style={{ ...themeStyles?.textMuted, fontSize: 10 }}>{spot.odds}</span>
                  <span className="display-num" style={{
                    fontSize: 16,
                    color: bets[spot.key] > 0 ? 'var(--brass-bright)' : 'var(--ink-faint)',
                  }}>
                    ${bets[spot.key]}
                  </span>
                </button>
              ))}
            </div>

            <div style={styles.chipsRow}>
              {CHIP_DENOMINATIONS.map((v) => (
                <button
                  key={v}
                  onClick={() => { haptics?.vibrate?.(HAPTIC_PATTERNS.tap); setChipValue(v); }}
                  style={{
                    ...styles.chipPick,
                    ...themeStyles?.button,
                    ...(chipValue === v ? styles.chipPickActive : {}),
                    opacity: totalBet + v > chips ? 0.4 : 1,
                  }}
                  aria-pressed={chipValue === v}
                >
                  ${v}
                </button>
              ))}
              <button
                onClick={() => { haptics?.vibrate?.(HAPTIC_PATTERNS.tap); setShowChipDialog(true); }}
                disabled={roomToBet < 1}
                style={{
                  ...styles.chipPick,
                  ...themeStyles?.button,
                  ...(isCustomChip ? styles.chipPickActive : {}),
                  opacity: roomToBet < 1 ? 0.4 : 1,
                }}
                aria-pressed={isCustomChip}
                aria-haspopup="dialog"
                aria-label={isCustomChip ? `Custom chip: $${chipValue}. Type another amount` : 'Type a custom chip amount'}
              >
                {isCustomChip ? `$${chipValue}` : 'Custom'}
              </button>
            </div>
            {showChipDialog && (
              <AmountDialog
                title="Chip amount"
                hint="Each tap on a spot adds this much."
                initialValue={isCustomChip ? Math.min(chipValue, roomToBet) : null}
                min={1}
                max={roomToBet}
                presets={betPresets(roomToBet)}
                confirmLabel="Use"
                onConfirm={setChipValue}
                onClose={() => setShowChipDialog(false)}
                themeStyles={themeStyles}
              />
            )}

            <div style={styles.actionsRow}>
              {totalBet > 0 && (
                <button onClick={clearBets} style={{ ...styles.actionBtn, ...themeStyles?.button }}>
                  Clear
                </button>
              )}
              {isBroke && totalBet === 0 ? (
                <AddFundsButton
                  onAdd={handleRecharge}
                  defaultAmount={STARTING_CHIPS}
                  style={{ ...styles.dealBtn, ...themeStyles?.buttonPrimary }}
                  themeStyles={themeStyles}
                />
              ) : (
                <button
                  onClick={handleDeal}
                  disabled={totalBet === 0}
                  style={{ ...styles.dealBtn, ...themeStyles?.buttonPrimary, opacity: totalBet === 0 ? 0.4 : 1 }}
                >
                  Deal
                </button>
              )}
            </div>
          </>
        ) : (
          <div style={styles.actionsRow}>
            {lastBets && (lastBets.player + lastBets.banker + lastBets.tie) <= chips && (
              <button onClick={handleRebet} style={{ ...styles.actionBtn, ...themeStyles?.button }}>
                Rebet
              </button>
            )}
            <button onClick={handleNextRound} style={{ ...styles.dealBtn, ...themeStyles?.buttonPrimary }}>
              Next Round
            </button>
          </div>
        )}

        <div style={styles.statsBar}>
          <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
            Balance: <span className="display-num" style={{ ...themeStyles?.textAccent, fontSize: 13 }}>${chips}</span>
          </span>
          {totalBet > 0 && phase === 'betting' && (
            <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>Staked: ${totalBet}</span>
          )}
          <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
            Shoe: {Math.round((shoe.length / (DECKS * 52)) * 100)}%
          </span>
        </div>
      </div>
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    height: 0,
    width: '100%',
    overflow: 'hidden',
  },
  topZone: { flexShrink: 0, padding: '6px 12px 0' },
  middleZone: {
    flex: 1,
    overflowY: 'auto',
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: '10px 8px',
  },
  bottomZone: { flexShrink: 0 },
  roadStrip: {
    display: 'flex',
    gap: 4,
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    padding: '6px 10px',
    borderRadius: 10,
    background: 'var(--surface)',
    border: '1px solid var(--line)',
    minHeight: 32,
    maxWidth: 460,
    margin: '0 auto',
    width: '100%',
  },
  roadDot: {
    width: 18,
    height: 18,
    borderRadius: '50%',
    border: '1.5px solid',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 10,
    fontWeight: 700,
  },
  handsRow: {
    display: 'flex',
    gap: 14,
    justifyContent: 'center',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
  },
  handCol: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 8,
    padding: '12px 16px',
    borderRadius: 14,
    border: '1px solid transparent',
  },
  handColWin: {
    background: 'var(--brass-faint)',
    borderColor: 'var(--brass-soft)',
  },
  handColTie: {
    background: 'color-mix(in srgb, var(--gold) 8%, transparent)',
  },
  spotsRow: {
    display: 'flex',
    gap: 8,
    justifyContent: 'center',
    padding: '8px 16px 0',
  },
  spot: {
    flex: 1,
    maxWidth: 130,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 3,
    padding: '10px 8px',
    borderRadius: 14,
    border: '1.5px solid',
    cursor: 'pointer',
    transition: 'all 0.15s',
  },
  chipsRow: {
    display: 'flex',
    gap: 8,
    justifyContent: 'center',
    padding: '10px 16px 0',
  },
  chipPick: {
    padding: '8px 14px',
    borderRadius: 20,
    fontSize: 13,
    fontWeight: 700,
    cursor: 'pointer',
  },
  chipPickActive: {
    boxShadow: '0 0 0 1px var(--brass-soft)',
    background: 'var(--brass-faint)',
    color: 'var(--brass-bright)',
  },
  actionsRow: {
    display: 'flex',
    gap: 8,
    justifyContent: 'center',
    padding: '10px 16px',
  },
  actionBtn: {
    padding: '12px 20px',
    borderRadius: 12,
    fontSize: 15,
    fontWeight: 600,
    cursor: 'pointer',
  },
  dealBtn: {
    padding: '12px 36px',
    borderRadius: 12,
    border: 'none',
    fontSize: 16,
    fontWeight: 700,
    cursor: 'pointer',
    minWidth: 150,
  },
  statsBar: {
    display: 'flex',
    justifyContent: 'center',
    gap: 16,
    padding: '8px 12px',
    borderTop: '1px solid var(--line)',
    flexWrap: 'wrap',
  },
};
