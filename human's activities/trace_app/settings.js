(() => {
  'use strict';

  const STORAGE_KEY = 'trace_alert_settings';

  const PRESETS = {
    health: [
      {
        id: 'desk-student',
        title: 'Desk worker / Student',
        desc: 'Sitting in front of a screen or desk for long stretches',
        activity: 'SITTING',
        seconds: 8,
        advice: 'Stand up, stretch your lower back, and walk around for a couple of minutes.'
      },
      {
        id: 'back-standing',
        title: 'Back pain (prolonged standing)',
        desc: 'Standing too long triggers lower-back stiffness or discomfort',
        activity: 'STANDING',
        seconds: 8,
        advice: 'Shift posture, take a short seated rest, or walk gently to relieve spinal load.'
      },
      {
        id: 'joint-stairs',
        title: 'Knee / Mobility care',
        desc: 'Limit repeated stair climbing or descending strain',
        activity: 'STAIRS',
        seconds: 6,
        advice: 'Take a pause before climbing more stairs or switch to level walking.'
      }
    ],
    sports: [
      {
        id: 'sports-sedentary',
        title: 'Training day desk break',
        desc: 'Avoid staying seated too long between workout blocks',
        activity: 'SITTING',
        seconds: 10,
        advice: 'Keep blood flowing — stand up and do a quick mobility check.'
      },
      {
        id: 'sports-overrest',
        title: 'Excessive horizontal rest',
        desc: 'Alert if laying down exceeds recovery window',
        activity: 'LAYING',
        seconds: 12,
        advice: 'Recovery rest threshold reached — ease back into light movement.'
      },
      {
        id: 'sports-pacing',
        title: 'Endurance effort pacing check',
        desc: 'Hydration & cadence check during continuous movement',
        activity: 'ACTIVE',
        seconds: 15,
        advice: 'Sustained movement interval reached — check pace and hydrate.'
      }
    ]
  };

  const ACTIVITY_NAMES = {
    SITTING: 'Sitting',
    STANDING: 'Standing',
    LAYING: 'Laying / Rest',
    WALKING: 'Walking',
    STAIRS: 'Walking Upstairs / Downstairs',
    ACTIVE: 'Dynamic Movement (Walking + Stairs)'
  };

  const catHealthBtn = document.getElementById('cat-health');
  const catSportsBtn = document.getElementById('cat-sports');
  const situationsListEl = document.getElementById('situations-list');
  const alertsEnabledEl = document.getElementById('alerts-enabled');
  const thresholdSecEl = document.getElementById('threshold-sec');
  const targetActivityEl = document.getElementById('target-activity');
  const rulePreviewText = document.getElementById('rule-preview-text');
  const ruleAdviceText = document.getElementById('rule-advice-text');
  const saveBtn = document.getElementById('save-settings-btn');
  const saveStatusEl = document.getElementById('save-status');

  let state = {
    enabled: true,
    category: 'health',
    situationId: 'desk-student',
    situationTitle: 'Desk worker / Student',
    activity: 'SITTING',
    seconds: 8,
    advice: PRESETS.health[0].advice
  };

  function loadSaved() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.category && PRESETS[parsed.category]) {
          state = { ...state, ...parsed };
        }
      }
    } catch (_) {}
  }

  function persistState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function updatePreview() {
    const actName = ACTIVITY_NAMES[state.activity] || state.activity;
    if (!state.enabled) {
      rulePreviewText.textContent = 'Activity alerts are currently turned off.';
      ruleAdviceText.textContent = 'Enable alerts above to receive warnings when analyzing a CSV file.';
      return;
    }
    rulePreviewText.textContent = `Warn me after ${state.seconds}s of ${actName}`;
    ruleAdviceText.textContent = `Suggestion when triggered: ${state.advice}`;
  }

  function renderSituations() {
    const list = PRESETS[state.category] || PRESETS.health;
    catHealthBtn.classList.toggle('is-active', state.category === 'health');
    catSportsBtn.classList.toggle('is-active', state.category === 'sports');
    catHealthBtn.setAttribute('aria-selected', String(state.category === 'health'));
    catSportsBtn.setAttribute('aria-selected', String(state.category === 'sports'));

    situationsListEl.innerHTML = list
      .map((item) => {
        const selected = item.id === state.situationId;
        const actLabel = ACTIVITY_NAMES[item.activity] || item.activity;
        return `
        <button type="button" class="situation-card ${selected ? 'is-selected' : ''}" data-sit="${item.id}">
          <div class="sit-main">
            <strong>${item.title}</strong>
            <span>${item.desc}</span>
          </div>
          <span class="sit-pill">${item.seconds}s · ${actLabel}</span>
        </button>`;
      })
      .join('');

    situationsListEl.querySelectorAll('.situation-card').forEach((card) => {
      card.addEventListener('click', () => {
        const preset = list.find((p) => p.id === card.dataset.sit);
        if (!preset) return;
        // Auto-generate time (in seconds) and target activity upon selecting situation
        state.situationId = preset.id;
        state.situationTitle = preset.title;
        state.activity = preset.activity;
        state.seconds = preset.seconds;
        state.advice = preset.advice;

        thresholdSecEl.value = String(state.seconds);
        targetActivityEl.value = state.activity;
        saveStatusEl.textContent = '';
        renderSituations();
        updatePreview();
        persistState();
      });
    });
  }

  [catHealthBtn, catSportsBtn].forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.dataset.category;
      if (state.category === cat) return;
      const firstPreset = PRESETS[cat][0];
      state.category = cat;
      state.situationId = firstPreset.id;
      state.situationTitle = firstPreset.title;
      state.activity = firstPreset.activity;
      state.seconds = firstPreset.seconds;
      state.advice = firstPreset.advice;

      thresholdSecEl.value = String(state.seconds);
      targetActivityEl.value = state.activity;
      saveStatusEl.textContent = '';
      renderSituations();
      updatePreview();
      persistState();
    });
  });

  alertsEnabledEl.addEventListener('change', () => {
    state.enabled = alertsEnabledEl.checked;
    updatePreview();
    persistState();
  });

  thresholdSecEl.addEventListener('input', () => {
    const v = Math.max(1, Number(thresholdSecEl.value) || 1);
    state.seconds = v;
    updatePreview();
  });

  targetActivityEl.addEventListener('change', () => {
    state.activity = targetActivityEl.value;
    updatePreview();
  });

  saveBtn.addEventListener('click', () => {
    state.enabled = alertsEnabledEl.checked;
    state.seconds = Math.max(1, Number(thresholdSecEl.value) || 1);
    state.activity = targetActivityEl.value;
    persistState();
    saveStatusEl.textContent = 'Settings saved and active for CSV analysis.';
  });

  // Boot
  loadSaved();
  alertsEnabledEl.checked = Boolean(state.enabled);
  thresholdSecEl.value = String(state.seconds);
  targetActivityEl.value = state.activity;
  renderSituations();
  updatePreview();
  persistState();
})();
