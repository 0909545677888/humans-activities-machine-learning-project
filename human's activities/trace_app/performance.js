(() => {
  'use strict';

  const API_BASE =
    window.location.protocol === 'file:' || (window.location.port && window.location.port !== '8050')
      ? 'http://127.0.0.1:8050'
      : '';

  const SHORT_LABELS = {
    Walking: 'Walking',
    'Walking Upstairs': 'Upstairs',
    'Walking Downstairs': 'Downstairs',
    Sitting: 'Sitting',
    Standing: 'Standing',
    Laying: 'Laying'
  };

  const ACTIVITY_COLORS = {
    WALKING: '#3B82F6',
    WALKING_UPSTAIRS: '#22C55E',
    WALKING_DOWNSTAIRS: '#F97316',
    SITTING: '#EF4444',
    STANDING: '#A855F7',
    LAYING: '#EAB308'
  };

  const modelSwitcher = document.getElementById('model-switcher');
  const tierPillEl = document.getElementById('model-tier-pill');
  const modelNameEl = document.getElementById('page-model-name');
  const modelDescEl = document.getElementById('page-model-desc');

  // Static Benchmark DOM
  const splitNoteEl = document.getElementById('static-split-note');
  const staticAccEl = document.getElementById('static-acc');
  const staticValSubEl = document.getElementById('static-val-sub');
  const staticF1El = document.getElementById('static-f1');
  const staticWf1SubEl = document.getElementById('static-wf1-sub');
  const staticBalEl = document.getElementById('static-bal');
  const staticPseudoEl = document.getElementById('static-pseudo');
  const staticPseudoSubEl = document.getElementById('static-pseudo-sub');
  const cmGridEl = document.getElementById('confusion-matrix');
  const cmHoverHintEl = document.getElementById('matrix-hover-hint');
  const perClassListEl = document.getElementById('per-class-list');

  // Dynamic Analysis DOM
  const dynamicScopeTag = document.getElementById('dynamic-scope-tag');
  const dynamicFileNote = document.getElementById('dynamic-file-note');
  const dynamicError = document.getElementById('dynamic-error');
  const dynamicEmpty = document.getElementById('dynamic-empty');
  const dynamicContent = document.getElementById('dynamic-content');
  const perfCsvInput = document.getElementById('perf-csv-input');

  const dynMeanConfEl = document.getElementById('dyn-mean-conf');
  const dynRangeSubEl = document.getElementById('dyn-range-sub');
  const dynHighPctEl = document.getElementById('dyn-high-pct');
  const dynHighSubEl = document.getElementById('dyn-high-sub');
  const dynMarginEl = document.getElementById('dyn-margin');
  const dynDurationEl = document.getElementById('dyn-duration');
  const dynWindowsSubEl = document.getElementById('dyn-windows-sub');
  const dynUncertainPillEl = document.getElementById('dyn-uncertain-pill');
  const chartHoverReadoutEl = document.getElementById('chart-hover-readout');
  const confChartCanvas = document.getElementById('conf-chart');
  const distLegendEl = document.getElementById('dist-legend');
  const confDistBarEl = document.getElementById('conf-dist-bar');
  const dynModelUsedNoteEl = document.getElementById('dyn-model-used-note');
  const dynActivityListEl = document.getElementById('dyn-activity-list');

  let currentModelName = '';
  let currentAnalysis = null;

  function resolveInitialModel() {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('model');
    if (fromQuery) return fromQuery;
    try {
      const fromSession = sessionStorage.getItem('trace_last_analysis');
      if (fromSession) {
        const parsed = JSON.parse(fromSession);
        if (parsed?.model?.name) return parsed.model.name;
      }
      return localStorage.getItem('trace_selected_model') || '';
    } catch (_) {
      return '';
    }
  }

  function cellStyle(pct, isDiag) {
    if (isDiag) {
      const alpha = Math.max(0.18, Math.min(0.92, pct / 100));
      const textColor = alpha > 0.56 ? '#FFFFFF' : '#15181E';
      return `background: rgba(27, 94, 87, ${alpha.toFixed(2)}); color: ${textColor};`;
    }
    if (pct <= 0) {
      return 'background: #F6F4EE; color: #9EA3AE;';
    }
    const alpha = Math.max(0.08, Math.min(0.65, pct / 35));
    const textColor = alpha > 0.42 ? '#FFFFFF' : '#8F2B11';
    return `background: rgba(201, 74, 41, ${alpha.toFixed(2)}); color: ${textColor};`;
  }

  function renderConfusionMatrix(activities, matrixPct, matrixCounts) {
    const shortList = activities.map((a) => SHORT_LABELS[a] || a);
    let html = '<div class="cm-corner">True \\ Pred</div>';
    shortList.forEach((lbl) => {
      html += `<div class="cm-col-head">${lbl}</div>`;
    });

    activities.forEach((trueName, r) => {
      html += `<div class="cm-row-head">${trueName}</div>`;
      activities.forEach((predName, c) => {
        const pct = Number(matrixPct[r][c] || 0);
        const cnt = matrixCounts?.[r]?.[c] ?? '';
        const isDiag = r === c;
        html += `<div class="cm-cell" style="${cellStyle(pct, isDiag)}" data-true="${trueName}" data-pred="${predName}" data-pct="${pct.toFixed(1)}" data-cnt="${cnt}">${pct.toFixed(1)}%</div>`;
      });
    });

    cmGridEl.innerHTML = html;

    cmGridEl.querySelectorAll('.cm-cell').forEach((cell) => {
      cell.addEventListener('mouseenter', () => {
        const t = cell.dataset.true;
        const p = cell.dataset.pred;
        const pct = cell.dataset.pct;
        const cnt = cell.dataset.cnt;
        if (t === p) {
          cmHoverHintEl.textContent = `${pct}% of "${t}" windows (${cnt} windows) were recognized accurately.`;
        } else if (Number(pct) === 0) {
          cmHoverHintEl.textContent = `0% of "${t}" windows were mistaken for "${p}".`;
        } else {
          cmHoverHintEl.textContent = `${pct}% of "${t}" windows (${cnt}) were predicted as "${p}".`;
        }
      });
    });
  }

  function renderPerClassBars(perClass) {
    perClassListEl.innerHTML = perClass
      .map(
        (item) => `
      <div class="class-row">
        <div class="class-row-top">
          <span class="class-name">${item.activity}</span>
          <span class="class-figures">F1 ${item.f1_pct.toFixed(1)}% · Recall ${item.recall_pct.toFixed(1)}% · Prec ${item.precision_pct.toFixed(1)}%</span>
        </div>
        <div class="bar-track">
          <div class="bar-fill" style="width:${item.f1_pct}%; background:#1B5E57"></div>
        </div>
      </div>`
      )
      .join('');
  }

  function renderStaticPerformance(payload) {
    const m = payload.metrics;
    const cat = payload.selected_catalog;
    const catalog = payload.catalog || [];

    if (modelSwitcher.options.length === 0 && catalog.length > 0) {
      modelSwitcher.innerHTML = catalog
        .map((entry) => `<option value="${entry.name}">${entry.name} (${entry.tier_label})</option>`)
        .join('');
    }
    modelSwitcher.value = m.name;

    if (cat) {
      tierPillEl.className = `tier-pill ${cat.tier_code}`;
      tierPillEl.textContent = `Rank #${cat.rank} · ${cat.tier_label}`;
    } else {
      tierPillEl.textContent = 'SSL Model';
    }

    modelNameEl.textContent = m.name;
    modelDescEl.textContent = `Trained with 20% labeled windows (${m.representation || 'PowerTransformer'}) · ${m.hyperparameters || ''}`;

    const splits = payload.splits || {};
    const testRows = splits.test_rows || 2947;
    const testSubjCount = (splits.test_subjects || []).length || 9;
    splitNoteEl.textContent = `Fixed evaluation from Notebook 03 on ${testSubjCount} unseen test subjects (${testRows.toLocaleString()} windows).`;

    staticAccEl.textContent = `${m.test_accuracy_pct.toFixed(1)}%`;
    staticValSubEl.textContent = `Validation ${m.val_accuracy_pct.toFixed(1)}%`;
    staticF1El.textContent = `${m.test_macro_f1_pct.toFixed(1)}%`;
    staticWf1SubEl.textContent = `Weighted F1 ${m.test_weighted_f1_pct.toFixed(1)}%`;
    staticBalEl.textContent = `${m.test_balanced_acc_pct.toFixed(1)}%`;
    staticPseudoEl.textContent = `${m.pseudo_label_audit_acc_pct.toFixed(1)}%`;
    staticPseudoSubEl.textContent = `${m.pseudo_labeled} unlabeled windows kept`;

    renderConfusionMatrix(payload.activities || [], m.confusion_matrix_pct || [], m.confusion_matrix_counts || []);
    renderPerClassBars(m.per_class || []);
  }

  function drawConfidenceChart(timeline) {
    if (!confChartCanvas || !timeline || !timeline.length) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = confChartCanvas.getBoundingClientRect();
    const width = Math.max(300, Math.round(rect.width || 720));
    const height = 205;
    confChartCanvas.width = width * dpr;
    confChartCanvas.height = height * dpr;

    const ctx = confChartCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const padL = 36;
    const padR = 14;
    const padT = 14;
    const padB = 26;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    // Horizontal reference guides (100%, 80%, 60%, 40%)
    ctx.font = '11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [1.0, 0.8, 0.6, 0.4].forEach((level) => {
      const y = padT + (1 - level) * plotH;
      ctx.beginPath();
      ctx.setLineDash(level === 0.6 ? [4, 4] : []);
      ctx.strokeStyle = level === 0.6 ? 'rgba(201, 74, 41, 0.45)' : '#EAE5DA';
      ctx.lineWidth = 1;
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();

      ctx.fillStyle = '#5B616E';
      ctx.fillText(`${Math.round(level * 100)}%`, padL - 6, y);
    });
    ctx.setLineDash([]);

    const n = timeline.length;
    const pts = timeline.map((row, idx) => {
      const x = n === 1 ? padL + plotW / 2 : padL + (idx / (n - 1)) * plotW;
      const clampedConf = Math.max(0.15, Math.min(1.0, row.confidence));
      const y = padT + (1 - clampedConf) * plotH;
      return { x, y, row };
    });

    // Soft area fill under curve
    const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
    grad.addColorStop(0, 'rgba(27, 94, 87, 0.22)');
    grad.addColorStop(1, 'rgba(27, 94, 87, 0.02)');
    ctx.beginPath();
    ctx.moveTo(pts[0].x, padT + plotH);
    pts.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(pts[pts.length - 1].x, padT + plotH);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Curve line
    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = '#1B5E57';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Points for smaller files or downsampled markers
    if (n <= 60) {
      pts.forEach((p) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = p.row.confidence < 0.6 ? '#C94A29' : '#1B5E57';
        ctx.fill();
      });
    }

    // Time axis labels
    ctx.fillStyle = '#5B616E';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`${timeline[0].t.toFixed(1)}s`, padL, height - 18);
    ctx.textAlign = 'right';
    ctx.fillText(`${timeline[n - 1].t.toFixed(1)}s`, width - padR, height - 18);

    confChartCanvas.onmousemove = (evt) => {
      const box = confChartCanvas.getBoundingClientRect();
      const relX = evt.clientX - box.left;
      const ratio = Math.max(0, Math.min(1, (relX - padL) / plotW));
      const idx = Math.round(ratio * (n - 1));
      const item = timeline[idx];
      if (item) {
        chartHoverReadoutEl.textContent = `Window #${item.row} (${item.t.toFixed(1)}s) · ${item.activity_label} · ${(item.confidence * 100).toFixed(1)}% confidence`;
      }
    };
  }

  function renderDynamicAnalysis(data) {
    currentAnalysis = data;
    dynamicEmpty.hidden = true;
    dynamicContent.hidden = false;
    dynamicError.hidden = true;

    const usedModel = data.model?.name || currentModelName;
    dynamicScopeTag.textContent = data.filename || 'Uploaded CSV';
    dynamicFileNote.textContent = `Live inference metrics for "${data.filename}" analyzed by ${usedModel}.`;
    dynModelUsedNoteEl.textContent =
      usedModel === currentModelName
        ? `Measured across ${data.total_rows} windows with ${usedModel}`
        : `File was last analyzed with ${usedModel}`;

    dynMeanConfEl.textContent = `${(data.overall_confidence * 100).toFixed(1)}%`;
    dynRangeSubEl.textContent = `Min ${(data.min_confidence * 100).toFixed(1)}% · Max ${(data.max_confidence * 100).toFixed(1)}%`;

    const highPct = data.high_confidence_pct ?? 0;
    const highCnt = data.confidence_buckets?.high ?? 0;
    dynHighPctEl.textContent = `${highPct.toFixed(1)}%`;
    dynHighSubEl.textContent = `${highCnt} of ${data.total_rows} windows ≥ 80%`;

    const marginPct = (data.mean_margin ?? 0) * 100;
    dynMarginEl.textContent = data.mean_margin != null ? `${marginPct.toFixed(1)}%` : '--';

    const transitions = Math.max(0, (data.segments || []).length - 1);
    dynDurationEl.textContent = `${data.total_duration_sec.toFixed(1)}s`;
    dynWindowsSubEl.textContent = `${data.total_rows} windows · ${transitions} transition${transitions === 1 ? '' : 's'}`;

    const uncertPct = data.uncertain_pct ?? 0;
    dynUncertainPillEl.textContent = `Uncertain (<60%): ${uncertPct.toFixed(1)}%`;

    const buckets = data.confidence_buckets || { high: 0, medium: 0, low: 0 };
    const total = Math.max(1, data.total_rows || 1);
    const pHigh = (buckets.high / total) * 100;
    const pMid = (buckets.medium / total) * 100;
    const pLow = (buckets.low / total) * 100;

    distLegendEl.textContent = `High ${buckets.high} · Moderate ${buckets.medium} · Low ${buckets.low}`;
    confDistBarEl.innerHTML = `
      <div class="dist-slice-high" style="width:${pHigh.toFixed(1)}%" title="High confidence (>=80%): ${buckets.high}"></div>
      <div class="dist-slice-mid" style="width:${pMid.toFixed(1)}%" title="Moderate (60-79%): ${buckets.medium}"></div>
      <div class="dist-slice-low" style="width:${pLow.toFixed(1)}%" title="Uncertain (<60%): ${buckets.low}"></div>
    `;

    const detected = [...(data.activity_stats || [])].filter((a) => a.count > 0).sort((a, b) => b.seconds - a.seconds);
    dynActivityListEl.innerHTML = detected.length
      ? detected
          .map((act) => {
            const avgC = act.avg_confidence != null ? `${(act.avg_confidence * 100).toFixed(1)}% conf.` : '';
            const col = ACTIVITY_COLORS[act.code] || '#1B5E57';
            return `
            <div class="class-row">
              <div class="class-row-top">
                <span class="class-name">${act.label}</span>
                <span class="class-figures">${act.seconds.toFixed(1)}s (${act.pct.toFixed(1)}%) · ${avgC}</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${act.pct}%; background:${col}"></div>
              </div>
            </div>`;
          })
          .join('')
      : '<p class="empty-sub">No activity windows detected.</p>';

    drawConfidenceChart(data.timeline || []);
  }

  async function loadPerformance(modelName) {
    try {
      const qs = modelName ? `?model_name=${encodeURIComponent(modelName)}` : '';
      const resp = await fetch(`${API_BASE}/api/performance${qs}`);
      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({}));
        throw new Error(errBody.detail || `HTTP ${resp.status}`);
      }
      const data = await resp.json();
      currentModelName = data.metrics.name;
      renderStaticPerformance(data);
    } catch (err) {
      modelNameEl.textContent = 'Unable to load model metrics';
      modelDescEl.textContent = `Check that the Trace backend server is running (${err.message}).`;
    }
  }

  modelSwitcher.addEventListener('change', () => {
    const chosen = modelSwitcher.value;
    try {
      localStorage.setItem('trace_selected_model', chosen);
    } catch (_) {}
    loadPerformance(chosen);
    if (currentAnalysis) {
      renderDynamicAnalysis(currentAnalysis);
    }
  });

  perfCsvInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    dynamicError.hidden = true;
    dynamicScopeTag.textContent = 'Analyzing...';

    const formData = new FormData();
    formData.append('file', file);
    formData.append('model_name', currentModelName || 'CoTraining (Time+Freq)');

    try {
      const resp = await fetch(`${API_BASE}/api/analyze`, { method: 'POST', body: formData });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.detail || `HTTP ${resp.status}`);
      try {
        sessionStorage.setItem('trace_last_analysis', JSON.stringify(data));
      } catch (_) {}
      renderDynamicAnalysis(data);
    } catch (err) {
      dynamicError.textContent = err.message || 'Could not analyze uploaded CSV.';
      dynamicError.hidden = false;
      dynamicScopeTag.textContent = currentAnalysis ? currentAnalysis.filename : 'Waiting for CSV';
    } finally {
      perfCsvInput.value = '';
    }
  });

  window.addEventListener('resize', () => {
    if (currentAnalysis?.timeline) {
      drawConfidenceChart(currentAnalysis.timeline);
    }
  });

  // Boot
  const initialModel = resolveInitialModel();
  loadPerformance(initialModel).then(() => {
    try {
      const cached = sessionStorage.getItem('trace_last_analysis');
      if (cached) {
        renderDynamicAnalysis(JSON.parse(cached));
      }
    } catch (_) {}
  });
})();
