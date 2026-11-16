import type { PlayerStats } from '../game/Progression';
import { isTouchDevice } from './device';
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

  const legal = el('p', 'menu-legal');
  const privacy = el('a', 'menu-link', 'Privacy policy');
  privacy.id = 'link-privacy';
  privacy.href = './privacy-policy.html';
  legal.append(privacy);
  panel.append(brand, title, tag, play, time, row, stats, legal);
  root.append(panel);

  const howTo = el('section', 'screen');
  howTo.id = 'screen-howto';
  howTo.hidden = true;
  const howPanel = el('div', 'panel');
  const touch = isTouchDevice();
  howPanel.append(
    el('h2', 'panel-title', 'How to Play'),
    el(
      'p',
      'prose',
      'Stay in your lane, steer into a corner and hold DRIFT to slide. Counter-steer to straighten out. Collect amber orbs and thread traffic for near misses.',
    ),
    el('ul', 'help-list'),
  );
  const list = howPanel.querySelector('ul') as HTMLUListElement;
  const lines = touch
    ? [
        'Steer: tap the ◀ ▶ buttons, or swipe left and right anywhere on the road.',
        'Hold DRIFT while turning to slide. Release to grip again.',
        'BOOST speeds you up, BRAKE slows you down. Tap Pause to stop at any time.',
        'Drifting close to traffic builds combos. Longer clean slides score more.',
      ]
    : [
        'A / Left and D / Right — steer. W / Up boosts, S / Down brakes.',
        'Space or Shift — drift (hold it while turning).',
        'Escape or P — pause. Enter — confirm. M — mute. F — fullscreen.',
        'Drifting close to traffic builds combos. Longer clean slides score more.',
      ];
  for (const line of [
    ...lines,
    'You have three shields. A real hit costs one, and an empty shield bar ends the run.',
    'The first stretch of each run is free of traffic so you can learn the car.',
    'Unlock the MAGENTA VIPER and VIOLET SPECTER in the Garage by driving and collecting orbs.',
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
