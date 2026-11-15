import { button, el, field } from './dom';
import type { EffectsLevel, GraphicsQuality, MotionPreference, Settings, TouchControlsMode } from '../storage/SaveSchema';

export interface SettingsActions {
  onChange(partial: Partial<Settings>): void;
  onBack(): void;
  onReset(): void;
  onFullscreen(): void;
  /** Present only in the Android app, where the privacy policy and ad choices are offered. */
  onPrivacyPolicy?(): void;
  onAdChoices?(): void;
}

export interface SettingsMenu {
  root: HTMLElement;
  sync(settings: Settings): void;
}

export function createSettingsMenu(initial: Settings, actions: SettingsActions): SettingsMenu {
  const root = el('section', 'screen');
  root.id = 'screen-settings';
  root.hidden = true;
  const panel = el('div', 'panel panel-scroll');
  panel.append(el('h2', 'panel-title', 'Settings'));

  const mute = check('opt-mute', 'Mute', initial.muted, (v) => actions.onChange({ muted: v }));
  const master = slider('opt-master', 'Master volume', initial.masterVolume, (v) => actions.onChange({ masterVolume: v }));
  const music = check('opt-music', 'Music', initial.musicEnabled, (v) => actions.onChange({ musicEnabled: v }));
  const musicVol = slider('opt-music-volume', 'Music volume', initial.musicVolume, (v) => actions.onChange({ musicVolume: v }));
  const sfx = slider('opt-sfx', 'Effects volume', initial.sfxVolume, (v) => actions.onChange({ sfxVolume: v }));
  const motion = select(
    'opt-motion',
    'Motion',
    [
      ['system', 'Match device'],
      ['reduced', 'Reduced'],
      ['full', 'Full'],
    ],
    initial.motion,
    (v) => actions.onChange({ motion: v as MotionPreference }),
  );
  const effects = select(
    'opt-effects',
    'Visual effects',
    [
      ['full', 'Full'],
      ['reduced', 'Reduced'],
    ],
    initial.effects,
    (v) => actions.onChange({ effects: v as EffectsLevel }),
  );
  const rain = check('opt-rain', 'Rain', initial.rain, (v) => actions.onChange({ rain: v }));
  const quality = select(
    'opt-quality',
    'Graphics',
    [
      ['auto', 'Auto'],
      ['high', 'High'],
      ['low', 'Low'],
    ],
    initial.quality,
    (v) => actions.onChange({ quality: v as GraphicsQuality }),
  );
  const touch = select(
    'opt-touch',
    'Touch controls',
    [
      ['auto', 'Auto'],
      ['show', 'Always show'],
      ['hide', 'Hide'],
    ],
    initial.touchControls,
    (v) => actions.onChange({ touchControls: v as TouchControlsMode }),
  );
  const swipe = check('opt-swipe', 'Swipe steering', initial.swipeSteering, (v) => actions.onChange({ swipeSteering: v }));
  const haptics = check('opt-haptics', 'Vibration', initial.haptics, (v) => actions.onChange({ haptics: v }));
  const blur = check('opt-blur', 'Pause when the game loses focus', initial.pauseOnBlur, (v) => actions.onChange({ pauseOnBlur: v }));

  const reset = button('btn-reset-records', 'Reset records', 'btn');
  let armed = false;
  reset.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      reset.textContent = 'Confirm reset';
      return;
    }
    armed = false;
    reset.textContent = 'Reset records';
    actions.onReset();
  });
  const full = button('btn-fullscreen', 'Fullscreen', 'btn');
  full.addEventListener('click', actions.onFullscreen);
  const extras: HTMLElement[] = [];
  if (actions.onPrivacyPolicy) {
    const policy = button('btn-privacy-policy', 'Privacy policy', 'btn');
    policy.addEventListener('click', () => actions.onPrivacyPolicy?.());
    extras.push(policy);
  }
  if (actions.onAdChoices) {
    const choices = button('btn-ad-choices', 'Ad privacy choices', 'btn');
    choices.addEventListener('click', () => actions.onAdChoices?.());
    extras.push(choices);
  }
  const back = button('btn-settings-back', 'Back', 'btn btn-primary');
  back.addEventListener('click', () => {
    armed = false;
    reset.textContent = 'Reset records';
    actions.onBack();
  });

  panel.append(mute, master, music, musicVol, sfx, motion, effects, rain, quality, touch, swipe, haptics, blur, full, reset, ...extras, back);
  root.append(panel);

  return {
    root,
    sync(settings: Settings): void {
      setCheck('opt-mute', settings.muted);
      setSlider('opt-master', settings.masterVolume);
      setCheck('opt-music', settings.musicEnabled);
      setSlider('opt-music-volume', settings.musicVolume);
      setSlider('opt-sfx', settings.sfxVolume);
      setSelect('opt-motion', settings.motion);
      setSelect('opt-effects', settings.effects);
      setCheck('opt-rain', settings.rain);
      setSelect('opt-quality', settings.quality);
      setSelect('opt-touch', settings.touchControls);
      setCheck('opt-swipe', settings.swipeSteering);
      setCheck('opt-haptics', settings.haptics);
      setCheck('opt-blur', settings.pauseOnBlur);
    },
  };
}

function check(id: string, label: string, value: boolean, onChange: (v: boolean) => void): HTMLLabelElement {
  const input = el('input');
  input.type = 'checkbox';
  input.id = id;
  input.checked = value;
  input.addEventListener('change', () => onChange(input.checked));
  return field(label, input);
}

function slider(id: string, label: string, value: number, onChange: (v: number) => void): HTMLLabelElement {
  const input = el('input');
  input.type = 'range';
  input.id = id;
  input.min = '0';
  input.max = '1';
  input.step = '0.01';
  input.value = String(value);
  input.addEventListener('input', () => onChange(Number(input.value)));
  return field(label, input);
}

function select(
  id: string,
  label: string,
  options: readonly (readonly [string, string])[],
  value: string,
  onChange: (v: string) => void,
): HTMLLabelElement {
  const input = el('select');
  input.id = id;
  for (const [val, text] of options) {
    const opt = el('option', undefined, text);
    opt.value = val;
    input.append(opt);
  }
  input.value = value;
  input.addEventListener('change', () => onChange(input.value));
  return field(label, input);
}

function setCheck(id: string, value: boolean): void {
  const node = document.getElementById(id);
  if (node instanceof HTMLInputElement) node.checked = value;
}

function setSlider(id: string, value: number): void {
  const node = document.getElementById(id);
  if (node instanceof HTMLInputElement && document.activeElement !== node) node.value = String(value);
}

function setSelect(id: string, value: string): void {
  const node = document.getElementById(id);
  if (node instanceof HTMLSelectElement) node.value = value;
}
