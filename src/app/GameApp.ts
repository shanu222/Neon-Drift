import { PHYSICS } from '../game/config';
import type { GameMode } from '../game/Difficulty';
import { GameSession } from '../game/GameEngine';
import { GameLoop } from '../game/GameLoop';
import { NEUTRAL_INPUT, type VehicleInput } from '../game/Physics';
import { isUnlockedBy, vehicleById, type RunSummary, type VehicleId } from '../game/Progression';
import { randomSeed } from '../game/Random';
import { createAds, PRIVACY_POLICY_URL, type AdsController } from '../ads/Ads';
import { AudioManager } from '../audio/AudioManager';
import { InputManager } from '../input/InputManager';
import { KeyboardControls } from '../input/KeyboardControls';
import { TouchControls } from '../input/TouchControls';
import { Renderer, type RenderView } from '../rendering/Renderer';
import { detectStorage, SaveManager } from '../storage/SaveManager';
import { applyRun, type RecordResult } from './records';
import { StateManager } from './StateManager';
import { announce, applyMotionClass, resolveReducedMotion, systemPrefersReducedMotion, vibrate } from '../ui/Accessibility';
import { el } from '../ui/dom';
import { createGarage } from '../ui/GarageMenu';
import { createResults } from '../ui/GameOverScreen';
import { createHud } from '../ui/HUD';
import { createMainMenu } from '../ui/MainMenu';
import { createPauseMenu } from '../ui/PauseMenu';
import { createSettingsMenu } from '../ui/SettingsMenu';
import { installTestHooks } from './testHooks';

const EMPTY_RESULT: RecordResult = {
  newBestScore: false,
  newBestDistance: false,
  newBestTimeAttack: false,
  newBestDrift: false,
  unlocks: [],
  achievements: [],
};

export class GameApp {
  readonly root: HTMLElement;
  private readonly state = new StateManager();
  private readonly input = new InputManager();
  private readonly keyboard: KeyboardControls;
  private readonly touch: TouchControls;
  private readonly save: SaveManager;
  private readonly audio: AudioManager;
  private readonly ads: AdsController = createAds();
  private readonly renderer: Renderer;
  private readonly loop: GameLoop;
  private readonly menu;
  private readonly hud;
  private readonly results;
  private readonly settings;
  private readonly garage;
  private readonly pauseScreen: HTMLElement;
  private readonly live: HTMLElement;
  private readonly notice: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly attract: GameSession;
  private readonly inputBuf: VehicleInput = { steer: 0, boost: false, brake: false, drift: false };
  private session: GameSession | null = null;
  private mode: GameMode = 'endless';
  private override: VehicleInput | null = null;
  private countLeft = 3;
  private countCue = 3;
  private pausedFrom: 'playing' | 'countdown' = 'playing';
  private returnTo: 'menu' | 'paused' = 'menu';
  private garageReturn: 'menu' | 'results' = 'menu';
  private recorded = false;
  private systemReduced = false;
  private autoLow = false;
  private sizedQuality: 'high' | 'low' | null = null;
  private sizedTouch = false;
  private frameAccum = 0;
  private frameSamples = 0;
  private toastTimer = 0;
  private readonly bindCount = 1;

  constructor(root: HTMLElement) {
    this.root = root;
    this.root.classList.add('game-root');
    this.save = new SaveManager(detectStorage());
    if (this.save.recoveredFromCorruption && this.save.persistent) this.save.save();
    this.audio = new AudioManager(this.save.data.settings);
    this.audio.setMusicWanted(true);
    this.systemReduced = systemPrefersReducedMotion();
    this.applyMotion();

    const canvas = el('canvas', 'view');
    canvas.id = 'view';
    canvas.width = 16;
    canvas.height = 9;
    canvas.setAttribute('aria-hidden', 'true');
    this.root.append(canvas);
    this.renderer = new Renderer(canvas, 0x5e0);
    this.attract = new GameSession({ mode: 'endless', seed: 0x5e0, attract: true });
    this.attract.vehicle.x = 1.8;

    this.menu = createMainMenu({
      onEndless: () => this.beginRun('endless'),
      onTimeAttack: () => this.beginRun('timeAttack'),
      onGarage: () => this.openGarage(),
      onHowTo: () => this.openHowTo(),
      onHowToBack: () => this.closeOverlay(),
      onSettings: () => this.openSettings(),
      onSound: () => this.toggleMute(),
    });
    this.hud = createHud(() => this.pause());
    this.pauseScreen = createPauseMenu({
      onResume: () => this.resume(),
      onRestart: () => this.restart(),
      onHowTo: () => this.openHowTo(),
      onSettings: () => this.openSettings(),
      onMenu: () => this.quitToMenu(),
    });
    this.results = createResults({
      onRestart: () => void this.afterInterstitial(() => this.restart()),
      onGarage: () => this.openGarage(),
      onMenu: () => void this.afterInterstitial(() => this.quitToMenu()),
    });
    this.settings = createSettingsMenu(this.save.data.settings, {
      onChange: (partial) => {
        this.save.update((data) => Object.assign(data.settings, partial));
        this.audio.apply(this.save.data.settings);
        this.applyMotion();
        this.menu.setSound(this.save.data.settings.muted);
        if (partial.quality === 'auto') this.autoLow = false;
      },
      onBack: () => this.closeOverlay(),
      onReset: () => {
        this.save.resetRecords();
        this.menu.setStats(this.save.data.stats);
        this.garage.refresh(this.save.data);
        this.toast('Records reset on this device.');
      },
      onFullscreen: () => this.toggleFullscreen(),
      ...(import.meta.env.VITE_ANDROID === 'true'
        ? {
            onPrivacyPolicy: () => void import('@capacitor/browser').then(({ Browser }) => Browser.open({ url: PRIVACY_POLICY_URL })),
            onAdChoices: () => void this.ads.showPrivacyOptions(),
          }
        : {}),
    });
    this.garage = createGarage(this.save.data, {
      onSelect: (id) => this.selectVehicle(id),
      onDrive: () => this.beginRun(this.mode),
      onBack: () => this.closeGarage(),
    });

    this.live = el('div', 'sr-only');
    this.live.id = 'live';
    this.live.setAttribute('aria-live', 'polite');
    this.notice = el('div', 'notice');
    this.notice.id = 'notice-storage';
    this.notice.hidden = true;
    this.toastEl = el('div', 'toast');
    this.toastEl.id = 'toast';
    this.toastEl.setAttribute('role', 'status');
    this.toastEl.hidden = true;

    this.root.append(
      this.hud.root,
      this.hud.countdown,
      this.menu.root,
      this.menu.howTo,
      this.garage.root,
      this.settings.root,
      this.pauseScreen,
      this.results.root,
      this.notice,
      this.toastEl,
      this.live,
    );

    this.touch = new TouchControls(this.input, this.root);
    this.touch.attachSwipe(canvas);
    this.keyboard = new KeyboardControls(this.input, { gameActive: () => this.state.is('playing', 'countdown') });
    this.keyboard.attach(window);
    this.input.onCommand((cmd) => this.onCommand(cmd));
    this.state.onChange(() => this.syncScreens());

    this.root.addEventListener('pointerdown', () => this.audio.unlock());
    window.addEventListener('keydown', () => this.audio.unlock());
    this.root.addEventListener('click', (event) => {
      const target = event.target;
      if (target instanceof HTMLButtonElement && !target.disabled) this.audio.play('click');
    });
    window.addEventListener('blur', () => this.onFocusLoss());
    document.addEventListener('visibilitychange', () => this.onVisibility());
    this.root.addEventListener('wheel', (event) => {
      if (this.state.is('playing', 'countdown')) event.preventDefault();
    }, { passive: false });
    this.root.addEventListener('touchmove', (event) => {
      if (this.state.is('playing', 'countdown')) event.preventDefault();
    }, { passive: false });
    window.addEventListener('resize', () => this.syncSize(true));
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => this.syncSize(true));
      observer.observe(this.root);
    }
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    motionQuery.addEventListener('change', () => {
      this.systemReduced = motionQuery.matches;
      this.applyMotion();
    });

    this.menu.setStats(this.save.data.stats);
    this.menu.setSound(this.save.data.settings.muted);
    this.showStorageNotice();
    this.loop = new GameLoop({
      update: (dt) => this.tick(dt),
      render: (alpha, frameDelta) => this.draw(alpha, frameDelta),
    });
    this.installHooks();
    this.ads.onBannerHeight((px) => this.root.style.setProperty('--ad-banner-h', `${px}px`));
    this.ads.onFullscreenAd((active) => {
      this.audio.setHidden(active);
      if (!active) this.loop.resetClock();
    });
    this.state.go('menu');
    void this.ads.init();
  }

  start(): void {
    this.syncSize(true);
    this.loop.start();
  }

  private installHooks(): void {
    if (import.meta.env.VITE_E2E_HOOKS !== 'true') return;
    installTestHooks({
      getState: () => this.state.state,
      start: (mode) => this.beginRun(mode, true),
      pause: () => this.pause(),
      resume: () => this.resume(),
      restart: () => this.restart(true),
      getVehicle: () => {
        const v = this.session?.vehicle;
        if (!v) return null;
        return { x: v.x, y: v.y, speed: v.speed, drifting: v.drifting, driftAngle: v.driftAngle, steer: v.steer, shields: this.session?.shields ?? 0 };
      },
      setInput: (partial) => {
        this.override = {
          steer: partial.steer ?? this.override?.steer ?? 0,
          boost: partial.boost ?? this.override?.boost ?? false,
          brake: partial.brake ?? this.override?.brake ?? false,
          drift: partial.drift ?? this.override?.drift ?? false,
        };
      },
      clearInput: () => {
        this.override = null;
        this.input.clear();
      },
      spawnOrb: (distance = 6) => this.session?.spawnOrbAhead(distance),
      crash: () => {
        if (!this.session) return;
        this.session.forceWreck();
        this.session.crashTimer = 0.05;
      },
      getScore: () => this.session?.score.score ?? 0,
      getOrbs: () => this.session?.score.orbs ?? 0,
      getDistance: () => this.session?.distance ?? 0,
      getSettings: () => ({ ...this.save.data.settings }),
      setSetting: (key, value) => {
        this.save.update((data) => {
          data.settings[key] = value;
        });
        this.audio.apply(this.save.data.settings);
        this.settings.sync(this.save.data.settings);
        this.applyMotion();
      },
      frameCount: () => this.loop.frames,
      loopCount: () => this.loop.pendingFrames,
      bindCount: () => this.bindCount,
      persistent: () => this.save.persistent,
      reducedMotion: () => this.visualReduced(),
    });
  }

  private tick(dt: number): void {
    if (this.state.is('countdown') && this.session) {
      this.session.update(dt, NEUTRAL_INPUT);
      this.advanceCountdown(dt);
      this.consume();
      if (this.session.finished) this.finishRun();
      return;
    }
    if (this.state.is('playing') && this.session) {
      if (this.override) {
        this.inputBuf.steer = this.override.steer;
        this.inputBuf.boost = this.override.boost;
        this.inputBuf.brake = this.override.brake;
        this.inputBuf.drift = this.override.drift;
      } else {
        this.input.read(this.inputBuf);
      }
      this.session.update(dt, this.inputBuf);
      this.consume();
      if (this.session.finished) this.finishRun();
      return;
    }
    if (this.showsAttract()) this.attract.update(dt, NEUTRAL_INPUT);
  }

  private draw(alpha: number, frameDelta: number): void {
    this.watchFrame(frameDelta);
    this.syncSize(false);
    const session = this.shownSession();
    const view: RenderView = {
      reducedMotion: this.visualReduced(),
      quality: this.quality(),
      rain: this.save.data.settings.rain,
      vehicle: vehicleById(this.save.data.selected),
      touchLayout: this.touchShown(),
      frozen: session === this.attract ? false : !this.state.is('playing', 'countdown'),
    };
    this.renderer.render(session, alpha, frameDelta, view);
    if (this.session && this.state.is('playing', 'countdown', 'paused')) {
      this.hud.update(this.session);
      this.hud.setTip(this.save.data.stats.totalRuns === 0 && this.state.is('playing') && this.session.time < 8);
    }
    if (this.state.is('playing') && this.session) {
      const vehicle = this.session.vehicle;
      this.audio.updateEngine(
        vehicle.speed / PHYSICS.maxSpeed,
        Math.min(1, Math.abs(vehicle.driftAngle) / 0.55),
        this.inputBuf.boost,
      );
    }
    const touch = this.touchShown();
    this.touch.setVisible(touch);
    this.touch.swipeEnabled = this.save.data.settings.swipeSteering && touch;
    this.root.style.setProperty('--touch-gap', touch ? '128px' : '0px');
  }

  private advanceCountdown(dt: number): void {
    this.countLeft -= dt;
    const shown = this.countLeft > 0 ? Math.ceil(this.countLeft) : 0;
    if (shown > 0 && shown < this.countCue) {
      this.countCue = shown;
      this.audio.play('countdown');
    }
    this.hud.setCountdown(shown > 0 ? String(shown) : 'GO');
    if (this.countLeft <= 0 && this.state.is('countdown')) {
      this.audio.play('go');
      this.state.go('playing');
    }
  }

  private beginRun(mode: GameMode, immediate = false): void {
    if (!this.state.is('countdown') && !this.state.can('countdown')) return;
    if (this.session && !this.recorded && this.state.is('paused', 'playing', 'countdown')) this.commit(this.session.summary('quit'));
    this.mode = mode;
    this.recorded = false;
    this.override = null;
    this.input.clear();
    this.touch.reset();
    this.session = new GameSession({ mode, seed: randomSeed() });
    this.renderer.resetFollow();
    this.countLeft = 3;
    this.countCue = 3;
    if (!this.state.is('countdown')) this.state.go('countdown');
    this.audio.play('countdown');
    this.hud.setCountdown('3');
    announce(this.live, mode === 'timeAttack' ? 'Time Attack. Countdown.' : 'Endless Night. Countdown.');
    if (immediate) {
      this.countLeft = 0;
      this.audio.play('go');
      this.state.go('playing');
    }
  }

  private async afterInterstitial(next: () => void): Promise<void> {
    await this.ads.showInterstitialIfDue();
    next();
  }

  private restart(immediate = false): void {
    this.beginRun(this.session?.mode ?? this.mode, immediate);
  }

  private pause(): void {
    if (!this.state.is('playing', 'countdown')) return;
    this.pausedFrom = this.state.state === 'countdown' ? 'countdown' : 'playing';
    this.input.clear();
    this.touch.reset();
    this.state.go('paused');
    announce(this.live, 'Paused');
  }

  private resume(): void {
    if (!this.state.is('paused')) return;
    this.input.clear();
    this.touch.reset();
    this.loop.resetClock();
    this.state.go(this.pausedFrom);
  }

  private quitToMenu(): void {
    if (this.session && !this.recorded) this.commit(this.session.summary('quit'));
    this.session = null;
    this.override = null;
    this.input.clear();
    this.touch.reset();
    this.renderer.resetFollow();
    if (this.state.is('menu')) return;
    this.state.go('menu');
  }

  private finishRun(): void {
    if (!this.session || this.recorded) return;
    const summary = this.session.summary();
    const result = this.commit(summary);
    this.results.show(summary, result);
    this.input.clear();
    this.touch.reset();
    if (summary.reason === 'crash') this.audio.play('gameOver');
    this.ads.onRunFinished();
    this.state.go('results');
    announce(this.live, `Run over. Score ${summary.score}.`);
  }

  private commit(summary: RunSummary): RecordResult {
    this.recorded = true;
    let result = EMPTY_RESULT;
    this.save.update((data) => {
      result = applyRun(data, summary);
    });
    this.menu.setStats(this.save.data.stats);
    this.garage.refresh(this.save.data);
    return result;
  }

  private openGarage(): void {
    this.garageReturn = this.state.is('results') ? 'results' : 'menu';
    this.garage.refresh(this.save.data);
    this.state.go('garage');
  }

  private closeGarage(): void {
    this.state.go(this.garageReturn);
  }

  private openHowTo(): void {
    this.returnTo = this.state.is('paused') ? 'paused' : 'menu';
    this.state.go('howto');
  }

  private openSettings(): void {
    this.returnTo = this.state.is('paused') ? 'paused' : 'menu';
    this.settings.sync(this.save.data.settings);
    this.state.go('settings');
  }

  private closeOverlay(): void {
    this.state.go(this.returnTo);
  }

  private selectVehicle(id: VehicleId): void {
    const style = vehicleById(id);
    if (!this.save.data.unlocked.includes(id) && !isUnlockedBy(style.unlock, this.save.data.stats)) return;
    this.save.update((data) => {
      data.selected = id;
    });
    this.garage.refresh(this.save.data);
  }

  private toggleMute(): void {
    this.save.update((data) => {
      data.settings.muted = !data.settings.muted;
    });
    this.audio.apply(this.save.data.settings);
    this.menu.setSound(this.save.data.settings.muted);
    this.settings.sync(this.save.data.settings);
  }

  private onCommand(cmd: 'escape' | 'pause' | 'mute' | 'fullscreen'): void {
    if (cmd === 'mute') {
      this.toggleMute();
      return;
    }
    if (cmd === 'fullscreen') {
      this.toggleFullscreen();
      return;
    }
    if (cmd === 'pause') {
      if (this.state.is('playing', 'countdown')) this.pause();
      else if (this.state.is('paused')) this.resume();
      return;
    }
    switch (this.state.state) {
      case 'playing':
      case 'countdown':
        this.pause();
        break;
      case 'paused':
        this.resume();
        break;
      case 'settings':
      case 'howto':
        this.closeOverlay();
        break;
      case 'garage':
        this.closeGarage();
        break;
      case 'results':
        this.quitToMenu();
        break;
      default:
        break;
    }
  }

  private onFocusLoss(): void {
    this.input.clear();
    this.touch.reset();
    if (this.save.data.settings.pauseOnBlur && this.state.is('playing', 'countdown')) this.pause();
  }

  private onVisibility(): void {
    const hidden = document.hidden;
    this.audio.setHidden(hidden);
    this.input.clear();
    this.touch.reset();
    if (hidden && this.save.data.settings.pauseOnBlur && this.state.is('playing', 'countdown')) this.pause();
    if (!hidden) this.loop.resetClock();
  }

  private consume(): void {
    const session = this.session;
    if (!session) return;
    const reduced = this.visualReduced();
    const haptic = this.save.data.settings.haptics;
    for (const event of session.events) {
      switch (event.type) {
        case 'driftStart':
          this.renderer.effects.push('DRIFT', 'drift');
          vibrate(haptic, 12);
          break;
        case 'driftBank':
          if (event.grade === 'perfect') {
            this.renderer.effects.push('PERFECT DRIFT', 'perfect');
            this.audio.play('perfect');
          } else if (event.grade === 'nice') {
            this.renderer.effects.push('NICE SLIDE', 'nice');
            this.audio.play('driftBank');
          } else this.audio.play('driftBank');
          break;
        case 'comboUp':
          this.renderer.effects.push(`COMBO x${trimMult(event.multiplier)}`, 'combo');
          this.audio.play('combo');
          break;
        case 'comboLost':
          this.renderer.effects.push('COMBO LOST', 'lost');
          this.audio.play('comboLost');
          break;
        case 'nearMiss':
          this.renderer.effects.push('NEAR MISS', 'near');
          this.audio.play('nearMiss');
          break;
        case 'orbPickup':
          this.audio.play('orb');
          break;
        case 'hit':
          this.renderer.effects.bump('hit', reduced);
          this.audio.play('hit');
          vibrate(haptic, [16, 24, 16]);
          break;
        case 'crash':
          this.renderer.effects.bump('crash', reduced);
          this.audio.play('crash');
          vibrate(haptic, [30, 40, 70]);
          break;
        case 'wall':
          this.renderer.effects.bump('wall', reduced);
          this.audio.play('wall');
          break;
        case 'shieldRestored':
          this.renderer.effects.push('SHIELD', 'shield');
          this.audio.play('shield');
          break;
        case 'cleanRun':
          this.renderer.effects.push('CLEAN RUN', 'shield');
          break;
        case 'spin':
          this.renderer.effects.push('SPIN OUT', 'lost');
          break;
        case 'timeUp':
          this.audio.play('gameOver');
          break;
        default:
          break;
      }
    }
    session.events.length = 0;
  }

  private syncScreens(): void {
    const s = this.state.state;
    this.root.dataset.state = s;
    this.menu.root.hidden = s !== 'menu';
    this.menu.howTo.hidden = s !== 'howto';
    this.garage.root.hidden = s !== 'garage';
    this.settings.root.hidden = s !== 'settings';
    this.pauseScreen.hidden = s !== 'paused';
    this.results.root.hidden = s !== 'results';
    this.hud.root.hidden = s !== 'playing' && s !== 'countdown' && s !== 'paused';
    this.hud.countdown.hidden = s !== 'countdown';
    this.ads.setBannerVisible(s === 'menu' || s === 'garage' || s === 'settings' || s === 'howto' || s === 'results');
    this.audio.setPaused(s !== 'playing');
    if (s === 'playing') this.audio.startEngine();
    else this.audio.stopEngine();
    const focus: Partial<Record<typeof s, string>> = {
      menu: 'btn-endless',
      paused: 'btn-resume',
      results: 'btn-results-restart',
      settings: 'opt-mute',
      garage: 'btn-garage-back',
      howto: 'btn-howto-back',
    };
    const id = focus[s];
    if (id) document.getElementById(id)?.focus({ preventScroll: true });
    if (s === 'settings' || s === 'garage' || s === 'howto') {
      this.root.querySelector(`#screen-${s} .panel`)?.scrollTo(0, 0);
    }
  }

  private showsAttract(): boolean {
    if (this.state.is('menu', 'garage')) return true;
    return this.state.is('settings', 'howto') && this.returnTo !== 'paused';
  }

  private shownSession(): GameSession {
    if (this.session && !this.showsAttract() && !this.state.is('menu')) return this.session;
    return this.attract;
  }

  private touchShown(): boolean {
    if (!this.state.is('playing', 'countdown')) return false;
    const mode = this.save.data.settings.touchControls;
    if (mode === 'hide') return false;
    if (mode === 'show') return true;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    return coarse || this.root.clientWidth < 900;
  }

  private quality(): 'high' | 'low' {
    const choice = this.save.data.settings.quality;
    if (choice === 'low') return 'low';
    if (choice === 'high') return 'high';
    return this.autoLow ? 'low' : 'high';
  }

  private visualReduced(): boolean {
    return resolveReducedMotion(this.save.data.settings.motion, this.systemReduced) || this.save.data.settings.effects === 'reduced';
  }

  private applyMotion(): void {
    applyMotionClass(this.visualReduced());
  }

  private watchFrame(frameDelta: number): void {
    if (this.save.data.settings.quality !== 'auto') return;
    this.frameAccum += frameDelta;
    this.frameSamples++;
    if (this.frameSamples < 120) return;
    if (this.frameAccum / this.frameSamples > 0.022) this.autoLow = true;
    this.frameAccum = 0;
    this.frameSamples = 0;
  }

  private syncSize(force: boolean): void {
    const width = this.root.clientWidth || window.innerWidth;
    const height = this.root.clientHeight || window.innerHeight;
    const quality = this.quality();
    const touch = this.touchShown();
    if (
      !force &&
      width === this.renderer.camera.width &&
      height === this.renderer.camera.height &&
      quality === this.sizedQuality &&
      touch === this.sizedTouch
    ) {
      return;
    }
    this.sizedQuality = quality;
    this.sizedTouch = touch;
    this.renderer.resize(width, height, quality, touch);
  }

  private toggleFullscreen(): void {
    if (!document.fullscreenEnabled) {
      this.toast('Fullscreen is not available in this browser.');
      return;
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => this.toast('Could not leave fullscreen.'));
      return;
    }
    void this.root.requestFullscreen().catch(() => this.toast('Fullscreen was blocked.'));
  }

  private showStorageNotice(): void {
    if (this.save.recoveredFromCorruption) {
      this.notice.textContent = 'Saved data could not be read, so records were reset on this device.';
    } else if (!this.save.persistent) {
      this.notice.textContent = 'Scores are kept for this session only. This browser is blocking saved data.';
    } else return;
    const dismiss = el('button', 'btn btn-small', 'Dismiss');
    dismiss.type = 'button';
    dismiss.addEventListener('click', () => {
      this.notice.hidden = true;
    });
    this.notice.append(document.createTextNode(' '), dismiss);
    this.notice.hidden = false;
  }

  private toast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.hidden = false;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.hidden = true;
    }, 2400);
  }
}

function trimMult(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}
