import { describeUnlock, isUnlockedBy, unlockProgress, VEHICLES, type VehicleId } from '../game/Progression';
import type { SaveData } from '../storage/SaveSchema';
import { button, el } from './dom';
import { formatDistance } from './format';

export interface GarageActions {
  onSelect(id: VehicleId): void;
  onDrive(): void;
  onBack(): void;
}

export interface GarageMenu {
  root: HTMLElement;
  refresh(data: SaveData): void;
}

export function createGarage(data: SaveData, actions: GarageActions): GarageMenu {
  const root = el('section', 'screen');
  root.id = 'screen-garage';
  root.hidden = true;
  const panel = el('div', 'panel panel-scroll');
  const title = el('h2', 'panel-title', 'Garage');
  const note = el('p', 'prose', 'Every car handles the same. Unlock the others by driving and collecting orbs.');
  const list = el('div', 'garage-list');
  const drive = button('btn-garage-drive', 'Drive', 'btn btn-primary');
  const back = button('btn-garage-back', 'Back', 'btn');
  drive.addEventListener('click', actions.onDrive);
  back.addEventListener('click', actions.onBack);
  panel.append(title, note, list, drive, back);
  root.append(panel);

  const refresh = (save: SaveData): void => {
    list.replaceChildren();
    for (const style of VEHICLES) {
      const unlocked = isUnlockedBy(style.unlock, save.stats) || save.unlocked.includes(style.id);
      const card = el('article', `car-card${save.selected === style.id ? ' is-selected' : ''}`);
      card.dataset.vehicle = style.id;
      const name = el('h3', 'car-name', style.name);
      name.style.color = style.primary;
      const tag = el('p', 'prose', style.tagline);
      const progress = unlockProgress(style.unlock, save.stats);
      const status = el(
        'p',
        'car-status',
        unlocked
          ? save.selected === style.id
            ? 'Selected'
            : 'Unlocked'
          : `${describeUnlock(style.unlock)} (${formatUnlock(style.unlock.type, progress.current, progress.target)})`,
      );
      const select = button(`btn-car-${style.id}`, unlocked ? 'Select' : 'Locked', 'btn');
      select.disabled = !unlocked;
      select.addEventListener('click', () => actions.onSelect(style.id));
      card.append(name, tag, status, select);
      list.append(card);
    }
  };
  refresh(data);
  return { root, refresh };
}

function formatUnlock(type: string, current: number, target: number): string {
  if (type === 'totalDistance') return `${formatDistance(current)} / ${formatDistance(target)}`;
  return `${Math.floor(current)} / ${Math.floor(target)}`;
}
