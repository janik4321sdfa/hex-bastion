// CrazyGames SDK v3 + universal web portal safe wrapper
// Works seamlessly on CrazyGames (Basic Launch & Full Launch), local testing, itch.io, and Poki/Playgama ports.

export class PlatformSDK {
  constructor() {
    this.sdk = null;
    this.isReady = false;
    this.isCrazyGames = false;
    this.environment = 'local';
    this.sdkMuted = false;
    this.adActive = false;
    this.onMuteChange = null;
    this.onAdStateChange = null;
    this._gameplayActive = false;
    this._lastGameplayCall = 0;
    this._gameplayTimer = null;
    this._saveTimer = null;
    this._pendingData = {};
  }

  async init() {
    const cg = window.CrazyGames && window.CrazyGames.SDK;
    if (cg) {
      try {
        await cg.init();
        this.sdk = cg;
        this.environment = cg.environment || 'local';
        this.isCrazyGames = this.environment === 'crazygames' || this.environment === 'local';
        this.isReady = true;

        // Respect muteAudio setting & subscribe to live changes
        try {
          if (cg.game && cg.game.settings) {
            this.sdkMuted = !!cg.game.settings.muteAudio;
          }
          if (cg.game && typeof cg.game.addSettingsChangeListener === 'function') {
            cg.game.addSettingsChangeListener((newSettings) => {
              if (newSettings && typeof newSettings.muteAudio === 'boolean') {
                this.sdkMuted = newSettings.muteAudio;
                if (this.onMuteChange) this.onMuteChange(this.sdkMuted);
              }
            });
          }
        } catch (_) {
          // Non-fatal in local/test env
        }
      } catch (err) {
        console.warn('[PlatformSDK] CrazyGames init fallback to local:', err);
        this.sdk = null;
        this.isReady = true;
      }
    } else {
      this.isReady = true;
    }

    // URL override support per CrazyGames docs (?muteAudio=true)
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('muteAudio') === 'true') {
        this.sdkMuted = true;
      }
    } catch (_) {}

    return this;
  }

  getLocale() {
    try {
      if (this.sdk && this.sdk.game && this.sdk.game.systemInfo && this.sdk.game.systemInfo.locale) {
        return this.sdk.game.systemInfo.locale;
      }
    } catch (_) {}
    return navigator.language || 'en-US';
  }

  isMobileDevice() {
    try {
      if (this.sdk && this.sdk.game && this.sdk.game.systemInfo && this.sdk.game.systemInfo.device) {
        const t = this.sdk.game.systemInfo.device.type;
        return t === 'mobile' || t === 'tablet';
      }
    } catch (_) {}
    return window.innerWidth <= 820 && 'ontouchstart' in window && navigator.maxTouchPoints > 0;
  }

  _dispatchGameplay(active) {
    if (this._gameplayTimer) {
      clearTimeout(this._gameplayTimer);
      this._gameplayTimer = null;
    }
    const now = performance.now();
    const wait = Math.max(0, 1150 - (now - this._lastGameplayCall));
    const exec = () => {
      this._gameplayTimer = null;
      if (this._gameplayActive !== active) return;
      this._lastGameplayCall = performance.now();
      try {
        if (this.sdk && this.sdk.game) {
          if (active) this.sdk.game.gameplayStart();
          else this.sdk.game.gameplayStop();
        }
      } catch (_) {}
    };
    if (wait <= 0) exec();
    else this._gameplayTimer = setTimeout(exec, wait);
  }

  gameplayStart() {
    if (this._gameplayActive) return;
    this._gameplayActive = true;
    this._dispatchGameplay(true);
  }

  gameplayStop() {
    if (!this._gameplayActive) return;
    this._gameplayActive = false;
    this._dispatchGameplay(false);
  }

  happytime() {
    try {
      if (this.sdk && this.sdk.game) this.sdk.game.happytime();
    } catch (_) {}
  }

  // Persistent save via CrazyGames Data module (cloud synced) with localStorage fallback
  getData(key) {
    try {
      if (this.sdk && this.sdk.data) {
        const val = this.sdk.data.getItem(key);
        if (val !== null && val !== undefined) return val;
      }
    } catch (_) {}
    try {
      return window.localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  setData(key, value) {
    const str = typeof value === 'string' ? value : JSON.stringify(value);
    this._pendingData[key] = str;
    // Immediate local backup
    try {
      window.localStorage.setItem(key, str);
    } catch (_) {}
    // Debounce cloud writes to respect SDK 1s debounce gracefully
    if (this._saveTimer) clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      this._flushData();
    }, 350);
  }

  _flushData() {
    if (!this.sdk || !this.sdk.data) return;
    for (const [k, v] of Object.entries(this._pendingData)) {
      try {
        this.sdk.data.setItem(k, v);
      } catch (_) {}
    }
    this._pendingData = {};
  }

  // Video ads (midgame / rewarded). Safely handles Basic Launch (adsDisabled) and offline mode.
  requestAd(type = 'midgame') {
    return new Promise((resolve) => {
      if (this.adActive) {
        resolve({ shown: false, rewarded: false, reason: 'busy' });
        return;
      }

      const canUseSDK = this.sdk && this.sdk.ad && typeof this.sdk.ad.requestAd === 'function' && this.environment !== 'disabled';
      if (!canUseSDK) {
        // Local dev / standalone web (itch.io / GitHub Pages):
        // Midgame is skipped silently; rewarded grants reward after brief feedback so players aren't stuck.
        resolve({ shown: false, rewarded: type === 'rewarded', reason: 'no_sdk' });
        return;
      }

      this.adActive = true;
      let started = false;
      if (this.onAdStateChange) this.onAdStateChange(true, false); // block UI while auction runs

      const finish = (shown, rewarded, reason) => {
        if (!this.adActive) return;
        this.adActive = false;
        if (this.onAdStateChange) this.onAdStateChange(false, false);
        resolve({ shown, rewarded, reason });
      };

      // Safety watchdog in case SDK callback hangs
      const watchdog = setTimeout(() => finish(false, false, 'timeout'), 45000);

      try {
        this.sdk.ad.requestAd(type, {
          adStarted: () => {
            started = true;
            // Mute audio ONLY when ad actually starts per CrazyGames docs
            if (this.onAdStateChange) this.onAdStateChange(true, true);
          },
          adFinished: () => {
            clearTimeout(watchdog);
            finish(started, true, 'finished');
          },
          adError: (err) => {
            clearTimeout(watchdog);
            const code = (err && err.code) || 'error';
            // In Basic Launch, CrazyGames returns 'adsDisabled'. Never freeze the game!
            finish(false, false, code);
          },
        });
      } catch (e) {
        clearTimeout(watchdog);
        finish(false, false, 'exception');
      }
    });
  }

  areAdsLikelyAvailable() {
    // True when running on CrazyGames production/staging; false when disabled/Basic Launch can still fail gracefully
    return !!(this.sdk && this.sdk.ad);
  }
}

export const sdk = new PlatformSDK();
