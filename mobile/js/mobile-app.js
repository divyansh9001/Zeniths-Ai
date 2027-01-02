(() => {
  const $ = (id) => document.getElementById(id);

  // Toast helper
  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  // Native <dialog> confirm
  const dlg = $('confirmDialog');
  function confirmAction(title, body, cb) {
    $('dlgTitle').textContent = title;
    $('dlgBody').textContent = body;
    dlg.onclose = () => { if (dlg.returnValue === 'confirm') cb(); };
    dlg.showModal();
  }

  // Sliding iOS Tab Bar
  const indicator = $('tabIndicator');
  const tabBtns = document.querySelectorAll('.tab-btn');
  const views = {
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

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab, Number(btn.dataset.idx)));
  });

  // Format seconds compactly
  const fmt = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Stats renderer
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
      list.innerHTML = '<div class="row"><span class="row-sub">No sessions recorded yet</span></div>';
      return;
    }
    list.innerHTML = sessions.slice(0, 15).map((s, i) => `
      <div class="row">
        <div>
          <div class="row-title">Session #${sessions.length - i}</div>
          <div class="row-sub">${s.startTime ? new Date(s.startTime).toLocaleDateString() : 'Recent'} · ${fmt(s.durationSeconds || 0)}</div>
        </div>
        <span class="row-val" style="color:${s.alertCount > 0 ? 'var(--alert)' : 'var(--primary)'};">${s.alertCount || 0} alerts</span>
      </div>
    `).join('');
  }

  // Theme (Dark / Light mode)
  const darkSwitch = $('darkSwitch');
  function applyTheme(isDark) {
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isDark ? '#0B1312' : '#F4F6F2');
  }
  const savedTheme = localStorage.getItem('zeniths_theme') === 'dark';
  darkSwitch.checked = savedTheme;
  applyTheme(savedTheme);
  darkSwitch.addEventListener('change', () => {
    const isDark = darkSwitch.checked;
    localStorage.setItem('zeniths_theme', isDark ? 'dark' : 'light');
    applyTheme(isDark);
  });

  // Settings binding (auto-save on change)
  const dashSwitch = $('dashSwitch');
  const delaySlider = $('delaySlider');
  const delayVal = $('delayVal');
  const eyeSwitch = $('eyeSwitch');
  const headSwitch = $('headSwitch');
  const soundSwitch = $('soundSwitch');
  const volSlider = $('volSlider');
  const volVal = $('volVal');
  const vibSwitch = $('vibSwitch');
  const wakeSwitch = $('wakeSwitch');
  const fpsSelect = $('fpsSelect');
  const esp32Switch = $('esp32Switch');
  const esp32CamInput = $('esp32CamInput');
  const esp32CtrlInput = $('esp32CtrlInput');

  function loadSettingsUI() {
    const s = SettingsStorage.getSettings();
    dashSwitch.checked = s.dashboardMode !== false;
    delaySlider.value = s.alertDuration;
    delayVal.textContent = Number(s.alertDuration).toFixed(1) + 's';
    eyeSwitch.checked = s.eyeDetectionEnabled !== false;
    headSwitch.checked = s.headDetectionEnabled !== false;
    soundSwitch.checked = s.soundEnabled !== false;
    volSlider.value = s.soundVolume;
    volVal.textContent = Math.round(s.soundVolume * 100) + '%';
    vibSwitch.checked = s.vibrationEnabled !== false;
    wakeSwitch.checked = s.wakeLockEnabled !== false;
    fpsSelect.value = String(s.targetFps || 24);
    esp32Switch.checked = Boolean(s.esp32Enabled);
    esp32CamInput.value = s.esp32CamUrl || '';
    esp32CtrlInput.value = s.esp32ControlUrl || '';
    $('meshBtn').classList.toggle('active', s.meshOverlayEnabled !== false);
    $('muteBtn').classList.toggle('active', s.soundEnabled !== false);
  }

  function saveAll(showMsg = false) {
    SettingsStorage.saveSettings({
      dashboardMode: dashSwitch.checked,
      alertDuration: Number(delaySlider.value),
      eyeDetectionEnabled: eyeSwitch.checked,
      headDetectionEnabled: headSwitch.checked,
      soundEnabled: soundSwitch.checked,
      soundVolume: Number(volSlider.value),
      vibrationEnabled: vibSwitch.checked,
      wakeLockEnabled: wakeSwitch.checked,
      targetFps: Number(fpsSelect.value) || 24,
      esp32Enabled: esp32Switch.checked,
      esp32CamUrl: esp32CamInput.value.trim(),
      esp32ControlUrl: esp32CtrlInput.value.trim()
    });
    engine.loadSettings();
    $('muteBtn').classList.toggle('active', soundSwitch.checked);
    if (showMsg) toast('Saved');
  }

  delaySlider.addEventListener('input', () => { delayVal.textContent = Number(delaySlider.value).toFixed(1) + 's'; });
  delaySlider.addEventListener('change', () => saveAll(true));
  volSlider.addEventListener('input', () => { volVal.textContent = Math.round(volSlider.value * 100) + '%'; });
  volSlider.addEventListener('change', () => saveAll(true));
  [dashSwitch, eyeSwitch, headSwitch, soundSwitch, vibSwitch, wakeSwitch, fpsSelect, esp32Switch, esp32CamInput, esp32CtrlInput].forEach((el) => {
    el.addEventListener('change', () => saveAll(true));
  });

  $('clearStatsBtn').addEventListener('click', () => {
    confirmAction('Clear Stats', 'Delete all locally recorded sessions and alerts?', () => {
      SettingsStorage.clearAllData();
      renderStats();
      toast('Stats cleared');
    });
  });

  $('resetSettingsBtn').addEventListener('click', () => {
    confirmAction('Reset Settings', 'Restore all detection and alert defaults?', () => {
      SettingsStorage.resetSettings();
      loadSettingsUI();
      engine.loadSettings();
      toast('Defaults restored');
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
      timerLabel.textContent = `Timer ${elapsed.toFixed(1)}s`;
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
    if (running) {
      engine.stop();
      setRunningUI(false);
      return;
    }
    toggleRunBtn.disabled = true;
    try {
      await engine.start();
      setRunningUI(true);
    } catch (e) {
      setRunningUI(false);
    } finally {
      toggleRunBtn.disabled = false;
    }
  });

  $('meshBtn').addEventListener('click', () => {
    const btn = $('meshBtn');
    const on = !btn.classList.contains('active');
    btn.classList.toggle('active', on);
    engine.setMeshOverlay(on);
    SettingsStorage.saveSettings({ meshOverlayEnabled: on });
    toast(on ? 'Mesh On' : 'Mesh Off');
  });

  $('muteBtn').addEventListener('click', () => {
    const on = !soundSwitch.checked;
    soundSwitch.checked = on;
    $('muteBtn').classList.toggle('active', on);
    engine.setSoundEnabled(on);
    SettingsStorage.saveSettings({ soundEnabled: on });
    toast(on ? 'Audio On' : 'Muted');
  });

  loadSettingsUI();
  renderStats();
})();
