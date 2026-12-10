(() => {
  'use strict';

  const API_BASE =
    window.location.protocol === 'file:' || (window.location.port && window.location.port !== '8050')
      ? 'http://127.0.0.1:8050'
      : '';

  const ACTIVITY_META = [
    { code: 'WALKING', label: 'Walking', color: '#3B82F6' },
    { code: 'WALKING_UPSTAIRS', label: 'Walking Upstairs', color: '#22C55E' },
    { code: 'WALKING_DOWNSTAIRS', label: 'Walking Downstairs', color: '#F97316' },
    { code: 'SITTING', label: 'Sitting', color: '#EF4444' },
    { code: 'STANDING', label: 'Standing', color: '#A855F7' },
    { code: 'LAYING', label: 'Laying', color: '#EAB308' }
  ];
  const UNLABELED_COLOR = '#9CA3AF';
  const ACTIVITY_COLOR = Object.fromEntries(ACTIVITY_META.map((a) => [a.code, a.color]));

  // DOM References
  const dropzone = document.getElementById('dropzone');
  const csvInput = document.getElementById('csv-input');
  const filePrimaryText = document.getElementById('file-primary-text');
  const fileSecondaryText = document.getElementById('file-secondary-text');
  const modelListEl = document.getElementById('model-list');
  const analyzeBtn = document.getElementById('analyze-btn');
  const analyzeBtnLabel = document.getElementById('analyze-btn-label');
  const perfBtn = document.getElementById('btn-model-perf');
  const errorBanner = document.getElementById('error-banner');
  const alertBanner = document.getElementById('activity-alert-banner');
  const alertBannerTitle = document.getElementById('alert-banner-title');
  const alertBannerMsg = document.getElementById('alert-banner-msg');
  const alertLiveMeter = document.getElementById('alert-live-meter');

  const emptyOverlay = document.getElementById('empty-overlay');
  const liveDot = document.getElementById('live-dot');
  const currentActivityLabel = document.getElementById('current-activity-label');
  const currentWindowLabel = document.getElementById('current-window-label');
  const currentRowConf = document.getElementById('current-row-conf');
  const currentTiltLabel = document.getElementById('current-tilt-label');

  const playPauseBtn = document.getElementById('play-pause-btn');
  const restartBtn = document.getElementById('restart-btn');
  const speedButtons = Array.from(document.querySelectorAll('.speed-btn'));
  const scrubber = document.getElementById('timeline-scrubber');
  const timeCurrentEl = document.getElementById('time-current');
  const timeTotalEl = document.getElementById('time-total');
  const segmentRibbonEl = document.getElementById('segment-ribbon');

  const kpiConfidenceEl = document.getElementById('kpi-confidence');
  const kpiConfidenceSubEl = document.getElementById('kpi-confidence-sub');
  const kpiModelEl = document.getElementById('kpi-model');
  const kpiModelTierEl = document.getElementById('kpi-model-tier');
  const kpiDurationEl = document.getElementById('kpi-duration');
  const kpiRowsEl = document.getElementById('kpi-rows');

  const dominantBadgeEl = document.getElementById('dominant-badge');
  const statsGridEl = document.getElementById('activity-stats-grid');
  const segmentsListEl = document.getElementById('segments-list');

  // Label Propagation 3D DOM
  const viz3dPanel = document.getElementById('viz3d-panel');
  const lpPhasePill = document.getElementById('lp-phase-pill');
  const viz3dEmpty = document.getElementById('viz3d-empty');
  const viz3dRestricted = document.getElementById('viz3d-restricted');
  const viz3dStage = document.getElementById('viz3d-stage');
  const lpPlotlyDiv = document.getElementById('lp-plotly-div');
  const lpPlayBtn = document.getElementById('lp-play-btn');
  const lpPauseBtn = document.getElementById('lp-pause-btn');
  const lpRestartBtn = document.getElementById('lp-restart-btn');
  const lpIterSlider = document.getElementById('lp-iter-slider');
  const lpStepLabel = document.getElementById('lp-step-label');
  const lpSpeedBtns = Array.from(document.querySelectorAll('.lp-speed-btn'));
  const lpFiltersEl = document.getElementById('lp-filters');
  const lpKCaption = document.getElementById('lp-k-caption');

  const lpProgressPct = document.getElementById('lp-progress-pct');
  const lpProgressFill = document.getElementById('lp-progress-fill');
  const lpInfoAlgo = document.getElementById('lp-info-algo');
  const lpInfoKernel = document.getElementById('lp-info-kernel');
  const lpInfoIter = document.getElementById('lp-info-iter');
  const lpInfoProp = document.getElementById('lp-info-prop');
  const lpInfoPending = document.getElementById('lp-info-pending');
  const lpInfoDom = document.getElementById('lp-info-dom');
  const lpInfoStatus = document.getElementById('lp-info-status');

  const lpSelIdEl = document.getElementById('lp-sel-id');
  const lpSelProbsEl = document.getElementById('lp-sel-probs');

  const lpConvBadge = document.getElementById('lp-conv-badge');
  const lpSummaryMeta = document.getElementById('lp-summary-meta');
  const lpSumTotal = document.getElementById('lp-sum-total');
  const lpSumInit = document.getElementById('lp-sum-init');
  const lpSumProp = document.getElementById('lp-sum-prop');
  const lpSumIters = document.getElementById('lp-sum-iters');
  const lpSumTime = document.getElementById('lp-sum-time');
  const lpFinalBars = document.getElementById('lp-final-bars');

  // Co-Training Execution DOM
  const cotrainPanel = document.getElementById('cotrain-panel');
  const ctAgreementPill = document.getElementById('ct-agreement-pill');
  const ctPlayBtn = document.getElementById('ct-play-btn');
  const ctPauseBtn = document.getElementById('ct-pause-btn');
  const ctRestartBtn = document.getElementById('ct-restart-btn');
  const ctWindowSlider = document.getElementById('ct-window-slider');
  const ctWindowReadout = document.getElementById('ct-window-readout');
  const ctSpeedBtns = Array.from(document.querySelectorAll('.ct-speed-btn'));
  const ctV1Feats = document.getElementById('ct-v1-feats');
  const ctV2Feats = document.getElementById('ct-v2-feats');
  const ctV1Vote = document.getElementById('ct-v1-vote');
  const ctV2Vote = document.getElementById('ct-v2-vote');
  const ctV1Bars = document.getElementById('ct-v1-bars');
  const ctV2Bars = document.getElementById('ct-v2-bars');
  const ctConsensusBadge = document.getElementById('ct-consensus-badge');
  const ctFinalLabel = document.getElementById('ct-final-label');
  const ctFinalConf = document.getElementById('ct-final-conf');
  const ctFinalBars = document.getElementById('ct-final-bars');
  const ctThresholdNote = document.getElementById('ct-threshold-note');
  const ctMeanConfs = document.getElementById('ct-mean-confs');
  const ctPlotlyDiv = document.getElementById('ct-plotly-div');

  // Avatar SVG Elements
  const avatarRoot = document.getElementById('avatar-root');
  const torsoEl = document.getElementById('torso');
  const neckEl = document.getElementById('neck');
  const headEl = document.getElementById('head');
  const armFrontEl = document.getElementById('arm-front');
  const armBackEl = document.getElementById('arm-back');
  const legFrontEl = document.getElementById('leg-front');
  const legBackEl = document.getElementById('leg-back');
  const waistPhoneEl = document.getElementById('waist-phone');
  const poseStairsEl = document.getElementById('pose-stairs');
  const stairsPathEl = document.getElementById('stairs-path');
  const stairsArrowEl = document.getElementById('stairs-arrow');
  const poseChairEl = document.getElementById('pose-chair');
  const poseMatEl = document.getElementById('pose-mat');

  // State
  let selectedFile = null;
  let selectedModelName = 'CoTraining (Time+Freq)';
  let analysisResult = null;
  let isPlaying = false;
  let playbackSpeed = 1;
  let currentIndex = 0;
  let lastFrameTs = 0;
  let elapsedAccum = 0;
  let avatarPhase = 0;

  // Label Propagation 3D Animation State
  const LP_GRAPH_STEPS = 5;
  let lpData = null;
  let lpStep = 0;
  let lpTimer = null;
  let lpSpeed = 1;
  let lpPlaying = false;
  let lpSelectedNodeId = null;
  let lpVisibleClasses = new Set([...ACTIVITY_META.map((a) => a.code), 'UNLABELED']);
  let lpTraceGroups = { labeled: [], unlabeledTrain: [], uploaded: [] };
  let lpCameraCleanup = null;
  let lpInteracting = false;
  let lpHighlightedKey = undefined;
  let lpHoverFrame = 0;
  let lpHoverPending = null;

  // Co-Training State
  let ctData = null;
  let ctIndex = 0;
  let ctTimer = null;
  let ctSpeed = 1;
  let ctPlaying = false;

  function showError(msg) {
    if (!msg) {
      errorBanner.hidden = true;
      errorBanner.textContent = '';
      return;
    }
    errorBanner.textContent = msg;
    errorBanner.hidden = false;
  }

  function updateAnalyzeReadyState() {
    analyzeBtn.disabled = !(selectedFile && selectedModelName);
  }

  function renderEmptyStatsGrid() {
    statsGridEl.innerHTML = ACTIVITY_META.map(
      (act) => `
      <div class="stat-tile" data-code="${act.code}">
        <div class="stat-top">
          <span class="stat-name">${act.label}</span>
          <span class="stat-swatch" style="background:${act.color}"></span>
        </div>
        <div class="stat-secs">--</div>
        <div class="stat-bar-track">
          <div class="stat-bar-fill" style="width:0%; background:${act.color}"></div>
        </div>
        <div class="stat-pct">--%</div>
      </div>`
    ).join('');
  }

  function renderModelList(models) {
    if (!models.length) {
      modelListEl.innerHTML = '<div class="model-loading">No models available.</div>';
      return;
    }

    const defaultModel = models.find((m) => m.is_default) || models[0];
    selectedModelName = defaultModel.name;

    modelListEl.innerHTML = models
      .map((mdl) => {
        const isSelected = mdl.name === selectedModelName;
        const accPct = (mdl.test_accuracy * 100).toFixed(1);
        return `
        <label class="model-card ${isSelected ? 'is-selected' : ''}" data-model="${mdl.name}">
          <input
            type="radio"
            name="ssl-model"
            class="model-radio"
            value="${mdl.name}"
            ${isSelected ? 'checked' : ''}
          />
          <div class="model-left">
            <span class="model-dot" aria-hidden="true"></span>
            <div class="model-info">
              <span class="model-name">${mdl.name}</span>
              <span class="model-sub">${accPct}% test accuracy</span>
            </div>
          </div>
          <span class="tier-badge ${mdl.tier_code}">${mdl.tier_label}</span>
        </label>`;
      })
      .join('');

    modelListEl.querySelectorAll('.model-card').forEach((card) => {
      card.addEventListener('click', () => {
        selectedModelName = card.dataset.model;
        modelListEl.querySelectorAll('.model-card').forEach((c) => {
          const active = c.dataset.model === selectedModelName;
          c.classList.toggle('is-selected', active);
          const radio = c.querySelector('input[type="radio"]');
          if (radio) radio.checked = active;
        });
        try {
          localStorage.setItem('trace_selected_model', selectedModelName);
        } catch (_) { }
        updateAnalyzeReadyState();
      });
    });
  }

  async function loadModels() {
    try {
      const resp = await fetch(`${API_BASE}/api/models`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      renderModelList(data.models || []);
      updateAnalyzeReadyState();
    } catch (err) {
      modelListEl.innerHTML =
        '<div class="model-loading">Unable to reach Trace backend server.</div>';
      showError(`Connection error: ${err.message}`);
    }
  }

  function handleSelectedFile(file) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      showError('Please choose a valid .csv sensor file.');
      return;
    }
    showError('');
    selectedFile = file;
    dropzone.classList.add('has-file');
    filePrimaryText.textContent = file.name;
    fileSecondaryText.textContent = `${(file.size / 1024).toFixed(1)} KB`;
    updateAnalyzeReadyState();
  }

  csvInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleSelectedFile(e.target.files[0]);
    }
  });

  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      csvInput.click();
    }
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.add('is-dragover');
    });
  });

  ['dragleave', 'drop'].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.remove('is-dragover');
    });
  });

  dropzone.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) handleSelectedFile(file);
  });

  function renderAvatarPose(rowItem, phase) {
    if (!rowItem) return;
    const code = rowItem.activity_code;
    const angles = rowItem.angles || { x: 0, y: 0, z: 0 };
    const tiltDeg = Math.max(-28, Math.min(28, angles.x * 35));

    const isStairs = code === 'WALKING_UPSTAIRS' || code === 'WALKING_DOWNSTAIRS';
    poseStairsEl.setAttribute('opacity', isStairs ? '1' : '0');
    poseChairEl.setAttribute('opacity', code === 'SITTING' ? '1' : '0');
    poseMatEl.setAttribute('opacity', code === 'LAYING' ? '1' : '0');

    if (code === 'WALKING_UPSTAIRS') {
      stairsPathEl.setAttribute(
        'points',
        '116,238 162,238 162,216 208,216 208,194 254,194 254,172 302,172'
      );
      stairsArrowEl.setAttribute('d', 'M322 192 L322 156 M314 164 L322 156 L330 164');
    } else if (code === 'WALKING_DOWNSTAIRS') {
      stairsPathEl.setAttribute(
        'points',
        '116,172 162,172 162,194 208,194 208,216 254,216 254,238 302,238'
      );
      stairsArrowEl.setAttribute('d', 'M322 156 L322 192 M314 184 L322 192 L330 184');
    }

    let rootX = 220;
    let rootY = 152;
    let rootRot = 0;

    if (code === 'STANDING') {
      const sway = Math.sin(phase * 1.4) * 1.1;
      rootY = 152 + sway * 0.35;
      rootRot = tiltDeg * 0.3;
      torsoEl.setAttribute('x1', '0');
      torsoEl.setAttribute('y1', '5');
      torsoEl.setAttribute('x2', '1');
      torsoEl.setAttribute('y2', '-40');
      neckEl.setAttribute('x1', '1');
      neckEl.setAttribute('y1', '-40');
      neckEl.setAttribute('x2', '2');
      neckEl.setAttribute('y2', '-49');
      headEl.setAttribute('cx', '3');
      headEl.setAttribute('cy', '-62');
      armFrontEl.setAttribute('d', 'M 1,-34 L 7,-13 L 10,8');
      armBackEl.setAttribute('d', 'M 0,-34 L -5,-13 L -7,8');
      legFrontEl.setAttribute('d', 'M 0,4 L 4,44 L 6,84 L 16,85');
      legBackEl.setAttribute('d', 'M 0,4 L -5,44 L -6,84 L 3,85');
      waistPhoneEl.setAttribute('transform', `translate(9, -2) rotate(${tiltDeg.toFixed(1)})`);
    } else if (code === 'SITTING') {
      const breath = Math.sin(phase * 1.2) * 1.0;
      rootX = 204;
      rootY = 168 + breath * 0.3;
      rootRot = tiltDeg * 0.25;
      torsoEl.setAttribute('x1', '-5');
      torsoEl.setAttribute('y1', '8');
      torsoEl.setAttribute('x2', '-2');
      torsoEl.setAttribute('y2', '-38');
      neckEl.setAttribute('x1', '-2');
      neckEl.setAttribute('y1', '-38');
      neckEl.setAttribute('x2', '0');
      neckEl.setAttribute('y2', '-47');
      headEl.setAttribute('cx', '2');
      headEl.setAttribute('cy', '-59');
      armFrontEl.setAttribute('d', 'M -2,-30 L 8,-10 L 26,4');
      armBackEl.setAttribute('d', 'M -3,-30 L 5,-10 L 20,5');
      legFrontEl.setAttribute('d', 'M -5,8 L 33,10 L 35,68 L 45,69');
      legBackEl.setAttribute('d', 'M -5,8 L 27,13 L 29,68 L 39,69');
      waistPhoneEl.setAttribute('transform', `translate(4, 3) rotate(${(-18 + tiltDeg * 0.4).toFixed(1)})`);
    } else if (code === 'LAYING') {
      const breath = Math.sin(phase * 1.1) * 1.0;
      rootX = 216;
      rootY = 216 - breath * 0.35;
      rootRot = 0;
      torsoEl.setAttribute('x1', '-16');
      torsoEl.setAttribute('y1', '0');
      torsoEl.setAttribute('x2', '-64');
      torsoEl.setAttribute('y2', '-2');
      neckEl.setAttribute('x1', '-64');
      neckEl.setAttribute('y1', '-2');
      neckEl.setAttribute('x2', '-72');
      neckEl.setAttribute('y2', '-3');
      headEl.setAttribute('cx', '-84');
      headEl.setAttribute('cy', '-4');
      armFrontEl.setAttribute('d', 'M -56,0 L -38,6 L -18,6');
      armBackEl.setAttribute('d', 'M -56,-3 L -38,-7 L -20,-6');
      legFrontEl.setAttribute('d', 'M -16,0 L 32,2 L 82,2 L 84,-8');
      legBackEl.setAttribute('d', 'M -16,-2 L 30,-4 L 78,-4 L 80,-12');
      waistPhoneEl.setAttribute('transform', 'translate(-22, -6) rotate(90)');
    } else if (code === 'WALKING') {
      const stride = Math.sin(phase * 5.2);
      const lift = Math.abs(Math.cos(phase * 5.2));
      rootY = 152 - lift * 4.2;
      rootRot = 4 + tiltDeg * 0.25;
      torsoEl.setAttribute('x1', '0');
      torsoEl.setAttribute('y1', '5');
      torsoEl.setAttribute('x2', '4');
      torsoEl.setAttribute('y2', '-40');
      neckEl.setAttribute('x1', '4');
      neckEl.setAttribute('y1', '-40');
      neckEl.setAttribute('x2', '6');
      neckEl.setAttribute('y2', '-49');
      headEl.setAttribute('cx', '8');
      headEl.setAttribute('cy', '-61');

      const fFootX = stride * 25;
      const bFootX = -stride * 25;
      const fKneeX = stride * 13 + 7;
      const bKneeX = -stride * 13 + 5;
      legFrontEl.setAttribute('d', `M 0,4 L ${fKneeX.toFixed(1)},44 L ${fFootX.toFixed(1)},84 L ${(fFootX + 10).toFixed(1)},85`);
      legBackEl.setAttribute('d', `M 0,4 L ${bKneeX.toFixed(1)},44 L ${bFootX.toFixed(1)},84 L ${(bFootX + 10).toFixed(1)},85`);

      armFrontEl.setAttribute('d', `M 3,-33 L ${(-stride * 10 + 3).toFixed(1)},-12 L ${(-stride * 22).toFixed(1)},8`);
      armBackEl.setAttribute('d', `M 3,-33 L ${(stride * 10 + 3).toFixed(1)},-12 L ${(stride * 22).toFixed(1)},8`);
      waistPhoneEl.setAttribute('transform', `translate(9, -2) rotate(${(8 + tiltDeg * 0.35).toFixed(1)})`);
    } else if (code === 'WALKING_UPSTAIRS') {
      const stride = Math.sin(phase * 5.4);
      const climbBob = Math.abs(Math.sin(phase * 5.4)) * 5.5;
      rootX = 210;
      rootY = 136 - climbBob;
      rootRot = 8;
      torsoEl.setAttribute('x1', '0');
      torsoEl.setAttribute('y1', '5');
      torsoEl.setAttribute('x2', '6');
      torsoEl.setAttribute('y2', '-38');
      neckEl.setAttribute('x1', '6');
      neckEl.setAttribute('y1', '-38');
      neckEl.setAttribute('x2', '8');
      neckEl.setAttribute('y2', '-47');
      headEl.setAttribute('cx', '11');
      headEl.setAttribute('cy', '-59');

      const fKneeX = 16 + stride * 12;
      const fFootX = 22 + stride * 14;
      const fFootY = 68 - Math.max(0, stride) * 16;
      const bKneeX = 6 - stride * 12;
      const bFootX = -10 - stride * 14;
      const bFootY = 78 - Math.max(0, -stride) * 14;

      legFrontEl.setAttribute('d', `M 0,4 L ${fKneeX.toFixed(1)},36 L ${fFootX.toFixed(1)},${fFootY.toFixed(1)} L ${(fFootX + 9).toFixed(1)},${fFootY.toFixed(1)}`);
      legBackEl.setAttribute('d', `M 0,4 L ${bKneeX.toFixed(1)},42 L ${bFootX.toFixed(1)},${bFootY.toFixed(1)} L ${(bFootX + 9).toFixed(1)},${bFootY.toFixed(1)}`);

      armFrontEl.setAttribute('d', `M 5,-31 L ${(5 - stride * 8).toFixed(1)},-12 L ${(6 - stride * 17).toFixed(1)},6`);
      armBackEl.setAttribute('d', `M 5,-31 L ${(5 + stride * 8).toFixed(1)},-12 L ${(6 + stride * 17).toFixed(1)},6`);
      waistPhoneEl.setAttribute('transform', `translate(9, -2) rotate(${(12 + tiltDeg * 0.3).toFixed(1)})`);
    } else if (code === 'WALKING_DOWNSTAIRS') {
      const stride = Math.sin(phase * 5.4);
      const dropBob = Math.abs(Math.sin(phase * 5.4)) * 4.5;
      rootX = 210;
      rootY = 140 + dropBob;
      rootRot = -3;
      torsoEl.setAttribute('x1', '0');
      torsoEl.setAttribute('y1', '5');
      torsoEl.setAttribute('x2', '2');
      torsoEl.setAttribute('y2', '-40');
      neckEl.setAttribute('x1', '2');
      neckEl.setAttribute('y1', '-40');
      neckEl.setAttribute('x2', '3');
      neckEl.setAttribute('y2', '-49');
      headEl.setAttribute('cx', '5');
      headEl.setAttribute('cy', '-61');

      const fKneeX = 14 + stride * 10;
      const fFootX = 24 + stride * 12;
      const fFootY = 82 + Math.max(0, stride) * 10;
      const bKneeX = 2 - stride * 10;
      const bFootX = -8 - stride * 12;
      const bFootY = 72 + Math.max(0, -stride) * 10;

      legFrontEl.setAttribute('d', `M 0,4 L ${fKneeX.toFixed(1)},42 L ${fFootX.toFixed(1)},${fFootY.toFixed(1)} L ${(fFootX + 9).toFixed(1)},${fFootY.toFixed(1)}`);
      legBackEl.setAttribute('d', `M 0,4 L ${bKneeX.toFixed(1)},36 L ${bFootX.toFixed(1)},${bFootY.toFixed(1)} L ${(bFootX + 9).toFixed(1)},${bFootY.toFixed(1)}`);

      armFrontEl.setAttribute('d', `M 2,-32 L ${(2 - stride * 7).toFixed(1)},-12 L ${(2 - stride * 14).toFixed(1)},8`);
      armBackEl.setAttribute('d', `M 2,-32 L ${(2 + stride * 7).toFixed(1)},-12 L ${(2 + stride * 14).toFixed(1)},8`);
      waistPhoneEl.setAttribute('transform', `translate(8, -2) rotate(${tiltDeg.toFixed(1)})`);
    }

    avatarRoot.setAttribute('transform', `translate(${rootX.toFixed(1)}, ${rootY.toFixed(1)}) rotate(${rootRot.toFixed(1)})`);
  }

  function updateRowUI(index) {
    if (!analysisResult || !analysisResult.timeline.length) return;
    const clamped = Math.max(0, Math.min(index, analysisResult.timeline.length - 1));
    currentIndex = clamped;
    const rowItem = analysisResult.timeline[clamped];

    currentActivityLabel.textContent = rowItem.activity_label;
    currentWindowLabel.textContent = `${rowItem.row} / ${analysisResult.total_rows}`;
    currentRowConf.textContent = `${(rowItem.confidence * 100).toFixed(1)}%`;
    const tiltDegrees = Math.round(rowItem.angles.x * 57.3);
    currentTiltLabel.textContent = `${tiltDegrees}°`;

    scrubber.value = String(clamped);
    timeCurrentEl.textContent = `${rowItem.t.toFixed(1)}s`;

    statsGridEl.querySelectorAll('.stat-tile').forEach((tile) => {
      tile.classList.toggle('is-active', tile.dataset.code === rowItem.activity_code);
    });

    segmentsListEl.querySelectorAll('.segment-chip').forEach((chip) => {
      const start = Number(chip.dataset.startRow);
      const end = Number(chip.dataset.endRow);
      chip.classList.toggle('is-current', clamped >= start && clamped <= end);
    });

    renderAvatarPose(rowItem, avatarPhase);
    updateLiveAlertMeter(clamped);
    if (ctData && !ctPlaying) {
      renderCoTrainStep(clamped);
    }
  }

  function stopPlayback() {
    isPlaying = false;
    playPauseBtn.textContent = 'Play';
    liveDot.classList.remove('is-playing');
    if (analysisResult) liveDot.classList.add('is-ready');
  }

  function startPlayback() {
    if (!analysisResult || !analysisResult.timeline.length) return;
    if (currentIndex >= analysisResult.timeline.length - 1) {
      currentIndex = 0;
    }
    isPlaying = true;
    playPauseBtn.textContent = 'Pause';
    liveDot.classList.remove('is-ready');
    liveDot.classList.add('is-playing');
    lastFrameTs = performance.now();
  }

  function animationLoop(ts) {
    if (lastFrameTs === 0) lastFrameTs = ts;
    const dt = Math.min(0.1, (ts - lastFrameTs) / 1000);
    lastFrameTs = ts;

    if (analysisResult && analysisResult.timeline.length) {
      if (isPlaying) {
        avatarPhase += dt * Math.min(2.5, 1 + (playbackSpeed - 1) * 0.15);
        elapsedAccum += dt * playbackSpeed;
        const stepSec = analysisResult.window_step_sec || 1.28;
        while (elapsedAccum >= stepSec) {
          elapsedAccum -= stepSec;
          if (currentIndex < analysisResult.timeline.length - 1) {
            currentIndex += 1;
          } else {
            stopPlayback();
            elapsedAccum = 0;
            break;
          }
        }
        updateRowUI(currentIndex);
      } else {
        avatarPhase += dt * 0.6;
        renderAvatarPose(analysisResult.timeline[currentIndex], avatarPhase);
      }
    }

    window.requestAnimationFrame(animationLoop);
  }

  function renderAnalysisResult(data) {
    analysisResult = data;
    emptyOverlay.hidden = true;
    liveDot.classList.add('is-ready');

    playPauseBtn.disabled = false;
    restartBtn.disabled = false;
    scrubber.disabled = false;
    scrubber.min = '0';
    scrubber.max = String(Math.max(0, data.timeline.length - 1));
    scrubber.value = '0';
    speedButtons.forEach((b) => {
      b.disabled = false;
    });

    timeTotalEl.textContent = `${data.total_duration_sec.toFixed(1)}s`;
    timeCurrentEl.textContent = '0.0s';

    kpiConfidenceEl.textContent = `${(data.overall_confidence * 100).toFixed(1)}%`;
    kpiConfidenceSubEl.textContent = `${(data.min_confidence * 100).toFixed(1)}% – ${(data.max_confidence * 100).toFixed(1)}% range`;
    kpiModelEl.textContent = data.model?.name || selectedModelName;
    kpiModelTierEl.textContent = data.model?.tier_label || 'Selected model';
    kpiDurationEl.textContent = `${data.total_duration_sec.toFixed(1)}s`;
    kpiRowsEl.textContent = `${data.total_rows} windows`;

    const sortedStats = [...data.activity_stats].sort((a, b) => b.seconds - a.seconds);
    const dominant = sortedStats[0];
    dominantBadgeEl.textContent =
      dominant && dominant.seconds > 0
        ? `Most frequent: ${dominant.label} (${dominant.seconds.toFixed(1)}s)`
        : 'Most frequent: --';

    const byCode = Object.fromEntries(data.activity_stats.map((s) => [s.code, s]));
    statsGridEl.innerHTML = ACTIVITY_META.map((meta) => {
      const stat = byCode[meta.code] || { seconds: 0, pct: 0, count: 0 };
      return `
      <div class="stat-tile" data-code="${meta.code}">
        <div class="stat-top">
          <span class="stat-name">${meta.label}</span>
          <span class="stat-swatch" style="background:${meta.color}"></span>
        </div>
        <div class="stat-secs">${stat.seconds.toFixed(1)}s</div>
        <div class="stat-bar-track">
          <div class="stat-bar-fill" style="width:${stat.pct}%; background:${meta.color}"></div>
        </div>
        <div class="stat-pct">${stat.pct.toFixed(1)}%</div>
      </div>`;
    }).join('');

    segmentRibbonEl.innerHTML = (data.segments || [])
      .map((seg) => {
        const widthPct = data.total_rows > 0 ? (seg.row_count / data.total_rows) * 100 : 0;
        const bg = ACTIVITY_COLOR[seg.activity_code] || '#15181E';
        return `<div class="ribbon-slice" style="width:${widthPct.toFixed(2)}%; background:${bg}" title="${seg.activity_label}: ${seg.duration_sec.toFixed(1)}s"></div>`;
      })
      .join('');

    segmentsListEl.innerHTML = (data.segments || [])
      .map(
        (seg) => `
      <button type="button" class="segment-chip" data-start-row="${seg.start_row}" data-end-row="${seg.end_row}">
        <span class="stat-swatch" style="background:${ACTIVITY_COLOR[seg.activity_code] || '#15181E'}"></span>
        <span>${seg.activity_label}</span>
        <span class="segment-chip-dur">${seg.duration_sec.toFixed(1)}s</span>
      </button>`
      )
      .join('');

    segmentsListEl.querySelectorAll('.segment-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        elapsedAccum = 0;
        updateRowUI(Number(chip.dataset.startRow));
      });
    });

    currentIndex = 0;
    elapsedAccum = 0;
    evaluateCsvAlert(data);
    setup3DState(data.trace_3d);
    setupCoTrainState(data.cotraining_trace);
    updateRowUI(0);
    startPlayback();
  }

  function stopCoTrainAnimation() {
    ctPlaying = false;
    if (ctTimer) {
      window.clearTimeout(ctTimer);
      ctTimer = null;
    }
    if (ctPlayBtn) ctPlayBtn.disabled = false;
    if (ctPauseBtn) ctPauseBtn.disabled = true;
  }

  function buildSmoothBars(containerEl) {
    if (!containerEl) return;
    containerEl.innerHTML = ACTIVITY_META.map(
      (act) => `
      <div class="ct-prob-row" data-act="${act.code}">
        <span>${act.label.replace('Walking ', '')}</span>
        <div class="ct-prob-track">
          <div class="ct-prob-fill" style="width:0%; background:${act.color}"></div>
        </div>
        <span class="ct-prob-val">0%</span>
      </div>`
    ).join('');
  }

  function updateSmoothBars(containerEl, probsArr) {
    if (!containerEl || !probsArr) return;
    const rows = containerEl.querySelectorAll('.ct-prob-row');
    rows.forEach((row, idx) => {
      const pct = Math.round((probsArr[idx] || 0) * 1000) / 10;
      const fill = row.querySelector('.ct-prob-fill');
      const val = row.querySelector('.ct-prob-val');
      if (fill) fill.style.width = `${pct.toFixed(1)}%`;
      if (val) val.textContent = `${pct.toFixed(0)}%`;
    });
  }

  function renderCoTrainStep(idx) {
    if (!ctData || !ctData.windows || !ctData.windows.length) return;
    const maxIdx = ctData.windows.length - 1;
    ctIndex = Math.max(0, Math.min(idx, maxIdx));
    const w = ctData.windows[ctIndex];

    if (ctWindowSlider) ctWindowSlider.value = String(ctIndex);
    if (ctWindowReadout) ctWindowReadout.textContent = `W${w.row} / ${ctData.total_rows}`;

    ctV1Vote.textContent = `${w.time_label} · ${(w.time_conf * 100).toFixed(1)}%`;
    ctV2Vote.textContent = `${w.freq_label} · ${(w.freq_conf * 100).toFixed(1)}%`;
    updateSmoothBars(ctV1Bars, w.time_probs);
    updateSmoothBars(ctV2Bars, w.freq_probs);

    ctConsensusBadge.textContent = w.agreed ? 'Views agreed' : 'Confidence resolved';
    ctConsensusBadge.classList.toggle('is-agreed', w.agreed);
    ctConsensusBadge.classList.toggle('is-resolved', !w.agreed);

    ctFinalLabel.textContent = w.final_label;
    ctFinalConf.textContent = `${(w.final_conf * 100).toFixed(1)}% fused confidence (${w.t.toFixed(1)}s)`;
    updateSmoothBars(ctFinalBars, w.final_probs);

    const thrPct = Math.round((ctData.threshold || 0.75) * 100);
    ctThresholdNote.textContent = w.above_threshold
      ? `At least one view exceeded ${thrPct}% pseudo-label confidence threshold.`
      : `Both views below ${thrPct}% pseudo-label cutoff — fused softly via averaging.`;

    if (ctPlotlyDiv && typeof window.Plotly !== 'undefined') {
      window.Plotly.restyle(
        ctPlotlyDiv,
        {
          x: [[+(w.time_conf * 100).toFixed(1)]],
          y: [[+(w.freq_conf * 100).toFixed(1)]],
          text: [[`Active W${w.row}: ${w.final_label}`]]
        },
        [1]
      );
    }
  }

  function scheduleNextCtTick() {
    if (!ctPlaying || !ctData) return;
    if (ctIndex >= ctData.windows.length - 1) {
      stopCoTrainAnimation();
      return;
    }
    const delayMs = Math.max(120, Math.round(520 / ctSpeed));
    ctTimer = window.setTimeout(() => {
      if (!ctPlaying) return;
      renderCoTrainStep(ctIndex + 1);
      scheduleNextCtTick();
    }, delayMs);
  }

  function startCoTrainAnimation() {
    if (!ctData || !ctData.windows.length) return;
    if (ctIndex >= ctData.windows.length - 1) renderCoTrainStep(0);
    ctPlaying = true;
    if (ctPlayBtn) ctPlayBtn.disabled = true;
    if (ctPauseBtn) ctPauseBtn.disabled = false;
    scheduleNextCtTick();
  }

  function setupCoTrainState(trace) {
    stopCoTrainAnimation();
    ctData = null;

    if (!cotrainPanel) return;
    if (!trace || !trace.eligible) {
      cotrainPanel.hidden = true;
      return;
    }

    ctData = trace;
    cotrainPanel.hidden = false;
    ctAgreementPill.textContent = `Views agreed: ${trace.agreed_count}/${trace.total_rows} (${trace.agreement_pct.toFixed(1)}%)`;
    ctV1Feats.textContent = `${trace.view1_features} time features`;
    ctV2Feats.textContent = `${trace.view2_features} freq features`;
    ctMeanConfs.textContent = `Mean Time ${(trace.mean_time_conf * 100).toFixed(1)}% · Mean Freq ${(trace.mean_freq_conf * 100).toFixed(1)}%`;

    buildSmoothBars(ctV1Bars);
    buildSmoothBars(ctFinalBars);
    buildSmoothBars(ctV2Bars);

    if (ctWindowSlider) {
      ctWindowSlider.min = '0';
      ctWindowSlider.max = String(Math.max(0, trace.windows.length - 1));
      ctWindowSlider.value = '0';
    }

    if (ctPlotlyDiv && typeof window.Plotly !== 'undefined') {
      const wins = trace.windows;
      const thrPct = Math.round((trace.threshold || 0.75) * 100);
      const traceAll = {
        type: 'scatter',
        mode: 'markers+lines',
        name: 'Window trajectory',
        x: wins.map((w) => +(w.time_conf * 100).toFixed(1)),
        y: wins.map((w) => +(w.freq_conf * 100).toFixed(1)),
        customdata: wins.map((_, i) => i),
        text: wins.map((w) => `W${w.row} (${w.t.toFixed(1)}s)<br>Time: ${w.time_label} (${(w.time_conf * 100).toFixed(0)}%)<br>Freq: ${w.freq_label} (${(w.freq_conf * 100).toFixed(0)}%)`),
        hoverinfo: 'text',
        line: { color: 'rgba(21, 24, 30, 0.2)', width: 1.5 },
        marker: {
          size: 9,
          color: wins.map((w) => ACTIVITY_COLOR[w.final_code] || '#15181E'),
          line: { width: 1.2, color: '#FFFFFF' }
        }
      };
      const traceActive = {
        type: 'scatter',
        mode: 'markers',
        name: 'Active window',
        x: [+(wins[0].time_conf * 100).toFixed(1)],
        y: [+(wins[0].freq_conf * 100).toFixed(1)],
        text: [`Active W${wins[0].row}: ${wins[0].final_label}`],
        hoverinfo: 'text',
        marker: {
          size: 16,
          color: 'rgba(201, 74, 41, 0.22)',
          line: { width: 2.5, color: '#C94A29' }
        }
      };
      const layout = {
        margin: { l: 48, r: 16, t: 12, b: 42 },
        paper_bgcolor: 'rgba(0,0,0,0)',
        plot_bgcolor: '#FFFFFF',
        font: { family: 'Plus Jakarta Sans, sans-serif', color: '#15181E', size: 11 },
        showlegend: false,
        xaxis: { title: 'Time view confidence (%)', range: [20, 104], gridcolor: '#ECE7DC' },
        yaxis: { title: 'Frequency view confidence (%)', range: [20, 104], gridcolor: '#ECE7DC' },
        shapes: [
          { type: 'line', x0: 20, y0: 20, x1: 100, y1: 100, line: { color: '#D2CCC0', width: 1.2, dash: 'dot' } },
          { type: 'line', x0: thrPct, y0: 20, x1: thrPct, y1: 104, line: { color: 'rgba(27, 94, 87, 0.35)', width: 1.2, dash: 'dash' } },
          { type: 'line', x0: 20, y0: thrPct, x1: 104, y1: thrPct, line: { color: 'rgba(27, 94, 87, 0.35)', width: 1.2, dash: 'dash' } }
        ]
      };
      window.Plotly.newPlot(ctPlotlyDiv, [traceAll, traceActive], layout, { responsive: true, displaylogo: false });
      ctPlotlyDiv.on('plotly_click', (ev) => {
        const pt = ev?.points?.[0];
        if (pt && typeof pt.customdata === 'number') {
          stopCoTrainAnimation();
          renderCoTrainStep(pt.customdata);
        }
      });
    }

    renderCoTrainStep(0);
    startCoTrainAnimation();
  }

  function matchesTargetActivity(rowCode, target) {
    if (target === 'STAIRS') {
      return rowCode === 'WALKING_UPSTAIRS' || rowCode === 'WALKING_DOWNSTAIRS';
    }
    if (target === 'ACTIVE') {
      return rowCode === 'WALKING' || rowCode === 'WALKING_UPSTAIRS' || rowCode === 'WALKING_DOWNSTAIRS';
    }
    return rowCode === target;
  }

  function loadAlertSettings() {
    try {
      const raw = localStorage.getItem('trace_alert_settings');
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return null;
  }

  function evaluateCsvAlert(data) {
    if (!alertBanner) return;
    const cfg = loadAlertSettings();
    if (!cfg || !cfg.enabled) {
      alertBanner.hidden = true;
      return;
    }

    const step = data.window_step_sec || 1.28;
    const timeline = data.timeline || [];
    let totalSec = 0;
    let curStreak = 0;
    let maxStreak = 0;

    timeline.forEach((row) => {
      if (matchesTargetActivity(row.activity_code, cfg.activity)) {
        totalSec += step;
        curStreak += step;
        if (curStreak > maxStreak) maxStreak = curStreak;
      } else {
        curStreak = 0;
      }
    });

    const threshold = Number(cfg.seconds) || 8;
    const triggered = totalSec >= threshold || maxStreak >= threshold;
    const actLabels = {
      SITTING: 'sitting',
      STANDING: 'standing',
      LAYING: 'laying down',
      WALKING: 'walking',
      STAIRS: 'climbing stairs',
      ACTIVE: 'moving dynamically'
    };
    const actText = actLabels[cfg.activity] || cfg.activity.toLowerCase();

    alertBanner.hidden = false;
    alertBanner.classList.toggle('is-warning', triggered);
    alertBanner.classList.toggle('is-ok', !triggered);

    if (triggered) {
      alertBannerTitle.textContent = `Alert · ${cfg.situationTitle || 'Activity limit reached'}`;
      alertBannerMsg.textContent =
        `Observed ${totalSec.toFixed(1)}s of ${actText} (longest continuous bout: ${maxStreak.toFixed(1)}s), reaching your ${threshold}s threshold. ${cfg.advice || ''}`;
    } else {
      alertBannerTitle.textContent = `Within limit · ${cfg.situationTitle || 'Active monitoring'}`;
      alertBannerMsg.textContent =
        `Observed ${totalSec.toFixed(1)}s of ${actText} across this CSV (threshold: ${threshold}s).`;
    }
  }

  function updateLiveAlertMeter(index) {
    if (!alertLiveMeter || !analysisResult) return;
    const cfg = loadAlertSettings();
    if (!cfg || !cfg.enabled) return;

    const step = analysisResult.window_step_sec || 1.28;
    let accum = 0;
    const timeline = analysisResult.timeline || [];
    for (let i = 0; i <= index && i < timeline.length; i += 1) {
      if (matchesTargetActivity(timeline[i].activity_code, cfg.activity)) {
        accum += step;
      }
    }
    const threshold = Number(cfg.seconds) || 8;
    alertLiveMeter.textContent =
      accum >= threshold
        ? `Triggered at ${accum.toFixed(1)}s / ${threshold}s`
        : `Elapsed: ${accum.toFixed(1)}s / ${threshold}s`;
  }

  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16)
    ];
  }

  function mixHexRgba(hexA, hexB, t, alpha) {
    const [r1, g1, b1] = hexToRgb(hexA);
    const [r2, g2, b2] = hexToRgb(hexB);
    const k = Math.max(0, Math.min(1, t));
    const r = Math.round(r1 + (r2 - r1) * k);
    const g = Math.round(g1 + (g2 - g1) * k);
    const b = Math.round(b1 + (b2 - b1) * k);
    return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
  }

  function stopLpAnimation() {
    lpPlaying = false;
    if (lpTimer) {
      window.clearTimeout(lpTimer);
      lpTimer = null;
    }
    if (lpPlayBtn) lpPlayBtn.disabled = false;
    if (lpPauseBtn) lpPauseBtn.disabled = true;
  }

  function buildEdgeCoords(edgesSlice, nodes) {
    const ex = [];
    const ey = [];
    const ez = [];
    edgesSlice.forEach(([u, v]) => {
      const a = nodes[u];
      const b = nodes[v];
      if (!a || !b) return;
      ex.push(a.x, b.x, null);
      ey.push(a.y, b.y, null);
      ez.push(a.z, b.z, null);
    });
    return { x: ex, y: ey, z: ez };
  }

  function getLpMaxStep() {
    if (!lpData) return 0;
    return 1 + LP_GRAPH_STEPS + (lpData.iterations.length - 1);
  }

  function getIterStateForStep(step) {
    if (!lpData) return null;
    const graphEnd = 1 + LP_GRAPH_STEPS;
    const iterIdx = step <= graphEnd ? 0 : Math.min(lpData.iterations.length - 1, step - graphEnd);
    return lpData.iterations[iterIdx];
  }

  function updateInspector(nid, iterState) {
    if (!lpData || nid == null || !lpData.nodes[nid]) {
      lpSelIdEl.textContent = 'Click or hover a point in 3D to inspect probabilities';
      lpSelProbsEl.innerHTML = '';
      return;
    }
    const n = lpData.nodes[nid];
    let code = 'UNLABELED';
    let label = 'Unlabeled';
    let probs = [0, 0, 0, 0, 0, 0];

    if (lpStep === 0) {
      label = 'Unlabeled (initial dataset view)';
    } else if (n.is_labeled) {
      code = n.initial_code;
      label = `${n.initial_label} (Pseudo-labeled seed)`;
      const idx = ACTIVITY_META.findIndex((a) => a.code === code);
      if (idx >= 0) probs[idx] = 1;
    } else if (iterState) {
      const st = iterState.node_states[nid];
      code = st.code;
      label = st.code === 'UNLABELED' ? 'Unlabeled' : `${st.label} (${(st.conf * 100).toFixed(1)}%)`;
      probs = st.probs || probs;
    }

    lpSelIdEl.textContent = `${n.label_tag} · ${label}`;
    lpSelProbsEl.innerHTML = ACTIVITY_META.map((act, idx) => {
      const pct = Math.round((probs[idx] || 0) * 1000) / 10;
      return `
      <div class="lp-prob-row">
        <span>${act.label}</span>
        <div class="lp-prob-track"><div class="lp-prob-fill" style="width:${pct}%; background:${act.color}"></div></div>
        <span>${pct.toFixed(0)}%</span>
      </div>`;
    }).join('');
  }

  function updateHighlightEdges(nid, force) {
    if (!lpData || !lpPlotlyDiv || typeof window.Plotly === 'undefined') return;
    const key = nid == null || lpStep < 2 ? null : nid;
    if (!force && lpHighlightedKey === key) return;
    lpHighlightedKey = key;
    if (key == null) {
      window.Plotly.restyle(lpPlotlyDiv, { x: [[]], y: [[]], z: [[]] }, [1]);
      return;
    }
    const incident = lpData.edges.filter(([u, v]) => u === key || v === key);
    const coords = buildEdgeCoords(incident, lpData.nodes);
    window.Plotly.restyle(lpPlotlyDiv, { x: [coords.x], y: [coords.y], z: [coords.z] }, [1]);
  }

  function scheduleLpHover(nid) {
    lpHoverPending = nid;
    if (lpHoverFrame) return;
    lpHoverFrame = window.requestAnimationFrame(() => {
      lpHoverFrame = 0;
      const id = lpHoverPending;
      updateHighlightEdges(id, false);
      updateInspector(id, getIterStateForStep(lpStep));
    });
  }

  function renderLpStep(stepIdx) {
    if (!lpData || !lpPlotlyDiv || typeof window.Plotly === 'undefined') return;

    const nodes = lpData.nodes;
    const edges = lpData.edges;
    const maxStep = getLpMaxStep();
    lpStep = Math.max(0, Math.min(stepIdx, maxStep));
    if (lpIterSlider) lpIterSlider.value = String(lpStep);

    const graphEnd = 1 + LP_GRAPH_STEPS;
    const edgeRatio =
      lpStep < 2 ? 0 : lpStep <= graphEnd ? (lpStep - 1) / LP_GRAPH_STEPS : 1;
    const visibleEdgeCount = Math.round(edges.length * edgeRatio);
    const edgeCoords = buildEdgeCoords(edges.slice(0, visibleEdgeCount), nodes);

    const iterState = getIterStateForStep(lpStep);
    const isConverged = lpStep === maxStep;

    const getVisualState = (nid) => {
      const n = nodes[nid];
      // Step 0: All observations are gray (no labels shown yet)
      if (lpStep === 0) {
        return {
          code: 'UNLABELED',
          label: 'Unlabeled (initial)',
          color: 'rgba(156, 163, 175, 0.72)',
          visible: lpVisibleClasses.has('UNLABELED')
        };
      }
      // Step 1+: Pseudo-labeled seeds stay fixed in their vivid activity colors
      if (n.is_labeled) {
        const col = ACTIVITY_COLOR[n.initial_code] || UNLABELED_COLOR;
        return {
          code: n.initial_code,
          label: `${n.initial_label} (Seed)`,
          color: mixHexRgba(col, col, 1, 0.96),
          visible: lpVisibleClasses.has(n.initial_code)
        };
      }
      const st = iterState.node_states[nid];
      if (!st || st.code === 'UNLABELED') {
        return {
          code: 'UNLABELED',
          label: 'Unlabeled',
          color: 'rgba(156, 163, 175, 0.72)',
          visible: lpVisibleClasses.has('UNLABELED')
        };
      }
      const targetCol = ACTIVITY_COLOR[st.code] || UNLABELED_COLOR;
      const conf = isConverged ? 1.0 : st.conf;
      const sat = isConverged ? 1.0 : Math.min(1, 0.25 + conf * 0.75);
      const alpha = isConverged ? 0.96 : 0.48 + conf * 0.48;
      return {
        code: st.code,
        label: `${st.label} (${(st.conf * 100).toFixed(1)}%)`,
        color: mixHexRgba(UNLABELED_COLOR, targetCol, sat, alpha),
        visible: lpVisibleClasses.has(st.code)
      };
    };

    const makeGroupArrays = (idList, baseSize) => {
      const colors = [];
      const sizes = [];
      const texts = [];
      idList.forEach((nid) => {
        const n = nodes[nid];
        const vs = getVisualState(nid);
        colors.push(vs.color);
        sizes.push(vs.visible ? (nid === lpSelectedNodeId ? baseSize + 3.5 : baseSize) : 0.1);
        texts.push(
          `${n.label_tag}<br>Status: ${vs.label}<br>PCA (${n.x.toFixed(2)}, ${n.y.toFixed(2)}, ${n.z.toFixed(2)})`
        );
      });
      return { colors, sizes, texts };
    };

    const gLbl = makeGroupArrays(lpTraceGroups.labeled, 7);
    const gUnl = makeGroupArrays(lpTraceGroups.unlabeledTrain, 5.5);
    const gUpl = makeGroupArrays(lpTraceGroups.uploaded, 8);

    lpHighlightedKey = undefined;
    window.Plotly.restyle(lpPlotlyDiv, { x: [edgeCoords.x], y: [edgeCoords.y], z: [edgeCoords.z] }, [0]);
    window.Plotly.restyle(
      lpPlotlyDiv,
      {
        'marker.color': [gLbl.colors, gUnl.colors, gUpl.colors],
        'marker.size': [gLbl.sizes, gUnl.sizes, gUpl.sizes],
        text: [gLbl.texts, gUnl.texts, gUpl.texts]
      },
      [2, 3, 4]
    );
    updateHighlightEdges(lpSelectedNodeId, true);

    // Update Side Panel & Controls
    let phaseLabel = 'Initial observations (all gray)';
    let pct = 0;
    if (lpStep === 1) {
      phaseLabel = 'Pseudo-labeled seeds shown';
      pct = 8;
    } else if (lpStep >= 2 && lpStep <= graphEnd) {
      phaseLabel = `Building KNN graph (${visibleEdgeCount}/${edges.length} edges)`;
      pct = 12 + Math.round(((lpStep - 1) / LP_GRAPH_STEPS) * 20);
    } else if (isConverged) {
      phaseLabel = 'Converged';
      pct = 100;
    } else if (lpStep > graphEnd) {
      phaseLabel = `Propagating · Iteration ${iterState.iter}`;
      const propFrac = iterState.iter / Math.max(1, lpData.iterations_count);
      pct = 32 + Math.round(propFrac * 68);
    }

    if (lpStepLabel) lpStepLabel.textContent = `Step ${lpStep} / ${maxStep}`;
    if (lpPhasePill) lpPhasePill.textContent = phaseLabel;
    if (lpProgressPct) lpProgressPct.textContent = `${pct}%`;
    if (lpProgressFill) lpProgressFill.style.width = `${pct}%`;

    lpInfoIter.textContent = `${iterState.iter} / ${lpData.iterations_count}`;
    lpInfoProp.textContent = lpStep === 0 ? '0' : `${iterState.propagated_count} / ${lpData.unlabeled_count}`;
    lpInfoPending.textContent =
      lpStep === 0 ? String(lpData.total_observations) : String(iterState.still_processing ?? 0);
    lpInfoDom.textContent = lpStep === 0 ? '--' : (iterState.dominant_label || '--');
    lpInfoStatus.textContent = phaseLabel;

    // Update Convergence & Final Distribution Bars
    const counts = Object.fromEntries(ACTIVITY_META.map((a) => [a.code, 0]));
    nodes.forEach((_, nid) => {
      const vs = getVisualState(nid);
      if (vs.code in counts) counts[vs.code] += 1;
    });
    const maxCnt = Math.max(1, ...Object.values(counts));

    lpConvBadge.textContent = isConverged ? 'Converged' : 'In progress';
    lpConvBadge.classList.toggle('is-done', isConverged);
    lpSummaryMeta.textContent = isConverged
      ? `All ${lpData.unlabeled_count} unlabeled observations classified across ${lpData.iterations_count} iterations in ${lpData.execution_time_ms.toFixed(2)} ms.`
      : `${phaseLabel} — step through iterations or press Play to observe convergence.`;

    lpSumTotal.textContent = String(lpData.total_observations);
    lpSumInit.textContent = String(lpData.labeled_count);
    lpSumProp.textContent = String(lpStep === 0 ? 0 : iterState.propagated_count);
    lpSumIters.textContent = `${iterState.iter} / ${lpData.iterations_count}`;
    lpSumTime.textContent = `${lpData.execution_time_ms.toFixed(2)} ms`;

    lpFinalBars.innerHTML = ACTIVITY_META.map((act) => {
      const cnt = counts[act.code] || 0;
      const w = (cnt / maxCnt) * 100;
      return `
      <div class="lp-dist-item">
        <div class="lp-dist-top"><span>${act.label}</span><strong>${cnt}</strong></div>
        <div class="lp-prob-track"><div class="lp-prob-fill" style="width:${w.toFixed(1)}%; background:${act.color}"></div></div>
      </div>`;
    }).join('');

    updateInspector(lpSelectedNodeId, iterState);
  }

  function renderActivityFilters() {
    if (!lpFiltersEl) return;
    const filterItems = [
      ...ACTIVITY_META,
      { code: 'UNLABELED', label: 'Unlabeled', color: UNLABELED_COLOR }
    ];
    lpFiltersEl.innerHTML = filterItems
      .map(
        (item) => `
      <button type="button" class="lp-filter-chip ${lpVisibleClasses.has(item.code) ? '' : 'is-off'}" data-filter="${item.code}">
        <span class="stat-swatch" style="background:${item.color}"></span>
        <span>${item.label}</span>
      </button>`
      )
      .join('');

    lpFiltersEl.querySelectorAll('.lp-filter-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.dataset.filter;
        if (lpVisibleClasses.has(code)) lpVisibleClasses.delete(code);
        else lpVisibleClasses.add(code);
        btn.classList.toggle('is-off', !lpVisibleClasses.has(code));
        renderLpStep(lpStep);
      });
    });
  }

  function scheduleNextLpTick() {
    if (!lpPlaying || !lpData) return;
    if (lpStep >= getLpMaxStep()) {
      stopLpAnimation();
      return;
    }
    const baseMs = lpStep < 2 ? 750 : lpStep <= 1 + LP_GRAPH_STEPS ? 380 : 620;
    const delayMs = Math.max(120, Math.round(baseMs / lpSpeed));
    lpTimer = window.setTimeout(() => {
      if (!lpPlaying) return;
      renderLpStep(lpStep + 1);
      scheduleNextLpTick();
    }, delayMs);
  }

  function startLpAnimation() {
    if (!lpData) return;
    if (lpStep >= getLpMaxStep()) renderLpStep(0);
    lpPlaying = true;
    if (lpPlayBtn) lpPlayBtn.disabled = true;
    if (lpPauseBtn) lpPauseBtn.disabled = false;
    scheduleNextLpTick();
  }

  function releaseLpCameraControls() {
    if (lpCameraCleanup) {
      lpCameraCleanup();
      lpCameraCleanup = null;
    }
    lpInteracting = false;
    if (lpHoverFrame) {
      window.cancelAnimationFrame(lpHoverFrame);
      lpHoverFrame = 0;
    }
  }

  function readLpCameraDistance(camera) {
    const eye = camera.eye;
    const center = camera.center;
    if (eye && center && eye.length >= 3 && center.length >= 3) {
      const dist = Math.hypot(eye[0] - center[0], eye[1] - center[1], eye[2] - center[2]);
      if (dist > 1e-4) return dist;
    }
    const fallback = Number(camera.distance);
    return fallback > 1e-4 ? fallback : 2.2;
  }

  function commitLpCamera(scene) {
    if (!scene || typeof scene.getCamera !== 'function' || !lpPlotlyDiv) return;
    let data;
    try {
      data = scene.getCamera();
    } catch (_) {
      return;
    }
    const fullCam = lpPlotlyDiv._fullLayout && lpPlotlyDiv._fullLayout.scene && lpPlotlyDiv._fullLayout.scene.camera;
    if (fullCam) {
      fullCam.eye = data.eye;
      fullCam.center = data.center;
      fullCam.up = data.up;
    }
    if (lpPlotlyDiv.layout && lpPlotlyDiv.layout.scene) {
      lpPlotlyDiv.layout.scene.camera = Object.assign({}, lpPlotlyDiv.layout.scene.camera || {}, {
        eye: data.eye,
        center: data.center,
        up: data.up,
        projection: data.projection
      });
    }
  }

  function bindLpCameraControls() {
    releaseLpCameraControls();
    const gd = lpPlotlyDiv;
    const scene = gd && gd._fullLayout && gd._fullLayout.scene && gd._fullLayout.scene._scene;
    const camera = scene && scene.camera;
    if (!camera) return;

    camera.rotateSpeed = 1.7;
    camera.translateSpeed = 1.65;

    const wheelElement = camera.element || scene.container;
    if (wheelElement && camera.wheelListener) {
      wheelElement.removeEventListener('wheel', camera.wheelListener, false);
      wheelElement.removeEventListener('wheel', camera.wheelListener, true);
    }

    gd.style.touchAction = 'none';
    gd.style.overscrollBehavior = 'contain';
    gd.style.cursor = 'grab';

    let zoomTarget = null;
    let zoomCurrent = null;
    let zoomRaf = 0;

    const stopZoom = () => {
      if (zoomRaf) {
        window.cancelAnimationFrame(zoomRaf);
        zoomRaf = 0;
      }
    };

    const tickZoom = () => {
      zoomRaf = 0;
      if (zoomTarget == null || !scene.camera) return;
      if (zoomCurrent == null) zoomCurrent = readLpCameraDistance(camera);
      const next = zoomCurrent + (zoomTarget - zoomCurrent) * 0.62;
      zoomCurrent = Math.abs(next - zoomTarget) < 0.004 ? zoomTarget : next;
      camera.distance = zoomCurrent;
      if (scene.glplot && typeof scene.glplot.redraw === 'function') scene.glplot.redraw();
      if (zoomCurrent !== zoomTarget) {
        zoomRaf = window.requestAnimationFrame(tickZoom);
        return;
      }
      commitLpCamera(scene);
      zoomTarget = null;
      zoomCurrent = null;
    };

    const onWheel = (event) => {
      if (camera.keyBindingMode === false) return;
      event.preventDefault();
      event.stopPropagation();
      let dy = event.deltaY;
      if (event.deltaMode === 1) dy *= 16;
      else if (event.deltaMode === 2) dy *= 480;
      if (!dy) return;
      if (Math.abs(dy) > 480) dy = Math.sign(dy) * 480;
      const base = zoomTarget == null ? readLpCameraDistance(camera) : zoomTarget;
      const limits = camera.distanceLimits || [0.12, 40];
      const minD = Math.max(0.12, Number(limits[0]) || 0.12);
      const maxD = Math.min(40, Number(limits[1]) || 40);
      zoomTarget = Math.min(maxD, Math.max(minD, base * Math.exp(dy / 340)));
      if (!zoomRaf) zoomRaf = window.requestAnimationFrame(tickZoom);
    };

    const onPointerDown = (event) => {
      if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
      if (event.target && event.target.closest && event.target.closest('.modebar')) return;
      lpInteracting = true;
      gd.style.cursor = 'grabbing';
    };

    const onPointerUp = () => {
      if (!lpInteracting) return;
      lpInteracting = false;
      gd.style.cursor = 'grab';
      commitLpCamera(scene);
    };

    gd.addEventListener('wheel', onWheel, { passive: false, capture: true });
    gd.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    lpCameraCleanup = () => {
      stopZoom();
      gd.removeEventListener('wheel', onWheel, { capture: true });
      gd.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      gd.style.cursor = '';
    };
  }

  function setup3DState(trace3d) {
    stopLpAnimation();
    releaseLpCameraControls();
    lpData = null;
    lpSelectedNodeId = null;
    lpHighlightedKey = undefined;

    if (!trace3d || !trace3d.eligible) {
      if (viz3dPanel) viz3dPanel.classList.remove('is-dark-active');
      viz3dEmpty.hidden = Boolean(trace3d);
      viz3dStage.hidden = true;
      if (lpPhasePill) lpPhasePill.hidden = true;
      if (trace3d && trace3d.eligible === false) {
        viz3dRestricted.hidden = false;
        viz3dRestricted.textContent =
          `3D Label Propagation visualization is enabled only when LabelPropagation is selected and the CSV has fewer than ${trace3d.max_rows_exclusive || 20} samples (current: ${trace3d.model_name}, ${trace3d.total_rows} samples).`;
      } else {
        viz3dRestricted.hidden = true;
      }
      return;
    }

    if (typeof window.Plotly === 'undefined') {
      if (viz3dPanel) viz3dPanel.classList.remove('is-dark-active');
      viz3dEmpty.hidden = true;
      viz3dStage.hidden = true;
      viz3dRestricted.hidden = false;
      viz3dRestricted.textContent = 'Plotly.js failed to load. Check internet connection and refresh.';
      return;
    }

    lpData = trace3d;
    lpVisibleClasses = new Set([...ACTIVITY_META.map((a) => a.code), 'UNLABELED']);
    if (viz3dPanel) viz3dPanel.classList.add('is-dark-active');
    viz3dEmpty.hidden = true;
    viz3dRestricted.hidden = true;
    viz3dStage.hidden = false;
    if (lpPhasePill) lpPhasePill.hidden = false;

    if (lpKCaption) lpKCaption.textContent = String(trace3d.k ?? 5);
    lpInfoAlgo.textContent = trace3d.algorithm_name || 'Label Propagation';
    lpInfoKernel.textContent = `${trace3d.kernel || 'KNN'} · K=${trace3d.k ?? 5}`;
    if (lpIterSlider) {
      lpIterSlider.min = '0';
      lpIterSlider.max = String(getLpMaxStep());
      lpIterSlider.value = '0';
    }

    renderActivityFilters();

    const nodes = trace3d.nodes;
    lpTraceGroups = { labeled: [], unlabeledTrain: [], uploaded: [] };
    nodes.forEach((n, idx) => {
      if (n.is_uploaded) lpTraceGroups.uploaded.push(idx);
      else if (n.is_labeled) lpTraceGroups.labeled.push(idx);
      else lpTraceGroups.unlabeledTrain.push(idx);
    });

    const buildScatterTrace = (idList, name, symbol, size, borderCol) => ({
      type: 'scatter3d',
      mode: 'markers',
      name,
      x: idList.map((i) => nodes[i].x),
      y: idList.map((i) => nodes[i].y),
      z: idList.map((i) => nodes[i].z),
      customdata: idList,
      text: idList.map((i) => nodes[i].label_tag),
      hoverinfo: 'text',
      marker: {
        size,
        symbol,
        color: idList.map(() => 'rgba(156, 163, 175, 0.72)'),
        line: { width: 1.2, color: borderCol }
      }
    });

    const traceEdges = {
      type: 'scatter3d',
      mode: 'lines',
      name: `KNN edges (K=${trace3d.k})`,
      x: [],
      y: [],
      z: [],
      line: { width: 1.6, color: 'rgba(210, 139, 190, 0.48)' },
      hoverinfo: 'skip'
    };

    const traceSelectedEdges = {
      type: 'scatter3d',
      mode: 'lines',
      name: 'Selected connections',
      x: [],
      y: [],
      z: [],
      line: { width: 3.6, color: '#22D3EE' },
      hoverinfo: 'skip',
      showlegend: false
    };

    const layout = {
      margin: { l: 0, r: 0, t: 8, b: 0 },
      paper_bgcolor: '#0B1120',
      plot_bgcolor: '#0B1120',
      font: { color: '#CBD5E1', family: 'Plus Jakarta Sans, sans-serif' },
      showlegend: true,
      legend: { orientation: 'h', y: 1.02, font: { size: 11, color: '#CBD5E1' } },
      scene: {
        uirevision: 'lp-camera',
        dragmode: 'orbit',
        bgcolor: '#0B1120',
        xaxis: { title: 'PCA 1', gridcolor: '#1E293B', zerolinecolor: '#334155', backgroundcolor: '#0F172A', showbackground: true, color: '#94A3B8' },
        yaxis: { title: 'PCA 2', gridcolor: '#1E293B', zerolinecolor: '#334155', backgroundcolor: '#0F172A', showbackground: true, color: '#94A3B8' },
        zaxis: { title: 'PCA 3', gridcolor: '#1E293B', zerolinecolor: '#334155', backgroundcolor: '#0F172A', showbackground: true, color: '#94A3B8' }
      }
    };

    window.Plotly.newPlot(
      lpPlotlyDiv,
      [
        traceEdges,
        traceSelectedEdges,
        buildScatterTrace(lpTraceGroups.labeled, 'Pseudo-labeled seeds', 'diamond', 7, '#0F172A'),
        buildScatterTrace(lpTraceGroups.unlabeledTrain, 'Unlabeled pool', 'circle', 5.5, '#0F172A'),
        buildScatterTrace(lpTraceGroups.uploaded, 'Uploaded CSV (<20)', 'diamond-open', 8, '#22D3EE')
      ],
      layout,
      { responsive: true, displaylogo: false, scrollZoom: true }
    );

    lpPlotlyDiv.on('plotly_click', (ev) => {
      const pt = ev?.points?.[0];
      if (pt && typeof pt.customdata === 'number') {
        lpSelectedNodeId = pt.customdata;
        renderLpStep(lpStep);
      }
    });

    lpPlotlyDiv.on('plotly_hover', (ev) => {
      if (lpInteracting) return;
      const pt = ev?.points?.[0];
      if (pt && typeof pt.customdata === 'number') {
        lpSelectedNodeId = pt.customdata;
        scheduleLpHover(lpSelectedNodeId);
      }
    });

    bindLpCameraControls();
    renderLpStep(0);
    startLpAnimation();
  }

  analyzeBtn.addEventListener('click', async () => {
    if (!selectedFile || !selectedModelName) return;
    showError('');
    analyzeBtn.disabled = true;
    analyzeBtnLabel.textContent = 'Analyzing...';

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('model_name', selectedModelName);

    try {
      const resp = await fetch(`${API_BASE}/api/analyze`, {
        method: 'POST',
        body: formData
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.detail || `HTTP ${resp.status}`);
      }
      renderAnalysisResult(data);
      try {
        localStorage.setItem('trace_selected_model', selectedModelName);
        sessionStorage.setItem('trace_last_analysis', JSON.stringify(data));
      } catch (_) { }
    } catch (err) {
      showError(err.message || 'Failed to analyze CSV file.');
    } finally {
      analyzeBtnLabel.textContent = 'Analyze';
      updateAnalyzeReadyState();
    }
  });

  playPauseBtn.addEventListener('click', () => {
    if (isPlaying) {
      stopPlayback();
    } else {
      startPlayback();
    }
  });

  restartBtn.addEventListener('click', () => {
    elapsedAccum = 0;
    updateRowUI(0);
    startPlayback();
  });

  speedButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      playbackSpeed = Number(btn.dataset.speed) || 1;
      speedButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
    });
  });

  scrubber.addEventListener('input', () => {
    elapsedAccum = 0;
    updateRowUI(Number(scrubber.value));
  });

  if (perfBtn) {
    perfBtn.addEventListener('click', () => {
      try {
        localStorage.setItem('trace_selected_model', selectedModelName);
      } catch (_) { }
      const target = `performance.html?model=${encodeURIComponent(selectedModelName)}`;
      window.location.href = target;
    });
  }

  if (lpPlayBtn) {
    lpPlayBtn.addEventListener('click', startLpAnimation);
  }

  if (lpPauseBtn) {
    lpPauseBtn.addEventListener('click', stopLpAnimation);
  }

  if (lpRestartBtn) {
    lpRestartBtn.addEventListener('click', () => {
      stopLpAnimation();
      renderLpStep(0);
    });
  }

  if (lpIterSlider) {
    lpIterSlider.addEventListener('input', () => {
      stopLpAnimation();
      renderLpStep(Number(lpIterSlider.value));
    });
  }

  lpSpeedBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      lpSpeed = Number(btn.dataset.lpspeed) || 1;
      lpSpeedBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
    });
  });

  if (ctPlayBtn) ctPlayBtn.addEventListener('click', startCoTrainAnimation);
  if (ctPauseBtn) ctPauseBtn.addEventListener('click', stopCoTrainAnimation);
  if (ctRestartBtn) {
    ctRestartBtn.addEventListener('click', () => {
      stopCoTrainAnimation();
      renderCoTrainStep(0);
    });
  }
  if (ctWindowSlider) {
    ctWindowSlider.addEventListener('input', () => {
      stopCoTrainAnimation();
      renderCoTrainStep(Number(ctWindowSlider.value));
    });
  }
  ctSpeedBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      ctSpeed = Number(btn.dataset.ctspeed) || 1;
      ctSpeedBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
    });
  });

  renderEmptyStatsGrid();
  loadModels();
  window.requestAnimationFrame(animationLoop);
})();
