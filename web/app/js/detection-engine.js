/**
 * ZENITHS AI — Computer Vision Detection Engine
 * Integrates MediaPipe FaceMesh for real-time facial landmark detection,
 * eye aspect ratio (EAR) analysis, head yaw estimation, and temporal alert triggers.
 * Preserves the exact mathematical principles and thresholds from the verified working prototype.
 */

class AlertAIDetectionEngine {
  constructor(options = {}) {
    this.videoElement = options.videoElement || null;
    this.canvasElement = options.canvasElement || null;
    this.ctx = this.canvasElement ? this.canvasElement.getContext('2d') : null;

    // Callbacks
    this.onStatusUpdate = options.onStatusUpdate || (() => {});
    this.onAlert = options.onAlert || (() => {});
    this.onAlertClear = options.onAlertClear || (() => {});
    this.onError = options.onError || (() => {});
    this.onSessionTick = options.onSessionTick || (() => {});
    this.onBridgeStatus = options.onBridgeStatus || (() => {});

    // State
    this.stream = null;
    this.faceMesh = null;
    this.running = false;
    this.processing = false;
    this.animationId = null;
    this.wakeLock = null;
    this.lastFrameTime = 0;
    this.fpsWindowStart = 0;
    this.fpsFrames = 0;
    this.actualFps = 0;
    this.esp32Img = null;
    this.esp32Canvas = null;
    this.esp32Ctx = null;
    this.activeSourceType = 'Local Camera';
    this.esp32Bridge = window.ESP32Bridge
      ? new window.ESP32Bridge({ onStatusChange: (s) => this.onBridgeStatus(s) })
      : null;

    this._onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && this.running && this.wakeLockEnabled) {
        this.acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', this._onVisibilityChange);

    // Face landmarks indices (MediaPipe 468 mesh)
    this.LEFT_EYE_IDS = [33, 160, 158, 133, 153, 144];
    this.RIGHT_EYE_IDS = [362, 385, 387, 263, 373, 380];
    this.FACE_CONTOUR_IDS = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];

    // Detection variables
    this.eyeStart = null;
    this.headStart = null;
    this.activeHead = null;
    this.alertActive = false;
    this.activeAlertTypes = new Set();
    this.lastAlertReason = '';

    this.latestEAR = null;
    this.latestRatio = null;
    this.faceFound = false;

    // Metrics for session
    this.sessionStartTime = null;
    this.sessionTimerInterval = null;
    this.sessionAlertsCount = 0;
    this.eyeAlertsCount = 0;
    this.headAlertsCount = 0;
    this.totalFrames = 0;
    this.faceDetectedFrames = 0;

    // Audio context & loud alert management
    this.audioCtx = null;
    this.alarmLoopInterval = null;
    this.activeAlarmNodes = [];

    // Load active settings
    this.loadSettings();
  }

  loadSettings() {
    const s = window.SettingsStorage ? window.SettingsStorage.getSettings() : {};
    const num = (val, fallback) => {
      const n = Number(val);
      return Number.isFinite(n) ? n : fallback;
    };
    this.alertDuration = num(s.alertDuration, 3);
    this.eyeDetectionEnabled = s.eyeDetectionEnabled !== false;
    this.headDetectionEnabled = s.headDetectionEnabled !== false;
    this.eyeThreshold = num(s.eyeThreshold, 0.20);
    this.leftThreshold = num(s.leftThreshold, 0.40);
    this.rightThreshold = num(s.rightThreshold, 0.60);
    this.soundEnabled = s.soundEnabled !== false;
    this.soundVolume = num(s.soundVolume, 0.85);
    this.soundTone = s.soundTone || 'urgent';
    this.selectedCameraId = s.selectedCameraId || '';
    this.meshOverlayEnabled = s.meshOverlayEnabled !== false;
    this.targetFps = Math.max(5, Math.min(60, num(s.targetFps, 24)));
    this.wakeLockEnabled = s.wakeLockEnabled !== false;
    this.vibrationEnabled = s.vibrationEnabled !== false;
    this.esp32Enabled = Boolean(s.esp32Enabled);
    this.esp32CamUrl = (s.esp32CamUrl || '').trim();
    this.esp32ControlUrl = (s.esp32ControlUrl || '').trim();
  }

  distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  getEAR(p, ids) {
    const [a, b, c, d, e, f] = ids;
    const vertical1 = this.distance(p[b], p[f]);
    const vertical2 = this.distance(p[c], p[e]);
    const horizontal = this.distance(p[a], p[d]);
    return (vertical1 + vertical2) / (2 * (horizontal || 1e-6));
  }

  getDirection(ratio) {
    // Mirrored display: ratio < leftThreshold means user turned head to their left (appears right in mirrored feed)
    if (ratio < this.leftThreshold) return 'RIGHT';
    if (ratio > this.rightThreshold) return 'LEFT';
    return 'CENTER';
  }

  initAudio() {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;

      if (!this.audioCtx || this.audioCtx.state === 'closed') {
        this.audioCtx = new AudioContextClass();
      } else if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
      return this.audioCtx;
    } catch (e) {
      console.warn('AudioContext initialization error:', e);
      return null;
    }
  }

  playAlarmBurst(durationSec = 0.34) {
    if (!this.soundEnabled) return;
    const audio = this.initAudio();
    if (!audio) return;

    try {
      const now = audio.currentTime;
      const vol = Math.max(0.05, Math.min(1.0, this.soundVolume));

      // Dual-frequency attention harmonic tone
      const baseFreq = this.soundTone === 'calm' ? 720 : this.soundTone === 'standard' ? 880 : 1046;
      const overtoneFreq = this.soundTone === 'calm' ? 960 : this.soundTone === 'standard' ? 1174 : 1396;

      // Master gain for this pulse
      const masterGain = audio.createGain();
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(0.75 * vol, now + 0.02);
      masterGain.gain.setValueAtTime(0.70 * vol, now + durationSec - 0.05);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      masterGain.connect(audio.destination);

      // Primary oscillator (penetrating sawtooth-smoothed wave)
      const osc1 = audio.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(baseFreq, now);

      // Secondary oscillator (pure sine wave overtone)
      const osc2 = audio.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(overtoneFreq, now);

      // Sub-gain to balance oscillators
      const g1 = audio.createGain();
      g1.gain.value = 0.55;
      const g2 = audio.createGain();
      g2.gain.value = 0.45;

      osc1.connect(g1);
      osc2.connect(g2);
      g1.connect(masterGain);
      g2.connect(masterGain);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + durationSec + 0.01);
      osc2.stop(now + durationSec + 0.01);

      const nodeRecord = { gain: masterGain, oscs: [osc1, osc2] };
      this.activeAlarmNodes.push(nodeRecord);

      setTimeout(() => {
        const idx = this.activeAlarmNodes.indexOf(nodeRecord);
        if (idx !== -1) this.activeAlarmNodes.splice(idx, 1);
      }, (durationSec + 0.05) * 1000);

    } catch (e) {
      console.warn('Audio alarm burst error:', e);
    }
  }

  triggerVibration() {
    if (this.vibrationEnabled && navigator.vibrate) {
      try { navigator.vibrate([280, 120, 280]); } catch (e) {}
    }
  }

  startAlarmLoop() {
    if (this.alarmLoopInterval) return; // Prevent overlapping audio/haptic loops

    if (this.soundEnabled) {
      this.initAudio();
      this.playAlarmBurst(0.34);
    }
    this.triggerVibration();

    // Continuous alert pulse while condition remains active
    this.alarmLoopInterval = setInterval(() => {
      if (!this.alertActive || !this.running) {
        this.stopAlarmLoop();
        return;
      }
      if (this.soundEnabled) {
        this.playAlarmBurst(0.34);
      }
      this.triggerVibration();
    }, 450);
  }

  stopAlarmLoop() {
    if (this.alarmLoopInterval) {
      clearInterval(this.alarmLoopInterval);
      this.alarmLoopInterval = null;
    }

    if (this.activeAlarmNodes && this.activeAlarmNodes.length) {
      const now = this.audioCtx ? this.audioCtx.currentTime : 0;
      this.activeAlarmNodes.forEach(node => {
        try {
          if (node.gain && node.gain.gain) {
            node.gain.gain.setValueAtTime(0, now);
          }
          if (node.oscs) {
            node.oscs.forEach(osc => {
              try { osc.stop(now); } catch (e) {}
            });
          }
        } catch (e) {}
      });
      this.activeAlarmNodes = [];
    }
  }

  playAlertSound() {
    this.startAlarmLoop();
  }

  playTestSound() {
    this.loadSettings();
    this.initAudio();
    this.stopAlarmLoop();
    this.playAlarmBurst(0.36);
    setTimeout(() => {
      this.playAlarmBurst(0.36);
    }, 420);
  }

  triggerAlert(reason, type) {
    if (this.activeAlertTypes.has(type)) return;
    this.activeAlertTypes.add(type);
    this.alertActive = true;
    this.lastAlertReason = reason;
    this.sessionAlertsCount++;
    if (type === 'EYE') this.eyeAlertsCount++;
    if (type === 'HEAD') this.headAlertsCount++;

    // Engage continuous attention-grabbing alarm loop
    this.startAlarmLoop();

    const alertEvent = {
      id: 'alert_' + Date.now(),
      timestamp: new Date().toISOString(),
      type: type === 'EYE' ? 'Eye Closure' : 'Head Turn Distraction',
      reason: reason,
      duration: this.alertDuration
    };

    if (window.SettingsStorage) {
      window.SettingsStorage.addEvent(alertEvent);
    }

    if (this.esp32Bridge) {
      this.esp32Bridge.sendAlertState(true, type, reason);
    }

    this.onAlert(alertEvent);
  }

  clearAlert() {
    if (this.alertActive) {
      this.alertActive = false;
      this.activeAlertTypes.clear();
      this.lastAlertReason = '';
      this.stopAlarmLoop();
      if (navigator.vibrate) {
        try { navigator.vibrate(0); } catch (e) {}
      }
      if (this.esp32Bridge) {
        this.esp32Bridge.sendAlertState(false, 'CLEAR', '');
      }
      this.onAlertClear();
    }
  }

  drawLandmarks(landmarks, width, height) {
    if (!this.ctx || !this.meshOverlayEnabled) return;

    this.ctx.save();
    this.ctx.lineWidth = 1.2;

    // Draw eye contours
    const drawContour = (ids, strokeColor, fillColor) => {
      this.ctx.beginPath();
      ids.forEach((id, index) => {
        const pt = landmarks[id];
        const x = pt.x * width;
        const y = pt.y * height;
        if (index === 0) this.ctx.moveTo(x, y);
        else this.ctx.lineTo(x, y);
      });
      this.ctx.closePath();
      if (fillColor) {
        this.ctx.fillStyle = fillColor;
        this.ctx.fill();
      }
      this.ctx.strokeStyle = strokeColor;
      this.ctx.stroke();
    };

    // Draw eyes
    drawContour(this.LEFT_EYE_IDS, 'rgba(169, 187, 174, 0.9)', 'rgba(169, 187, 174, 0.25)');
    drawContour(this.RIGHT_EYE_IDS, 'rgba(169, 187, 174, 0.9)', 'rgba(169, 187, 174, 0.25)');

    // Draw nose anchor point (1) and head direction indicator
    const nose = landmarks[1];
    const leftCheek = landmarks[33];
    const rightCheek = landmarks[263];

    const nx = nose.x * width;
    const ny = nose.y * height;

    this.ctx.fillStyle = '#193A3A';
    this.ctx.beginPath();
    this.ctx.arc(nx, ny, 3.5, 0, 2 * Math.PI);
    this.ctx.fill();

    // Subtle face orientation line
    this.ctx.strokeStyle = 'rgba(25, 58, 58, 0.4)';
    this.ctx.setLineDash([3, 3]);
    this.ctx.beginPath();
    this.ctx.moveTo(leftCheek.x * width, leftCheek.y * height);
    this.ctx.lineTo(rightCheek.x * width, rightCheek.y * height);
    this.ctx.stroke();
    this.ctx.setLineDash([]);

    // If alert active, show subtle elegant warning frame
    if (this.alertActive) {
      this.ctx.strokeStyle = 'rgba(196, 62, 76, 0.85)';
      this.ctx.lineWidth = 4;
      this.ctx.strokeRect(4, 4, width - 8, height - 8);
    }

    this.ctx.restore();
  }

  onResults(results) {
    if (!this.running) return;

    this.totalFrames++;

    if (this.ctx && this.canvasElement) {
      this.ctx.clearRect(0, 0, this.canvasElement.width, this.canvasElement.height);
    }

    if (!results.image) return;

    if (this.canvasElement) {
      if (this.activeSourceType === 'ESP32-CAM' && this.esp32Canvas) {
        if (this.canvasElement.width !== this.esp32Canvas.width ||
            this.canvasElement.height !== this.esp32Canvas.height) {
          this.canvasElement.width = this.esp32Canvas.width || 640;
          this.canvasElement.height = this.esp32Canvas.height || 480;
        }
        if (this.ctx) {
          this.ctx.drawImage(results.image, 0, 0, this.canvasElement.width, this.canvasElement.height);
        }
      } else if (this.videoElement) {
        if (this.canvasElement.width !== this.videoElement.videoWidth || 
            this.canvasElement.height !== this.videoElement.videoHeight) {
          this.canvasElement.width = this.videoElement.videoWidth || 640;
          this.canvasElement.height = this.videoElement.videoHeight || 480;
        }
      }
    }

    const width = this.canvasElement ? this.canvasElement.width : 640;
    const height = this.canvasElement ? this.canvasElement.height : 480;

    if (!results.multiFaceLandmarks || !results.multiFaceLandmarks.length) {
      this.faceFound = false;
      this.latestEAR = null;
      this.latestRatio = null;
      this.eyeStart = null;
      this.headStart = null;
      this.activeHead = null;
      this.clearAlert();

      this.onStatusUpdate({
        cameraStatus: 'Connected',
        faceDetected: false,
        eyeStatus: 'NO FACE',
        earValue: null,
        headDirection: 'NO FACE',
        headRatio: null,
        eyeElapsed: 0,
        headElapsed: 0,
        alertActive: false,
        alertReason: '',
        message: 'No face detected in frame. Align within camera view.'
      });
      return;
    }

    this.faceFound = true;
    this.faceDetectedFrames++;
    const p = results.multiFaceLandmarks[0];

    // Compute EAR
    const leftEAR = this.getEAR(p, this.LEFT_EYE_IDS);
    const rightEAR = this.getEAR(p, this.RIGHT_EYE_IDS);
    const ear = (leftEAR + rightEAR) / 2;

    // Compute Head Ratio
    const ratio = (p[1].x - p[33].x) / ((p[263].x - p[33].x) || 1e-6);

    this.latestEAR = ear;
    this.latestRatio = ratio;

    const now = Date.now();
    const requiredMs = this.alertDuration * 1000;

    const eyesClosed = this.eyeDetectionEnabled && (ear < this.eyeThreshold);
    const direction = this.getDirection(ratio);
    const headTurned = this.headDetectionEnabled && (direction !== 'CENTER');

    let eyeElapsed = 0;
    let headElapsed = 0;

    // Eye closure timer
    if (eyesClosed) {
      if (this.eyeStart === null) this.eyeStart = now;
      eyeElapsed = (now - this.eyeStart) / 1000;
      if (now - this.eyeStart >= requiredMs) {
        this.triggerAlert(`Eyes closed for ${this.alertDuration}s`, 'EYE');
      }
    } else {
      this.eyeStart = null;
    }

    // Head turn timer
    if (headTurned) {
      if (this.activeHead !== direction) {
        this.activeHead = direction;
        this.headStart = now;
      }
      headElapsed = (now - this.headStart) / 1000;
      if (now - this.headStart >= requiredMs) {
        this.triggerAlert(`Head turned ${direction} for ${this.alertDuration}s`, 'HEAD');
      }
    } else {
      this.activeHead = null;
      this.headStart = null;
    }

    // Clear alert when both conditions are clear
    if (!eyesClosed && !headTurned) {
      this.clearAlert();
    }

    // Draw visual landmark mesh
    this.drawLandmarks(p, width, height);

    this.onStatusUpdate({
      cameraStatus: 'Connected',
      faceDetected: true,
      eyeStatus: eyesClosed ? 'CLOSED' : 'OPEN',
      earValue: ear,
      headDirection: direction,
      headRatio: ratio,
      eyeElapsed: Math.min(eyeElapsed, this.alertDuration),
      headElapsed: Math.min(headElapsed, this.alertDuration),
      alertActive: this.alertActive,
      alertReason: this.lastAlertReason,
      actualFps: this.actualFps,
      sourceType: this.activeSourceType,
      message: this.alertActive 
        ? `ALERT ACTIVE: ${this.lastAlertReason}` 
        : 'Active monitoring nominal.'
    });
  }

  async acquireWakeLock() {
    if (!this.wakeLockEnabled || !('wakeLock' in navigator)) return;
    try {
      if (!this.wakeLock) {
        this.wakeLock = await navigator.wakeLock.request('screen');
        this.wakeLock.addEventListener('release', () => {
          this.wakeLock = null;
        });
      }
    } catch (e) {
      // Ignore Wake Lock denial on unsupported/low-battery states
    }
  }

  async releaseWakeLock() {
    if (this.wakeLock) {
      try { await this.wakeLock.release(); } catch (e) {}
      this.wakeLock = null;
    }
  }

  async loadMediaPipe() {
    if (typeof FaceMesh === 'undefined') {
      throw new Error('MediaPipe FaceMesh library is unavailable. Please check network connectivity and reload.');
    }

    this.faceMesh = new FaceMesh({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
    });

    this.faceMesh.setOptions({
      maxNumFaces: 1,
      refineLandmarks: true,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5
    });

    this.faceMesh.onResults((results) => this.onResults(results));
    await this.faceMesh.initialize?.();
  }

  async processFrame() {
    if (!this.running || !this.faceMesh) return;

    const nowMs = performance.now();
    const minIntervalMs = 1000 / (this.targetFps || 24);

    if (!this.processing && (nowMs - this.lastFrameTime >= minIntervalMs)) {
      let frameSource = null;

      if (this.activeSourceType === 'ESP32-CAM') {
        if (this.esp32Img && this.esp32Img.complete && this.esp32Img.naturalWidth > 0) {
          if (!this.esp32Canvas) {
            this.esp32Canvas = document.createElement('canvas');
            this.esp32Ctx = this.esp32Canvas.getContext('2d');
          }
          if (this.esp32Canvas.width !== this.esp32Img.naturalWidth ||
              this.esp32Canvas.height !== this.esp32Img.naturalHeight) {
            this.esp32Canvas.width = this.esp32Img.naturalWidth;
            this.esp32Canvas.height = this.esp32Img.naturalHeight;
          }
          this.esp32Ctx.drawImage(this.esp32Img, 0, 0);
          frameSource = this.esp32Canvas;
        }
      } else if (this.videoElement && this.videoElement.readyState >= 2 && this.videoElement.videoWidth > 0) {
        frameSource = this.videoElement;
      }

      if (frameSource) {
        this.processing = true;
        this.lastFrameTime = nowMs;
        try {
          await this.faceMesh.send({ image: frameSource });
          this.fpsFrames++;
          if (!this.fpsWindowStart) this.fpsWindowStart = nowMs;
          const windowElapsed = nowMs - this.fpsWindowStart;
          if (windowElapsed >= 1000) {
            this.actualFps = Math.round((this.fpsFrames * 1000) / windowElapsed);
            this.fpsFrames = 0;
            this.fpsWindowStart = nowMs;
          }
        } catch (err) {
          console.warn('FaceMesh processing error:', err);
        } finally {
          this.processing = false;
        }
      }
    }

    if (this.running) {
      this.animationId = requestAnimationFrame(() => this.processFrame());
    }
  }

  async start() {
    if (this.running) return;
    this.loadSettings();
    this.initAudio(); // Initialize & unlock audio context on user gesture

    if (this.esp32Bridge) {
      this.esp32Bridge.configure({
        enabled: this.esp32Enabled,
        controlUrl: this.esp32ControlUrl
      });
    }

    try {
      if (this.esp32Enabled && this.esp32CamUrl) {
        this.activeSourceType = 'ESP32-CAM';
        this.esp32Img = new Image();
        this.esp32Img.crossOrigin = 'anonymous';
        this.esp32Img.src = this.esp32CamUrl;
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('ESP32-CAM stream connection timed out.')), 6000);
          this.esp32Img.onload = () => { clearTimeout(timeout); resolve(); };
          this.esp32Img.onerror = () => { clearTimeout(timeout); reject(new Error('Unable to load ESP32-CAM stream. Check URL & CORS.')); };
        });
        if (this.canvasElement) {
          this.canvasElement.width = this.esp32Img.naturalWidth || 640;
          this.canvasElement.height = this.esp32Img.naturalHeight || 480;
        }
      } else {
        this.activeSourceType = 'Local Camera';
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Camera access API is unsupported in this browser environment or requires HTTPS/localhost.');
        }

        const videoConstraints = {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 }
        };

        if (this.selectedCameraId) {
          videoConstraints.deviceId = { exact: this.selectedCameraId };
        }

        this.stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false
        });

        this.videoElement.srcObject = this.stream;
        await this.videoElement.play();

        if (this.canvasElement) {
          this.canvasElement.width = this.videoElement.videoWidth || 640;
          this.canvasElement.height = this.videoElement.videoHeight || 480;
        }
      }

      this.running = true;
      this.lastFrameTime = 0;
      this.fpsWindowStart = 0;
      this.fpsFrames = 0;
      this.actualFps = 0;
      this.acquireWakeLock();

      // Initialize FaceMesh
      await this.loadMediaPipe();

      // Start Session Metrics
      this.sessionStartTime = Date.now();
      this.sessionAlertsCount = 0;
      this.eyeAlertsCount = 0;
      this.headAlertsCount = 0;
      this.totalFrames = 0;
      this.faceDetectedFrames = 0;

      if (this.sessionTimerInterval) clearInterval(this.sessionTimerInterval);
      this.sessionTimerInterval = setInterval(() => {
        if (this.running && this.sessionStartTime) {
          const elapsedSec = Math.floor((Date.now() - this.sessionStartTime) / 1000);
          const trackingQuality = this.totalFrames > 0 
            ? Math.round((this.faceDetectedFrames / this.totalFrames) * 100) 
            : 0;
          this.onSessionTick({
            elapsedSeconds: elapsedSec,
            sessionAlertsCount: this.sessionAlertsCount,
            eyeAlertsCount: this.eyeAlertsCount,
            headAlertsCount: this.headAlertsCount,
            trackingQuality: trackingQuality,
            actualFps: this.actualFps
          });
        }
      }, 1000);

      // Begin frame loop
      this.processFrame();

    } catch (err) {
      this.stop();
      this.onError(err);
      throw err;
    }
  }

  stop() {
    this.running = false;
    this.stopAlarmLoop(); // Immediately silence any running alarm
    this.releaseWakeLock();
    if (this.esp32Bridge) {
      this.esp32Bridge.sendAlertState(false, 'CLEAR', 'Session stopped');
      this.esp32Bridge.disconnect();
    }

    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }

    if (this.sessionTimerInterval) {
      clearInterval(this.sessionTimerInterval);
      this.sessionTimerInterval = null;
    }

    // Record session if it lasted more than 3 seconds
    if (this.sessionStartTime) {
      const durationSeconds = Math.floor((Date.now() - this.sessionStartTime) / 1000);
      if (durationSeconds >= 3 && window.SettingsStorage) {
        const trackingQuality = this.totalFrames > 0 
          ? Math.round((this.faceDetectedFrames / this.totalFrames) * 100) 
          : 0;
        window.SettingsStorage.saveSession({
          id: 'session_' + Date.now(),
          startTime: new Date(this.sessionStartTime).toISOString(),
          endTime: new Date().toISOString(),
          durationSeconds: durationSeconds,
          alertCount: this.sessionAlertsCount,
          eyeAlertCount: this.eyeAlertsCount,
          headAlertCount: this.headAlertsCount,
          trackingQuality: trackingQuality
        });
      }
      this.sessionStartTime = null;
    }

    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }

    if (this.esp32Img) {
      this.esp32Img.src = '';
      this.esp32Img = null;
    }

    if (this.faceMesh) {
      try { this.faceMesh.close(); } catch (e) {}
      this.faceMesh = null;
    }

    if (this.videoElement) {
      this.videoElement.srcObject = null;
    }

    if (this.ctx && this.canvasElement) {
      this.ctx.clearRect(0, 0, this.canvasElement.width, this.canvasElement.height);
    }

    this.eyeStart = null;
    this.headStart = null;
    this.activeHead = null;
    this.faceFound = false;
    this.processing = false;
    this.clearAlert();

    this.onStatusUpdate({
      cameraStatus: 'Disconnected',
      faceDetected: false,
      eyeStatus: 'STANDBY',
      earValue: null,
      headDirection: 'STANDBY',
      headRatio: null,
      eyeElapsed: 0,
      headElapsed: 0,
      alertActive: false,
      alertReason: '',
      message: 'Monitoring session ended. Camera is standby.'
    });
  }

  resetSession() {
    this.eyeStart = null;
    this.headStart = null;
    this.activeHead = null;
    this.clearAlert();
    this.sessionStartTime = Date.now();
    this.sessionAlertsCount = 0;
    this.eyeAlertsCount = 0;
    this.headAlertsCount = 0;
    this.totalFrames = 0;
    this.faceDetectedFrames = 0;

    this.onSessionTick({
      elapsedSeconds: 0,
      sessionAlertsCount: 0,
      eyeAlertsCount: 0,
      headAlertsCount: 0,
      trackingQuality: 0
    });
  }
}

window.AlertAIDetectionEngine = AlertAIDetectionEngine;
window.ZenithsAIDetectionEngine = AlertAIDetectionEngine;
