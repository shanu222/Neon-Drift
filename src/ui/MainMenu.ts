import type { PlayerStats } from '../game/Progression';
import { button, el } from './dom';
import { formatDistance, formatScore } from './format';

export interface MainMenuActions {
  onEndless(): void;
  onTimeAttack(): void;
  onGarage(): void;
  onHowTo(): void;
  onHowToBack(): void;
  onSettings(): void;
  onSound(): void;
}

export interface MainMenu {
  root: HTMLElement;
  howTo: HTMLElement;
  setStats(stats: PlayerStats): void;
  setSound(muted: boolean): void;
}

export function createMainMenu(actions: MainMenuActions): MainMenu {
  const root = el('section', 'screen menu-screen');
  root.id = 'screen-menu';
  const panel = el('div', 'panel');
  const brand = el('p', 'brand', 'FreeArcadeHub');
  const title = el('h1', 'logo');
  const neon = el('span', 'w-neon', 'NEON');
  const drift = el('span', 'w-drift', 'DRIFT');
  title.append(neon, document.createTextNode(' '), drift);
  const tag = el('p', 'tagline', 'OWN THE NIGHT. MASTER THE DRIFT.');
  const stats = el('p', 'stats-line');
  stats.id = 'menu-stats';

  const play = button('btn-endless', 'Endless Night', 'btn btn-primary');
  const time = button('btn-time', 'Time Attack', 'btn btn-primary');
  play.addEventListener('click', actions.onEndless);
  time.addEventListener('click', actions.onTimeAttack);

  const row = el('div', 'btn-row');
  const garage = button('btn-garage', 'Garage', 'btn');
  const how = button('btn-howto', 'How to Play', 'btn');
  const settings = button('btn-settings', 'Settings', 'btn');
  const sound = button('btn-sound', 'Sound on', 'btn');
  garage.addEventListener('click', actions.onGarage);
  how.addEventListener('click', actions.onHowTo);
  settings.addEventListener('click', actions.onSettings);
  sound.addEventListener('click', actions.onSound);
  row.append(garage, how, settings, sound);

  panel.append(brand, title, tag, play, time, row, stats);
  root.append(panel);

  const howTo = el('section', 'screen');
  howTo.id = 'screen-howto';
  howTo.hidden = true;
  const howPanel = el('div', 'panel');
  howPanel.append(
    el('h2', 'panel-title', 'How to Play'),
    el('p', 'prose', 'Hold a lane, then steer hard and hold DRIFT to slide. Counter-steer to straighten out. Collect amber orbs and thread traffic for near misses.'),
    el('ul', 'help-list'),
  );
  const list = howPanel.querySelector('ul') as HTMLUListElement;
  for (const line of [
    'A / Left and D / Right — steer. W / Up boosts, S / Down brakes.',
    'Space or Shift — drift. On touch screens, use the DRIFT button.',
    'Escape or P — pause. Enter — confirm. M — mute. F — fullscreen.',
    'Three shields. A real hit costs one. Empty shields ends the run.',
    'The first stretch of each run is free of traffic so you can learn the car.',
    'CYAN PHANTOM is unlocked. MAGENTA VIPER and VIOLET SPECTER are cosmetic rewards.',
  ]) {
    list.append(el('li', undefined, line));
  }
  const back = button('btn-howto-back', 'Back', 'btn btn-primary');
  back.addEventListener('click', actions.onHowToBack);
  howPanel.append(back);
  howTo.append(howPanel);

  return {
    root,
    howTo,
    setStats(data: PlayerStats): void {
      stats.textContent = `Best ${formatScore(data.bestScore)}  ·  ${formatDistance(data.bestDistance)}  ·  ${data.totalRuns} runs`;
    },
    setSound(muted: boolean): void {
      sound.textContent = muted ? 'Sound off' : 'Sound on';
      sound.setAttribute('aria-pressed', muted ? 'true' : 'false');
    },
  };
}
