(() => {
  const $ = (id) => document.getElementById(id);

  // Toast helper
  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  // Native <dialog> confirm
  const dlg = $('confirmDialog');
  function confirmAction(title, body, cb) {
    $('dlgTitle').textContent = title;
    $('dlgBody').textContent = body;
    dlg.onclose = () => { if (dlg.returnValue === 'confirm') cb(); };
    dlg.showModal();
  }

  // Top-right Animated Sun / Moon Theme Toggle (OLED black + cream)
  const themeFab = $('themeFab');
  function applyTheme(isDark) {
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isDark ? '#000000' : '#F4F6F2');
  }
  let isDark = localStorage.getItem('zeniths_theme') !== 'light';
  applyTheme(isDark);
  themeFab.addEventListener('click', () => {
    isDark = !isDark;
    localStorage.setItem('zeniths_theme', isDark ? 'dark' : 'light');
    applyTheme(isDark);
  });

  // Sliding Tab Bar (4 tabs: Home, Monitor, Stats, Settings)
  const indicator = $('tabIndicator');
  const tabBtns = document.querySelectorAll('.tab-btn');
  const views = {
    home: $('view-home'),
    monitor: $('view-monitor'),
    stats: $('view-stats'),
    settings: $('view-settings')
  };

  function switchTab(name, idx) {
    indicator.style.transform = `translateX(${idx * 100}%)`;
    tabBtns.forEach((b) => {
      const on = b.dataset.tab === name;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    Object.entries(views).forEach(([k, el]) => {
      el.classList.toggle('active', k === name);
    });
    if (name === 'stats') renderStats();
  }
  tabBtns.forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab, Number(btn.dataset.idx))));

  // Home Roadside Assist Cards + Offline AI Helper + GPS
  let lastCoords = null;
  let activeMapQuery = '';
  const assistDialog = $('assistDialog');

  function openAssistGuide(data) {
    $('assistDlgTitle').textContent = data.title;
    $('assistDlgSteps').innerHTML = data.steps.map((s) => `<li>${s}</li>`).join('');
    activeMapQuery = data.mapQuery || 'service center near me';
    assistDialog.showModal();
  }

  function closeDialogAnimated(d) {
    if (!d || !d.open || d.classList.contains('is-closing')) return;
    d.classList.add('is-closing');
    setTimeout(() => {
      d.classList.remove('is-closing');
      d.close();
    }, 175);
  }

  $('assistCloseBtn').addEventListener('click', () => closeDialogAnimated(assistDialog));
  assistDialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeDialogAnimated(assistDialog);
  });
  assistDialog.addEventListener('click', (e) => {
    if (e.target === assistDialog) closeDialogAnimated(assistDialog);
  });
  $('assistMapBtn').addEventListener('click', () => {
    window.openMapSearch(activeMapQuery, lastCoords);
  });

  document.querySelectorAll('.assist-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const info = window.ROADSIDE_DATA[btn.dataset.issue];
      if (info) openAssistGuide(info);
    });
  });

  $('gpsBtn').addEventListener('click', () => {
    if (!navigator.geolocation) {
      toast('GPS unavailable');
      return;
    }
    $('gpsText').textContent = 'Locating…';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        lastCoords = { lat: pos.coords.latitude.toFixed(5), lng: pos.coords.longitude.toFixed(5) };
        const txt = `${lastCoords.lat}, ${lastCoords.lng}`;
        $('gpsText').textContent = `GPS: ${txt}`;
        navigator.clipboard?.writeText(txt).then(() => toast('GPS copied')).catch(() => toast('GPS ready'));
      },
      () => {
        $('gpsText').textContent = 'GPS permission denied';
        toast('Allow location');
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  });

  const fmt = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  function renderStats() {
    const sessions = SettingsStorage.getSessions();
    let time = 0, alerts = 0, eye = 0, head = 0;
    sessions.forEach((s) => {
      time += Number(s.durationSeconds) || 0;
      alerts += Number(s.alertCount) || 0;
      eye += Number(s.eyeAlertCount) || 0;
      head += Number(s.headAlertCount) || 0;
    });
    $('kpiTime').textContent = fmt(time);
    $('kpiAlerts').textContent = alerts;
    $('kpiEye').textContent = eye;
    $('kpiHead').textContent = head;

    const list = $('sessionsList');
    if (!sessions.length) {
      list.innerHTML = '<div class="row"><span class="row-sub">No sessions yet</span></div>';
      return;
    }
    list.innerHTML = sessions.slice(0, 15).map((s, i) => `
      <div class="row">
        <div>
          <div class="row-title">Session #${sessions.length - i}</div>
          <div class="row-sub">${s.startTime ? new Date(s.startTime).toLocaleDateString() : 'Recent'} · ${fmt(s.durationSeconds || 0)}</div>
        </div>
        <span class="row-val" style="color:${s.alertCount > 0 ? 'var(--alert)' : 'var(--primary)'};">${s.alertCount || 0}</span>
      </div>
    `).join('');
  }

  // Dynamic Speaker Icon (mute / low / mid / high)
  const volIcon = $('volIcon');
  const muteBtn = $('muteBtn');
  const volHud = $('volHud');
  const volHudFill = $('volHudFill');
  const volHudNum = $('volHudNum');

  function updateVolumeIcon(vol, enabled) {
    const base = '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>';
    if (!enabled || vol <= 0.01) {
      volIcon.innerHTML = base + '<line x1="22" y1="9" x2="16" y2="15"></line><line x1="16" y1="9" x2="22" y2="15"></line>';
      muteBtn.classList.remove('active');
    } else if (vol < 0.35) {
      volIcon.innerHTML = base + '<path d="M15 9.5a3.5 3.5 0 0 1 0 5"></path>';
      muteBtn.classList.add('active');
    } else if (vol < 0.72) {
      volIcon.innerHTML = base + '<path d="M15.5 8.5a5 5 0 0 1 0 7"></path>';
      muteBtn.classList.add('active');
    } else {
      volIcon.innerHTML = base + '<path d="M15.5 8.5a5 5 0 0 1 0 7"></path><path d="M19 5a9.5 9.5 0 0 1 0 14"></path>';
      muteBtn.classList.add('active');
    }
    const pct = Math.round((enabled ? vol : 0) * 100);
    volHudFill.style.height = `${pct}%`;
    volHudNum.textContent = `${pct}%`;
  }

  // Settings elements
  const dashSwitch = $('dashSwitch');
  const delaySlider = $('delaySlider');
  const delayVal = $('delayVal');
  const eyeSwitch = $('eyeSwitch');
  const headSwitch = $('headSwitch');
  const soundSwitch = $('soundSwitch');
  const vibSwitch = $('vibSwitch');
  const wakeSwitch = $('wakeSwitch');
  const fpsSelect = $('fpsSelect');
  const esp32Switch = $('esp32Switch');
  const esp32CamInput = $('esp32CamInput');
  const esp32CtrlInput = $('esp32CtrlInput');

  let currentVol = 0.85;

  function loadSettingsUI() {
    const s = SettingsStorage.getSettings();
    dashSwitch.checked = s.dashboardMode !== false;
    delaySlider.value = s.alertDuration;
    delayVal.textContent = Number(s.alertDuration).toFixed(1) + 's';
    eyeSwitch.checked = s.eyeDetectionEnabled !== false;
    headSwitch.checked = s.headDetectionEnabled !== false;
    soundSwitch.checked = s.soundEnabled !== false;
    currentVol = Number.isFinite(Number(s.soundVolume)) ? Number(s.soundVolume) : 0.85;
    vibSwitch.checked = s.vibrationEnabled !== false;
    wakeSwitch.checked = s.wakeLockEnabled !== false;
    fpsSelect.value = String(s.targetFps || 24);
    esp32Switch.checked = Boolean(s.esp32Enabled);
    esp32CamInput.value = s.esp32CamUrl || '';
    esp32CtrlInput.value = s.esp32ControlUrl || '';
    $('meshBtn').classList.toggle('active', s.meshOverlayEnabled !== false);
    updateVolumeIcon(currentVol, soundSwitch.checked);
  }

  function saveAll(showMsg = false) {
    SettingsStorage.saveSettings({
      dashboardMode: dashSwitch.checked,
      alertDuration: Number(delaySlider.value),
      eyeDetectionEnabled: eyeSwitch.checked,
      headDetectionEnabled: headSwitch.checked,
      soundEnabled: soundSwitch.checked,
      soundVolume: currentVol,
      vibrationEnabled: vibSwitch.checked,
      wakeLockEnabled: wakeSwitch.checked,
      targetFps: Number(fpsSelect.value) || 24,
      esp32Enabled: esp32Switch.checked,
      esp32CamUrl: esp32CamInput.value.trim(),
      esp32ControlUrl: esp32CtrlInput.value.trim()
    });
    engine.loadSettings();
    updateVolumeIcon(currentVol, soundSwitch.checked);
    if (showMsg) toast('Saved');
  }

  delaySlider.addEventListener('input', () => { delayVal.textContent = Number(delaySlider.value).toFixed(1) + 's'; });
  delaySlider.addEventListener('change', () => saveAll(true));
  [dashSwitch, eyeSwitch, headSwitch, soundSwitch, vibSwitch, wakeSwitch, fpsSelect, esp32Switch, esp32CamInput, esp32CtrlInput].forEach((el) => {
    el.addEventListener('change', () => saveAll(true));
  });

  $('clearStatsBtn').addEventListener('click', () => {
    confirmAction('Clear stats', 'Delete all recorded sessions?', () => {
      SettingsStorage.clearAllData();
      renderStats();
      toast('Cleared');
    });
  });

  $('resetSettingsBtn').addEventListener('click', () => {
    confirmAction('Reset settings', 'Restore defaults?', () => {
      SettingsStorage.resetSettings();
      loadSettingsUI();
      engine.loadSettings();
      toast('Reset done');
    });
  });

  // Detection Engine
  const vf = $('viewfinder');
  const vfEmpty = $('vfEmpty');
  const statusDot = $('statusDot');
  const statusText = $('statusText');
  const fpsPill = $('fpsPill');
  const earVal = $('earVal');
  const yawVal = $('yawVal');
  const timerLabel = $('timerLabel');
  const timerBar = $('timerBar');
  const alertToast = $('alertToast');
  const toggleRunBtn = $('toggleRunBtn');
  const runIcon = $('runIcon');
  const runLabel = $('runLabel');
  let running = false;

  const engine = new AlertAIDetectionEngine({
    videoElement: $('webcamVideo'),
    canvasElement: $('landmarkCanvas'),
    onStatusUpdate: (st) => {
      const s = SettingsStorage.getSettings();
      const target = Number.isFinite(Number(s.alertDuration)) ? Number(s.alertDuration) : 3;
      fpsPill.textContent = st.actualFps ? `${st.actualFps} FPS` : '-- FPS';
      if (st.cameraStatus === 'Connected') {
        vf.classList.add('is-live');
        vfEmpty.classList.add('hidden');
        statusDot.className = st.alertActive ? 'dot alert' : st.faceDetected ? 'dot live' : 'dot warn';
        statusText.textContent = st.alertActive ? 'Alert' : st.faceDetected ? 'Locked' : 'Away';
      } else {
        vf.classList.remove('is-live');
        vfEmpty.classList.remove('hidden');
        statusDot.className = 'dot';
        statusText.textContent = 'Standby';
      }
      earVal.textContent = st.earValue !== null ? st.earValue.toFixed(2) : '--';
      yawVal.textContent = st.headDirection === 'CENTER' ? 'CTR' : st.headDirection === 'LEFT' ? 'L' : st.headDirection === 'RIGHT' ? 'R' : '--';
      const elapsed = Math.max(st.eyeElapsed || 0, st.headElapsed || 0);
      const pct = target > 0 ? Math.min(100, (elapsed / target) * 100) : 0;
      timerLabel.textContent = `${elapsed.toFixed(1)}s`;
      timerBar.style.width = `${pct}%`;
      timerBar.className = 'vf-bar' + (pct >= 100 ? ' alert' : pct > 0 ? ' warn' : '');
    },
    onAlert: (ev) => {
      vf.classList.add('is-alert');
      alertToast.textContent = ev.reason;
      alertToast.classList.add('active');
    },
    onAlertClear: () => {
      vf.classList.remove('is-alert');
      alertToast.classList.remove('active');
    },
    onError: (err) => {
      toast(err.message || 'Camera error');
      setRunningUI(false);
    }
  });

  function setRunningUI(isOn) {
    running = isOn;
    toggleRunBtn.classList.toggle('running', isOn);
    runLabel.textContent = isOn ? 'Stop' : 'Start';
    runIcon.innerHTML = isOn
      ? '<rect x="5" y="5" width="14" height="14" rx="2"></rect>'
      : '<polygon points="6 4 20 12 6 20 6 4"></polygon>';
    if (!isOn) {
      vf.classList.remove('is-alert');
      alertToast.classList.remove('active');
    }
  }

  toggleRunBtn.addEventListener('click', async () => {
    if (running) { engine.stop(); setRunningUI(false); return; }
    toggleRunBtn.disabled = true;
    try { await engine.start(); setRunningUI(true); }
    catch { setRunningUI(false); }
    finally { toggleRunBtn.disabled = false; }
  });

  $('meshBtn').addEventListener('click', () => {
    const btn = $('meshBtn');
    const on = !btn.classList.contains('active');
    btn.classList.toggle('active', on);
    engine.setMeshOverlay(on);
    SettingsStorage.saveSettings({ meshOverlayEnabled: on });
    toast(on ? 'Mesh on' : 'Mesh off');
  });

  // Hold-and-slide volume gesture (tracks anywhere on screen until released)
  let sliding = false;
  let moved = false;
  let startY = 0;
  let startVol = 0.85;

  function onSlideMove(clientY) {
    const dy = startY - clientY;
    if (!moved && Math.abs(dy) > 6) moved = true;
    if (!moved && !sliding) return;
    if (!sliding) {
      sliding = true;
      volHud.classList.add('show');
    }
    const delta = dy / 140;
    currentVol = Math.max(0, Math.min(1, startVol + delta));
    soundSwitch.checked = currentVol > 0.01;
    engine.soundVolume = currentVol;
    engine.setSoundEnabled(soundSwitch.checked);
    updateVolumeIcon(currentVol, soundSwitch.checked);
  }

  function onSlideEnd() {
    window.removeEventListener('pointermove', handleWindowMove);
    window.removeEventListener('pointerup', onSlideEnd);
    window.removeEventListener('pointercancel', onSlideEnd);
    if (!moved) {
      sliding = false;
      volHud.classList.remove('show');
      const on = !soundSwitch.checked;
      soundSwitch.checked = on;
      if (on && currentVol < 0.05) currentVol = 0.5;
      engine.soundVolume = currentVol;
      engine.setSoundEnabled(on);
      saveAll(false);
      toast(on ? `Volume ${Math.round(currentVol * 100)}%` : 'Muted');
    } else {
      sliding = false;
      volHud.classList.remove('show');
      saveAll(false);
    }
  }

  function handleWindowMove(e) {
    e.preventDefault();
    onSlideMove(e.clientY);
  }

  muteBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    startY = e.clientY;
    startVol = currentVol;
    moved = false;
    sliding = true;
    volHud.classList.add('show');
    updateVolumeIcon(currentVol, currentVol > 0.01);
    window.addEventListener('pointermove', handleWindowMove, { passive: false });
    window.addEventListener('pointerup', onSlideEnd);
    window.addEventListener('pointercancel', onSlideEnd);
  });

  // Monitor Mood Presets (auto-tunes detection sensitivity & delay)
  const MOOD_PRESETS = {
    fresh:   { label: 'Fresh',   alertDuration: 3.5, eyeThreshold: 0.19, soundVolume: 0.80, dashboardMode: true },
    tired:   { label: 'Tired',   alertDuration: 1.5, eyeThreshold: 0.23, soundVolume: 1.00, dashboardMode: false },
    night:   { label: 'Night',   alertDuration: 2.0, eyeThreshold: 0.22, soundVolume: 0.95, dashboardMode: true },
    highway: { label: 'Highway', alertDuration: 2.5, eyeThreshold: 0.21, soundVolume: 1.00, dashboardMode: true }
  };
  document.querySelectorAll('.mood-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      const p = MOOD_PRESETS[pill.dataset.mood];
      if (!p) return;
      document.querySelectorAll('.mood-pill').forEach((b) => b.classList.toggle('active', b === pill));
      currentVol = p.soundVolume;
      SettingsStorage.saveSettings({
        alertDuration: p.alertDuration,
        eyeThreshold: p.eyeThreshold,
        soundVolume: p.soundVolume,
        dashboardMode: p.dashboardMode,
        soundEnabled: true
      });
      loadSettingsUI();
      engine.loadSettings();
      toast(`${p.label}: ${p.alertDuration}s alert`);
    });
  });

  // In-App GitHub Releases Update Checker (once per launch + manual button in Settings)
  const APP_VERSION = '27.0.13';
  const updDialog = $('updateDialog');
  const updNotes = $('updNotes');
  const updInfoBtn = $('updInfoBtn');
  const updCancelBtn = $('updCancelBtn');
  const updDownloadBtn = $('updDownloadBtn');

  function isNewerVersion(remote, local) {
    const a = String(remote || '').replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
    const b = String(local || '').replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if ((a[i] || 0) > (b[i] || 0)) return true;
      if ((a[i] || 0) < (b[i] || 0)) return false;
    }
    return false;
  }

  async function checkForUpdates(manual = false) {
    try {
      const res = await fetch('https://api.github.com/repos/divyansh9001/Zeniths-Ai/releases/latest', { cache: 'no-store' });
      if (!res.ok) throw new Error('Network');
      const data = await res.json();
      const latestTag = data.tag_name || '';
      if (isNewerVersion(latestTag, APP_VERSION)) {
        $('updVersionTag').textContent = `${APP_VERSION} → ${latestTag}`;
        updNotes.textContent = data.body || 'New version available on GitHub Releases.';
        updNotes.style.display = 'none';
        const apk = (data.assets || []).find((a) => a.name && a.name.endsWith('.apk'));
        updDownloadBtn.href = apk ? apk.browser_download_url : (data.html_url || updDownloadBtn.href);
        updDialog.showModal();
      } else if (manual) {
        toast(`Up to date (${APP_VERSION})`);
      }
    } catch {
      if (manual) toast('Unable to check updates');
    }
  }

  updInfoBtn.addEventListener('click', () => {
    updNotes.style.display = updNotes.style.display === 'none' ? 'block' : 'none';
  });
  updCancelBtn.addEventListener('click', () => closeDialogAnimated(updDialog));
  updDialog.addEventListener('click', (e) => { if (e.target === updDialog) closeDialogAnimated(updDialog); });
  $('checkUpdateBtn').addEventListener('click', () => {
    toast('Checking...');
    checkForUpdates(true);
  });

  // Auto-check once per launch
  checkForUpdates(false);

  loadSettingsUI();
  renderStats();
})();
