import type { RecordResult } from '../app/records';
import type { RunSummary } from '../game/Progression';
import { ACHIEVEMENTS, vehicleById } from '../game/Progression';
import { button, el } from './dom';
import { formatDistance, formatMultiplier, formatScore } from './format';

export interface ResultsActions {
  onRestart(): void;
  onGarage(): void;
  onMenu(): void;
}

export interface ResultsScreen {
  root: HTMLElement;
  show(run: RunSummary, result: RecordResult): void;
}

export function createResults(actions: ResultsActions): ResultsScreen {
  const root = el('section', 'screen');
  root.id = 'screen-results';
  root.hidden = true;
  const panel = el('div', 'panel');
  const title = el('h2', 'panel-title', 'Results');
  title.id = 'results-title';
  const score = el('p', 'results-score', '0');
  score.id = 'results-score';
  const detail = el('p', 'prose');
  detail.id = 'results-detail';
  const extras = el('p', 'prose');
  extras.id = 'results-extras';
  const restart = button('btn-results-restart', 'Restart', 'btn btn-primary');
  const garage = button('btn-results-garage', 'Garage', 'btn');
  const menu = button('btn-results-menu', 'Main Menu', 'btn');
  restart.addEventListener('click', actions.onRestart);
  garage.addEventListener('click', actions.onGarage);
  menu.addEventListener('click', actions.onMenu);
  panel.append(title, score, detail, extras, restart, garage, menu);
  root.append(panel);

  return {
    root,
    show(run: RunSummary, result: RecordResult): void {
      title.textContent = run.reason === 'timeUp' ? 'Time Attack' : run.reason === 'quit' ? 'Run Ended' : 'Crashed';
      const best = result.newBestScore ? '  ·  New best' : '';
      score.textContent = `${formatScore(run.score)}${best}`;
      detail.replaceChildren();
      for (const bit of [
        formatDistance(run.distance),
        `${run.orbs} orbs`,
        `${run.nearMisses} near misses`,
        `best drift ${formatScore(run.bestDrift)}`,
        `combo x${formatMultiplier(run.maxMultiplier)}`,
        `${run.hits} hits`,
      ]) {
        detail.append(el('span', 'result-bit', bit));
      }
      const lines: string[] = [];
      for (const id of result.unlocks) lines.push(`Unlocked ${vehicleById(id).name}`);
      for (const id of result.achievements) {
        const found = ACHIEVEMENTS.find((a) => a.id === id);
        if (found) lines.push(`Achievement: ${found.name}`);
      }
      extras.textContent = lines.join(' ');
      extras.hidden = lines.length === 0;
    },
  };
}
