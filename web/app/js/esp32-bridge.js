/**
 * ZENITHS AI — Optional ESP32 / ESP32-CAM Software Bridge
 * Non-blocking client-side bridge for sending alert states over WebSocket or HTTP
 * to an external ESP32 hardware unit when enabled in Settings.
 */

class ESP32Bridge {
  constructor(options = {}) {
    this.onStatusChange = options.onStatusChange || (() => {});
    this.ws = null;
    this.controlUrl = '';
    this.enabled = false;
    this.status = 'Disabled';
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
  }

  setStatus(status) {
    this.status = status;
    this.onStatusChange(status);
  }

  configure({ enabled, controlUrl }) {
    this.disconnect();
    this.enabled = Boolean(enabled);
    this.controlUrl = (controlUrl || '').trim();

    if (!this.enabled || !this.controlUrl) {
      this.setStatus('Disabled');
      return;
    }

    if (this.controlUrl.startsWith('ws://') || this.controlUrl.startsWith('wss://')) {
      this.connectWebSocket();
    } else if (this.controlUrl.startsWith('http://') || this.controlUrl.startsWith('https://')) {
      this.setStatus('HTTP Ready');
    } else {
      this.setStatus('Invalid URL');
    }
  }

  connectWebSocket() {
    if (!this.enabled || !this.controlUrl) return;
    this.setStatus('Connecting');

    try {
      this.ws = new WebSocket(this.controlUrl);

      this.ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.setStatus('Connected');
      };

      this.ws.onclose = () => {
        this.ws = null;
        if (this.enabled && this.reconnectAttempts < 5) {
          this.setStatus('Reconnecting');
          const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 15000);
          this.reconnectAttempts++;
          this.reconnectTimer = setTimeout(() => this.connectWebSocket(), delay);
        } else if (this.enabled) {
          this.setStatus('Disconnected');
        }
      };

      this.ws.onerror = () => {
        this.setStatus('Error');
      };
    } catch (e) {
      this.setStatus('Error');
    }
  }

  async sendAlertState(active, alertType = 'CLEAR', reason = '') {
    if (!this.enabled || !this.controlUrl) return false;

    const payload = {
      type: 'ALERT_STATE',
      active: Boolean(active),
      alertType,
      reason,
      timestamp: Date.now()
    };

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
        return true;
      } catch (e) {
        return false;
      }
    }

    if (this.controlUrl.startsWith('http://') || this.controlUrl.startsWith('https://')) {
      try {
        const sep = this.controlUrl.includes('?') ? '&' : '?';
        const url = `${this.controlUrl}${sep}state=${active ? 'on' : 'off'}&type=${encodeURIComponent(alertType)}`;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1500);
        await fetch(url, { mode: 'no-cors', signal: controller.signal });
        clearTimeout(timer);
        return true;
      } catch (e) {
        return false;
      }
    }

    return false;
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.reconnectAttempts = 0;
    if (this.ws) {
      try { this.ws.close(); } catch (e) {}
      this.ws = null;
    }
  }
}

window.ESP32Bridge = ESP32Bridge;
