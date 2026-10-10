import { button, el } from './dom';

export interface PauseActions {
  onResume(): void;
  onRestart(): void;
  onHowTo(): void;
  onSettings(): void;
  onMenu(): void;
}

export function createPauseMenu(actions: PauseActions): HTMLElement {
  const root = el('section', 'screen');
  root.id = 'screen-pause';
  root.hidden = true;
  const panel = el('div', 'panel');
  panel.append(el('h2', 'panel-title', 'Paused'));
  const resume = button('btn-resume', 'Resume', 'btn btn-primary');
  const restart = button('btn-restart', 'Restart', 'btn');
  const how = button('btn-pause-howto', 'How to Play', 'btn');
  const settings = button('btn-pause-settings', 'Settings', 'btn');
  const menu = button('btn-quit', 'Main Menu', 'btn');
  resume.addEventListener('click', actions.onResume);
  restart.addEventListener('click', actions.onRestart);
  how.addEventListener('click', actions.onHowTo);
  settings.addEventListener('click', actions.onSettings);
  menu.addEventListener('click', actions.onMenu);
  panel.append(resume, restart, how, settings, menu);
  root.append(panel);
  return root;
}
