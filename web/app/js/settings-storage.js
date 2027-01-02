/**
 * ZENITHS AI — Settings & Local Storage Management
 * Handles persistence for detection thresholds, preferences, and session telemetry.
 */

const SETTINGS_KEY = 'zeniths_ai_settings_v1';
const LEGACY_SETTINGS_KEY = 'alert_ai_settings_v1';
const SESSIONS_KEY = 'zeniths_ai_sessions_v1';
const LEGACY_SESSIONS_KEY = 'alert_ai_sessions_v1';
const EVENTS_KEY = 'zeniths_ai_events_v1';
const LEGACY_EVENTS_KEY = 'alert_ai_events_v1';

const DEFAULT_SETTINGS = {
  alertDuration: 3,             // seconds before alert triggers
  eyeDetectionEnabled: true,    // toggle eye closure monitoring
  headDetectionEnabled: true,   // toggle head turn monitoring
  eyeThreshold: 0.20,           // EAR threshold below which eyes are closed
  leftThreshold: 0.40,          // Ratio below which head is turned right (mirrored)
  rightThreshold: 0.60,         // Ratio above which head is turned left (mirrored)
  soundEnabled: true,           // play audible alarm
  soundVolume: 0.85,            // loud clear alarm default (0.0 to 1.0)
  soundTone: 'urgent',          // 'calm' (720Hz), 'standard' (880Hz), 'urgent' (1080Hz dual-frequency alert)
  selectedCameraId: '',         // selected video device ID
  meshOverlayEnabled: true,     // draw subtle landmark mesh on canvas
  dashboardMode: true,          // wider yaw tolerance for dashboard camera mount & wheel glances
  targetFps: 24,                // inference rate cap (15, 24, 30) for battery/performance
  wakeLockEnabled: true,        // keep screen awake during active monitoring
  vibrationEnabled: true,       // vibrate on mobile/APK alerts
  esp32Enabled: false,          // optional ESP32 / ESP32-CAM software bridge
  esp32CamUrl: '',              // optional MJPEG stream URL e.g. http://192.168.4.1:81/stream
  esp32ControlUrl: ''           // optional WS/HTTP alert endpoint e.g. ws://192.168.4.1/ws
};

const SettingsStorage = {
  getSettings() {
    try {
      const stored = localStorage.getItem(SETTINGS_KEY) || localStorage.getItem(LEGACY_SETTINGS_KEY);
      if (!stored) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(stored);
      return { ...DEFAULT_SETTINGS, ...parsed };
    } catch (e) {
      console.warn('Error reading settings from localStorage, using defaults:', e);
      return { ...DEFAULT_SETTINGS };
    }
  },

  saveSettings(settings) {
    try {
      const merged = { ...this.getSettings(), ...settings };
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
      return true;
    } catch (e) {
      console.error('Error saving settings to localStorage:', e);
      return false;
    }
  },

  resetSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(DEFAULT_SETTINGS));
      return { ...DEFAULT_SETTINGS };
    } catch (e) {
      console.error('Error resetting settings:', e);
      return { ...DEFAULT_SETTINGS };
    }
  },

  getSessions() {
    try {
      const stored = localStorage.getItem(SESSIONS_KEY) || localStorage.getItem(LEGACY_SESSIONS_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      console.warn('Error reading sessions:', e);
      return [];
    }
  },

  saveSession(session) {
    try {
      const sessions = this.getSessions();
      sessions.unshift(session);
      // Keep up to 50 recent sessions
      if (sessions.length > 50) sessions.length = 50;
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
      return true;
    } catch (e) {
      console.error('Error saving session:', e);
      return false;
    }
  },

  getEvents() {
    try {
      const stored = localStorage.getItem(EVENTS_KEY) || localStorage.getItem(LEGACY_EVENTS_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      console.warn('Error reading events:', e);
      return [];
    }
  },

  addEvent(event) {
    try {
      const events = this.getEvents();
      events.unshift(event);
      // Keep up to 100 recent events
      if (events.length > 100) events.length = 100;
      localStorage.setItem(EVENTS_KEY, JSON.stringify(events));
      return true;
    } catch (e) {
      console.error('Error adding event:', e);
      return false;
    }
  },

  clearAllData() {
    try {
      localStorage.removeItem(SESSIONS_KEY);
      localStorage.removeItem(LEGACY_SESSIONS_KEY);
      localStorage.removeItem(EVENTS_KEY);
      localStorage.removeItem(LEGACY_EVENTS_KEY);
      return true;
    } catch (e) {
      console.error('Error clearing data:', e);
      return false;
    }
  }
};

window.SettingsStorage = SettingsStorage;
