// CrazyGames SDK v3 + universal web portal safe wrapper
// Non-blocking boot (works even behind adblockers / GitHub Pages / itch.io / Playgama / Poki)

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
    // Wait briefly if the async CrazyGames script is still finishing load on CrazyGames host
    const onCgHost = /crazygames|1001juegos/i.test(window.location.hostname) ||
      (window.parent !== window && /crazygames/i.test(document.referrer || ''));

    if (!window.CrazyGames && onCgHost) {
      await new Promise((res) => {
        let elapsed = 0;
        const iv = setInterval(() => {
          elapsed += 40;
          if (window.CrazyGames || elapsed >= 900) {
            clearInterval(iv);
            res();
          }
        }, 40);
      });
    }

    const cg = window.CrazyGames && window.CrazyGames.SDK;
    if (cg) {
      try {
        // Hard 1200ms timeout so a blocked/stalled SDK script can NEVER freeze game startup
        const timeoutP = new Promise((_, rej) => setTimeout(() => rej(new Error('sdk_timeout')), 1200));
        await Promise.race([cg.init(), timeoutP]);
        this.sdk = cg;
        this.environment = cg.environment || 'local';
        this.isCrazyGames = this.environment === 'crazygames' || this.environment === 'local';
        this.isReady = true;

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
      } catch (_) {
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
    try {
      window.localStorage.setItem(key, str);
    } catch (_) {}
    this._pendingData[key] = str;
    if (!this._saveTimer) {
      this._saveTimer = setTimeout(() => {
        this._saveTimer = null;
        const batch = this._pendingData;
        this._pendingData = {};
        try {
          if (this.sdk && this.sdk.data) {
            for (const [k, v] of Object.entries(batch)) {
              this.sdk.data.setItem(k, v);
            }
          }
        } catch (_) {}
      }, 300);
    }
  }

  requestAd(type = 'rewarded') {
    return new Promise((resolve) => {
      if (!this.sdk || !this.sdk.ad || this.environment === 'disabled') {
        resolve({ shown: false, rewarded: type === 'rewarded', reason: 'no_sdk' });
        return;
      }

      this.adActive = true;
      let started = false;
      if (this.onAdStateChange) this.onAdStateChange(true, false);

      const finish = (shown, rewarded, reason) => {
        if (!this.adActive) return;
        this.adActive = false;
        if (this.onAdStateChange) this.onAdStateChange(false, false);
        resolve({ shown, rewarded, reason });
      };

      const watchdog = setTimeout(() => finish(false, false, 'timeout'), 45000);

      try {
        this.sdk.ad.requestAd(type, {
          adStarted: () => {
            started = true;
            if (this.onAdStateChange) this.onAdStateChange(true, true);
          },
          adFinished: () => {
            clearTimeout(watchdog);
            finish(started, true, 'finished');
          },
          adError: (err) => {
            clearTimeout(watchdog);
            const code = (err && err.code) || 'error';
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
    return !!(this.sdk && this.sdk.ad && this.environment !== 'disabled');
  }
}

export const sdk = new PlatformSDK();
