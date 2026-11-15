/**
 * Ads layer. The web build never loads ads: every method here is a no-op unless the app is
 * built for Android (`VITE_ANDROID=true`), where the native Google AdMob SDK is used through
 * Capacitor. The dynamic import below is dead-code-eliminated from web builds.
 */

export interface AdsController {
  /** Runs consent (UMP) then starts the Mobile Ads SDK. Safe to call once at startup. */
  init(): Promise<void>;
  /** Show or hide the adaptive banner. Hidden banners never take screen space. */
  setBannerVisible(visible: boolean): void;
  /** Called when a run ends. Resolves once any interstitial is dismissed (or skipped). */
  onRunFinished(): void;
  /** Resolves when it is OK to continue (immediately when no ad is shown). */
  showInterstitialIfDue(): Promise<void>;
  /** True when the user must be offered a way to change their ad privacy choices. */
  readonly privacyOptionsRequired: boolean;
  showPrivacyOptions(): Promise<void>;
  /** Fired with the current banner height in CSS pixels (0 when hidden). */
  onBannerHeight(listener: (cssPixels: number) => void): void;
  /** Fired when an ad takes over the screen (true) or returns control (false). */
  onFullscreenAd(listener: (active: boolean) => void): void;
}

const AD_IDS = {
  banner: 'ca-app-pub-3753880887983252/6290480015',
  interstitial: 'ca-app-pub-3753880887983252/3472744980',
};
// Google's public sample ad units. Used by the `android-test` build so development never
// generates invalid traffic on the live ad units.
const TEST_AD_IDS = {
  banner: 'ca-app-pub-3940256099942544/6300978111',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
};

/** Show an interstitial after every Nth finished run, and never closer than this many ms. */
const RUNS_PER_INTERSTITIAL = 3;
const MIN_INTERSTITIAL_GAP_MS = 120_000;

class NoAds implements AdsController {
  readonly privacyOptionsRequired = false;
  init(): Promise<void> {
    return Promise.resolve();
  }
  setBannerVisible(): void {}
  onRunFinished(): void {}
  showInterstitialIfDue(): Promise<void> {
    return Promise.resolve();
  }
  showPrivacyOptions(): Promise<void> {
    return Promise.resolve();
  }
  onBannerHeight(): void {}
  onFullscreenAd(): void {}
}

class AdMobAds implements AdsController {
  privacyOptionsRequired = false;
  private ready = false;
  private bannerWanted = false;
  private bannerShown = false;
  private interstitialReady = false;
  private runs = 0;
  private lastInterstitial = Date.now();
  private heightListener: (px: number) => void = () => {};
  private fullscreenListener: (active: boolean) => void = () => {};
  private readonly ids = import.meta.env.VITE_ADS_TEST === 'true' ? TEST_AD_IDS : AD_IDS;
  private readonly testing = import.meta.env.VITE_ADS_TEST === 'true';

  onBannerHeight(listener: (px: number) => void): void {
    this.heightListener = listener;
  }

  onFullscreenAd(listener: (active: boolean) => void): void {
    this.fullscreenListener = listener;
  }

  async init(): Promise<void> {
    try {
      const mod = await import('@capacitor-community/admob');
      const { AdMob, AdmobConsentStatus, BannerAdPluginEvents, InterstitialAdPluginEvents } = mod;
      this.mod = mod;

      // Consent (UMP) can fail, e.g. when no consent message is configured in the AdMob account
      // or the device is offline. That must never block ads: Google's SDK still serves
      // appropriately restricted ads, so continue to initialize.
      try {
        let info = await AdMob.requestConsentInfo();
        if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) {
          info = await AdMob.showConsentForm();
        }
        this.privacyOptionsRequired = String(info.privacyOptionsRequirementStatus) === 'REQUIRED';
        if (!info.canRequestAds) return;
      } catch {
        this.privacyOptionsRequired = false;
      }

      await AdMob.initialize({ initializeForTesting: this.testing });
      void AdMob.addListener(BannerAdPluginEvents.SizeChanged, (size) => {
        const density = window.devicePixelRatio || 1;
        this.heightListener(this.bannerShown ? Math.round(size.height / density) : 0);
      });
      void AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => {
        this.interstitialReady = false;
        void this.prepareInterstitial();
      });
      void AdMob.addListener(InterstitialAdPluginEvents.FailedToLoad, () => {
        this.interstitialReady = false;
      });
      this.ready = true;
      await this.prepareInterstitial();
      this.applyBanner();
    } catch {
      // Ads are optional. Any failure (offline, no Play services, consent error) leaves the game playable.
      this.ready = false;
    }
  }

  private mod: typeof import('@capacitor-community/admob') | null = null;

  setBannerVisible(visible: boolean): void {
    this.bannerWanted = visible;
    this.applyBanner();
  }

  private applyBanner(): void {
    if (!this.ready || !this.mod) return;
    const { AdMob, BannerAdSize, BannerAdPosition } = this.mod;
    if (this.bannerWanted && !this.bannerShown) {
      this.bannerShown = true;
      AdMob.showBanner({
        adId: this.ids.banner,
        adSize: BannerAdSize.ADAPTIVE_BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
        isTesting: this.testing,
      }).catch(() => {
        this.bannerShown = false;
        this.heightListener(0);
      });
    } else if (!this.bannerWanted && this.bannerShown) {
      this.bannerShown = false;
      this.heightListener(0);
      AdMob.removeBanner().catch(() => {});
    }
  }

  private async prepareInterstitial(): Promise<void> {
    if (!this.mod) return;
    try {
      await this.mod.AdMob.prepareInterstitial({ adId: this.ids.interstitial, isTesting: this.testing });
      this.interstitialReady = true;
    } catch {
      this.interstitialReady = false;
    }
  }

  onRunFinished(): void {
    this.runs++;
  }

  async showInterstitialIfDue(): Promise<void> {
    if (!this.ready || !this.mod || !this.interstitialReady) return;
    if (this.runs < RUNS_PER_INTERSTITIAL) return;
    if (Date.now() - this.lastInterstitial < MIN_INTERSTITIAL_GAP_MS) return;
    const { AdMob, InterstitialAdPluginEvents } = this.mod;
    this.runs = 0;
    this.lastInterstitial = Date.now();
    this.fullscreenListener(true);
    await new Promise<void>((resolve) => {
      const handles: Array<Promise<{ remove: () => Promise<void> }>> = [];
      const finish = (): void => {
        for (const handle of handles) void handle.then((h) => h.remove());
        resolve();
      };
      handles.push(AdMob.addListener(InterstitialAdPluginEvents.Dismissed, finish));
      handles.push(AdMob.addListener(InterstitialAdPluginEvents.FailedToShow, finish));
      AdMob.showInterstitial().catch(finish);
    });
    this.lastInterstitial = Date.now();
    this.fullscreenListener(false);
  }

  async showPrivacyOptions(): Promise<void> {
    if (!this.mod) return;
    try {
      await this.mod.AdMob.showPrivacyOptionsForm();
    } catch {
      // Nothing to do: the form is only available when the consent form exists.
    }
  }
}

export function createAds(): AdsController {
  return import.meta.env.VITE_ANDROID === 'true' ? new AdMobAds() : new NoAds();
}

export const PRIVACY_POLICY_URL = 'https://shanu222.github.io/Neon-Drift/privacy-policy.html';
