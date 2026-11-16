import type { GameSession } from '../game/GameEngine';
import { el } from './dom';
import { isTouchDevice } from './device';
import { formatDistance, formatMultiplier, formatScore, formatSpeed } from './format';

export interface Hud {
  root: HTMLElement;
  countdown: HTMLElement;
  countdownNum: HTMLElement;
  update(session: GameSession): void;
  setCountdown(label: string): void;
  setTip(visible: boolean): void;
}

export function createHud(onPause: () => void): Hud {
  const root = el('div', 'hud');
  root.id = 'hud';
  root.hidden = true;

  const top = el('div', 'hud-top');
  const score = el('p', 'hud-readout');
  score.id = 'hud-score';
  const distance = el('p', 'hud-readout');
  distance.id = 'hud-distance';
  const speed = el('p', 'hud-readout hud-right');
  speed.id = 'hud-speed';
  const time = el('p', 'hud-readout hud-right');
  time.id = 'hud-time';
  time.hidden = true;
  top.append(score, distance, speed, time);

  const mid = el('div', 'hud-mid');
  const combo = el('p', 'hud-combo');
  combo.id = 'hud-combo';
  const slipLabel = el('p', 'hud-slip-label');
  slipLabel.id = 'hud-slip-label';
  const meter = el('div', 'slip');
  meter.id = 'hud-slip';
  meter.setAttribute('role', 'meter');
  meter.setAttribute('aria-label', 'Drift slip');
  meter.setAttribute('aria-valuemin', '0');
  meter.setAttribute('aria-valuemax', '100');
  const band = el('div', 'slip-band');
  const needle = el('div', 'slip-needle');
  meter.append(band, needle);
  mid.append(combo, slipLabel, meter);

  const bottom = el('div', 'hud-bottom');
  const shields = el('p', 'hud-shields');
  shields.id = 'hud-shields';
  const pause = el('button', 'btn hud-pause', 'Pause');
  pause.type = 'button';
  pause.id = 'btn-pause';
  pause.addEventListener('click', onPause);
  bottom.append(shields, pause);

  const tip = el('p', 'hud-tip');
  tip.id = 'tip';
  tip.hidden = true;
  tip.textContent = isTouchDevice()
    ? 'Steer with ◀ ▶ or swipe. Hold DRIFT in corners. Striped blocks on the shoulder are barriers.'
    : 'Steer with A and D, or the arrows. Hold SPACE to drift. Striped blocks on the shoulder are barriers.';

  root.append(top, mid, bottom, tip);

  const countdown = el('div', 'screen countdown-screen');
  countdown.id = 'screen-countdown';
  countdown.hidden = true;
  const num = el('p', 'countdown-num', '3');
  num.id = 'countdown-num';
  countdown.append(num);

  return {
    root,
    countdown,
    countdownNum: num,
    update(session: GameSession): void {
      const scoreValue = session.score.score;
      const mult = session.score.multiplier;
      score.textContent = `Score ${formatScore(scoreValue)}`;
      distance.textContent = formatDistance(session.distance);
      speed.textContent = formatSpeed(session.vehicle.speed);
      if (session.mode === 'timeAttack') {
        time.hidden = false;
        time.textContent = `${Math.ceil(session.timeLeft)}s`;
      } else {
        time.hidden = true;
      }
      combo.textContent = mult > 1 ? `COMBO x${formatMultiplier(mult)}` : 'COMBO x1';
      const slip = Math.min(1, Math.abs(session.vehicle.driftAngle) / 0.85);
      const pct = Math.round(slip * 100);
      needle.style.left = `${pct}%`;
      meter.setAttribute('aria-valuenow', String(pct));
      slipLabel.textContent = session.vehicle.drifting ? 'DRIFT' : slip > 0.2 ? 'SLIDE' : 'GRIP';
      const max = 3;
      const pips = Array.from({ length: max }, (_, i) => (i < session.shields ? '●' : '○')).join(' ');
      shields.textContent = `Shields ${pips}`;
    },
    setCountdown(label: string): void {
      num.textContent = label;
    },
    setTip(visible: boolean): void {
      tip.hidden = !visible;
    },
  };
}
