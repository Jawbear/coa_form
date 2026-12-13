(function (global) {
  'use strict';

  const STORAGE_KEY_STATES = 'gam_forms_states_v1';
  const STORAGE_KEY_DRAFTS = 'gam_forms_drafts_v1';
  const STORAGE_KEY_DELETED_DRAFTS = 'gam_forms_deleted_drafts_v1';
  const STORAGE_KEY_ACTIVE = 'gam_forms_active_id_v1';
  const STORAGE_KEY_LOCKED = 'gam_forms_locked_v1';
  const STORAGE_KEY_SAMPLE_SEEDED = 'gam_forms_rci_2026_06_seeded_v4';
  let cloud = null;

  const KEPT_FORM_IDS = ['appendix61', 'appendix60', 'appendix32'];
  const DASHBOARD_FORM_IDS = KEPT_FORM_IDS;
  const formsList = (global.GAM_FORMS || []).filter((f) => KEPT_FORM_IDS.indexOf(f.id) !== -1);
  const sampleMap = global.GAM_SAMPLE_DATA || {};
  const sampleRecords = global.GAM_SAMPLE_RECORDS || [];
  const sampleSets = global.GAM_SAMPLE_SETS || {};
  const sampleCursorByForm = {};
  const { autoResizeTextarea, esc, formatNumberInputWithCaret, formatMoneyInput } = global.GamUtils;

  const els = {
    sidebar: document.getElementById('sidebar'),
    formNav: document.getElementById('formNav'),
    availableFormsLabel: document.getElementById('availableFormsLabel'),
    openSidebarBtn: document.getElementById('openSidebarBtn'),
    closeSidebarBtn: document.getElementById('closeSidebarBtn'),
    toolbarAppendix: document.getElementById('toolbarAppendix'),
    toolbarTitle: document.getElementById('toolbarTitle'),
    saveIndicator: document.getElementById('saveIndicator'),
    dbStatusBadge: document.getElementById('dbStatusBadge'),
    pdfLockBadge: document.getElementById('pdfLockBadge'),
    paperSizeSelect: document.getElementById('paperSizeSelect'),
    orientationSelect: document.getElementById('orientationSelect'),
    autoCalcToggle: document.getElementById('autoCalcToggle'),
    loadSampleBtn: document.getElementById('loadSampleBtn'),
    saveRecordBtn: document.getElementById('saveRecordBtn'),
    recordsBtn: document.getElementById('recordsBtn'),
    recordsCount: document.getElementById('recordsCount'),
    sideRecordsBtn: document.getElementById('sideRecordsBtn'),
    sideRecordsCount: document.getElementById('sideRecordsCount'),
    sideLoadSampleBtn: document.getElementById('sideLoadSampleBtn'),
    sideSaveRecordBtn: document.getElementById('sideSaveRecordBtn'),
    sidePrintBtn: document.getElementById('sidePrintBtn'),
    sideSearchInput: document.getElementById('sideSearchInput'),
    sideSearchResults: document.getElementById('sideSearchResults'),
    exportJsonBtn: document.getElementById('exportJsonBtn'),
    importJsonBtn: document.getElementById('importJsonBtn'),
    importFileInput: document.getElementById('importFileInput'),
    clearFormBtn: document.getElementById('clearFormBtn'),
    unlockEditBtn: document.getElementById('unlockEditBtn'),
    printPdfBtn: document.getElementById('printPdfBtn'),
    statusBar: document.getElementById('statusBar'),
    toastBanner: document.getElementById('toastBanner'),
    paperSheet: document.getElementById('paperSheet'),
    formContainer: document.getElementById('formContainer'),
    dynamicPageStyle: document.getElementById('dynamic-page-style'),
    recordsModal: document.getElementById('recordsModal'),
    recordsModalSub: document.getElementById('recordsModalSub'),
    closeRecordsModalBtn: document.getElementById('closeRecordsModalBtn'),
    recordLabelInput: document.getElementById('recordLabelInput'),
    updateRecordBtn: document.getElementById('updateRecordBtn'),
    saveNewRecordBtn: document.getElementById('saveNewRecordBtn'),
    recordsSearchInput: document.getElementById('recordsSearchInput'),
    recordsFilterSelect: document.getElementById('recordsFilterSelect'),
    recordsBreakdown: document.getElementById('recordsBreakdown'),
    deletedRecordsBtn: document.getElementById('deletedRecordsBtn'),
    deletedRecordsCount: document.getElementById('deletedRecordsCount'),
    importRecordsBtn: document.getElementById('importRecordsBtn'),
    recordsList: document.getElementById('recordsList'),
  };

  let appState = {
    activeFormId: 'dashboard',
    autoCalc: true,
    statesByForm: {},
    localDrafts: [],
    deletedDrafts: [],
    pagePrefsByForm: {},
    lockedByForm: {},
    dbConnected: false,
    dbRecords: [],
    dbDeletedRecords: [],
    recordsView: 'active',
    loadedRecordByForm: {},
  };

  function safeJsonParse(raw, fallback) {
    try {
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  let toastTimer = null;
  function showToast(message, tone) {
    els.toastBanner.textContent = message;
    els.toastBanner.className = 'toast-banner no-print toast-' + (tone || 'ok');
    els.toastBanner.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toastBanner.hidden = true;
    }, 3200);
  }

  function stateHasEntries(state) {
    if (!state || typeof state !== 'object') return false;
    const collections = ['items', 'accountingRows'];
    for (let c = 0; c < collections.length; c++) {
      const rows = state[collections[c]];
      if (Array.isArray(rows) && rows.some((row) => Object.values(row || {}).some((v) => String(v || '').trim() !== ''))) {
        return true;
      }
    }
    const keys = [
      'reportNo', 'poNo', 'prNo', 'dvNo', 'jevNo', 'serialNo',
      'uacsCode', 'glCode', 'itemCode', 'stockNo',
      'supplier', 'payee', 'claimantName', 'accountOf',
    ];
    return keys.some((key) => String(state[key] || '').trim() !== '');
  }

  function searchMatchesText(text, query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return true;
    const hay = String(text || '').toLowerCase();
    if (hay.includes(q)) return true;
    // Numeric fallback so "8,000.00", "8000", and "₱8,000" all match the same amount.
    const digits = q.replace(/[^0-9.]/g, '');
    if (!digits) return false;
    return hay.replace(/[^0-9.]/g, '').includes(digits);
  }

  function localDraftSearchText(draft) {
    return String((draft && draft.name) || '') + ' ' + JSON.stringify((draft && draft.data) || {});
  }

  function loadStorage() {
    if (cloud) {
      const draft = safeJsonParse(sessionStorage.getItem(cloud.draftKey), {});
      appState.statesByForm = draft.statesByForm || {};
      appState.lockedByForm = draft.lockedByForm || {};
      appState.loadedRecordByForm = draft.loadedRecordByForm || {};
      if (getFormDef(draft.activeFormId)) appState.activeFormId = draft.activeFormId;
      return;
    }
    appState.statesByForm = safeJsonParse(localStorage.getItem(STORAGE_KEY_STATES), {});
    appState.localDrafts = safeJsonParse(localStorage.getItem(STORAGE_KEY_DRAFTS), []);
    appState.deletedDrafts = safeJsonParse(localStorage.getItem(STORAGE_KEY_DELETED_DRAFTS), []);
    appState.lockedByForm = safeJsonParse(localStorage.getItem(STORAGE_KEY_LOCKED), {});
    const savedActive = localStorage.getItem(STORAGE_KEY_ACTIVE);
    if (savedActive && (savedActive === 'dashboard' || getFormDef(savedActive))) {
      appState.activeFormId = savedActive;
    }

    const needsV4Upgrade = !localStorage.getItem(STORAGE_KEY_SAMPLE_SEEDED);

    formsList.forEach((def) => {
      const existing = appState.statesByForm[def.id];
      const hasEntries = existing && stateHasEntries(existing);
      const nonEmptyRows = existing && Array.isArray(existing.items)
        ? existing.items.filter((row) => Object.values(row || {}).some((v) => String(v || '').trim() !== '')).length
        : 0;
      const shouldUpgradeOldSample = needsV4Upgrade && !appState.lockedByForm[def.id] && nonEmptyRows < 5;
      if ((!existing || !hasEntries || shouldUpgradeOldSample) && sampleMap[def.id]) {
        appState.statesByForm[def.id] = mergeSampleIntoState(def, sampleMap[def.id]);
      }
    });

    if (needsV4Upgrade && sampleRecords.length) {
      seedLocalSampleRecords({ silent: true, updateExisting: true });
      writeStatesNow();
    }
  }

  function seedLocalSampleRecords(options) {
    const silent = Boolean(options && options.silent);
    const updateExisting = Boolean(options && options.updateExisting);
    const existingIdxByKey = new Map();
    appState.localDrafts.forEach((d, idx) => {
      const k = String(d.formId || '') + '|' + String(d.name || '');
      if (!existingIdxByKey.has(k)) existingIdxByKey.set(k, idx);
    });
    let added = 0;
    for (let i = sampleRecords.length - 1; i >= 0; i--) {
      const rec = sampleRecords[i];
      const def = getFormDef(rec.formId);
      if (!def) continue;
      const key = def.id + '|' + rec.label;
      const merged = mergeSampleIntoState(def, rec.data);
      if (existingIdxByKey.has(key)) {
        if (updateExisting) {
          const existingIdx = existingIdxByKey.get(key);
          appState.localDrafts[existingIdx] = {
            name: rec.label,
            formId: def.id,
            savedAt: rec.savedAt || '06/2026',
            data: merged,
          };
          added++;
        }
        continue;
      }
      existingIdxByKey.set(key, -1);
      appState.localDrafts.unshift({
        name: rec.label,
        formId: def.id,
        savedAt: rec.savedAt || '06/2026',
        data: merged,
      });
      added++;
    }
    try {
      localStorage.setItem(STORAGE_KEY_SAMPLE_SEEDED, '1');
    } catch (_) {}
    if (added > 0) {
      persistLocalDrafts();
    }
    if (!silent) {
      showToast(
        added > 0
          ? 'Added ' + added + ' June 2026 sample record(s) to Records.'
          : 'All June 2026 sample records are already loaded.',
        'ok'
      );
    }
    return added;
  }

  function mergeSampleIntoState(def, sample) {
    const fresh = def.createInitialState();
    const itemCount = Array.isArray(fresh.items) ? fresh.items.length : 0;
    const accountingRowCount = Array.isArray(fresh.accountingRows) ? fresh.accountingRows.length : 0;
    const merged = Object.assign(fresh, clone(sample));
    if (Array.isArray(sample.items)) {
      merged.items = clone(sample.items);
      while (merged.items.length < itemCount) {
        merged.items.push(def.rowFactory());
      }
    }
    if (Array.isArray(sample.accountingRows)) {
      merged.accountingRows = clone(sample.accountingRows);
      while (merged.accountingRows.length < accountingRowCount) {
        merged.accountingRows.push(def.accountingRowFactory());
      }
    }
    if (typeof def.recalculate === 'function') {
      def.recalculate(merged);
    }
    return merged;
  }

  let persistTimer = null;

  function writeStatesNow() {
    if (cloud && cloud.signedOut) return;
    try {
      if (cloud) {
        const { statesByForm, lockedByForm, activeFormId, loadedRecordByForm } = appState;
        sessionStorage.setItem(cloud.draftKey, JSON.stringify({
          statesByForm, lockedByForm, activeFormId, loadedRecordByForm,
        }));
        flashSaved('Tab draft');
        return;
      }
      localStorage.setItem(STORAGE_KEY_STATES, JSON.stringify(appState.statesByForm));
      localStorage.setItem(STORAGE_KEY_ACTIVE, appState.activeFormId);
      localStorage.setItem(STORAGE_KEY_LOCKED, JSON.stringify(appState.lockedByForm));
      flashSaved();
    } catch (_) {
      flashSaved('Draft not saved');
    }
  }

  function flushStatePersistence() {
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    writeStatesNow();
  }

  function persistStates(options) {
    const debounce = Boolean(options && options.debounce);
    if (!debounce) {
      if (persistTimer) {
        clearTimeout(persistTimer);
        persistTimer = null;
      }
      writeStatesNow();
      return;
    }
    // Typing can fire dozens of times per second; write localStorage once the
    // keystrokes settle instead of serializing every form on every key.
    clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      persistTimer = null;
      writeStatesNow();
    }, 200);
  }

  function persistLocalDrafts() {
    try {
      localStorage.setItem(STORAGE_KEY_DRAFTS, JSON.stringify(appState.localDrafts));
      updateRecordsBadge();
    } catch (_) {}
  }

  function persistDeletedDrafts() {
    try {
      localStorage.setItem(STORAGE_KEY_DELETED_DRAFTS, JSON.stringify(appState.deletedDrafts));
      updateDeletedCount();
    } catch (_) {}
  }

  let saveTimer = null;
  function flashSaved(label) {
    els.saveIndicator.textContent = label || 'Saved';
    els.saveIndicator.style.opacity = '1';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      els.saveIndicator.style.opacity = '0.85';
    }, 1200);
  }

  function getFormDef(id) {
    return formsList.find((f) => f.id === id);
  }

  function getActiveFormDef() {
    if (appState.activeFormId === 'dashboard') {
      return {
        id: 'dashboard',
        appendix: 'Overview',
        title: 'Dashboard',
        category: 'System',
        defaultPaper: 'A4',
        defaultOrientation: 'portrait',
        createInitialState: () => ({}),
        render: () => '',
      };
    }
    return getFormDef(appState.activeFormId);
  }

  function getActiveState() {
    const def = getActiveFormDef();
    if (!appState.statesByForm[def.id]) {
      appState.statesByForm[def.id] = def.createInitialState();
    }
    return appState.statesByForm[def.id];
  }

  function getActiveStateByFormId(formId) {
    const def = getFormDef(formId);
    if (!def) return null;
    if (!appState.statesByForm[def.id]) {
      appState.statesByForm[def.id] = def.createInitialState();
    }
    return appState.statesByForm[def.id];
  }

  function isCurrentFormLocked() {
    return Boolean(appState.lockedByForm[appState.activeFormId]);
  }

  function applyPdfLockState() {
    const locked = isCurrentFormLocked();
    els.paperSheet.classList.toggle('pdf-locked-sheet', locked);
    els.pdfLockBadge.hidden = !locked;
    els.unlockEditBtn.hidden = false;
    els.unlockEditBtn.textContent = locked ? 'Unlock to Edit' : 'Lock';
    els.unlockEditBtn.title = locked ? 'Unlock form to resume editing' : 'Lock form as read-only / for PDF export';

    els.loadSampleBtn.disabled = locked;
    els.importJsonBtn.disabled = locked;
    els.clearFormBtn.disabled = locked;
    els.autoCalcToggle.disabled = locked;

    const fields = els.formContainer.querySelectorAll('input, textarea, select, button');
    fields.forEach((el) => {
      if (locked) {
        el.setAttribute('data-was-disabled', el.disabled ? '1' : '0');
        el.disabled = true;
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
          el.readOnly = true;
        }
      } else {
        if (el.getAttribute('data-was-disabled') !== '1' && !el.classList.contains('computed-field')) {
          el.disabled = false;
          el.readOnly = false;
        }
      }
    });
  }

  function getByPath(obj, path) {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length; i++) {
      if (cur === null || cur === undefined) return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  function setByPath(obj, path, value) {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (cur[parts[i]] === undefined) return;
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }

  let navBuilt = false;

  function renderNav() {
    if (!navBuilt) {
      els.formNav.innerHTML =
        '<button type="button" class="nav-item" data-form-id="dashboard">' +
        '<div class="nav-item-main">' +
        '<span class="nav-item-title">Dashboard</span>' +
        '<span class="nav-item-sub">Overview</span>' +
        '</div>' +
        '<span class="nav-appx">HOME</span>' +
        '</button>' +
        formsList.filter((f) => DASHBOARD_FORM_IDS.indexOf(f.id) !== -1)
          .map((form) => {
            return (
              '<button type="button" class="nav-item" data-form-id="' + form.id + '">' +
              '<div class="nav-item-main">' +
              '<span class="nav-item-title">' + form.title + '</span>' +
              '<span class="nav-item-sub">' + form.category + '</span>' +
              '</div>' +
              '<span class="nav-appx">' + form.appendix.replace('Appendix ', 'App. ') + '</span>' +
              '</button>'
            );
          })
          .join('');
      navBuilt = true;
    }

    els.formNav.querySelectorAll('[data-form-id]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-form-id') === appState.activeFormId);
    });

    if (els.availableFormsLabel) {
      els.availableFormsLabel.textContent = 'Available Forms (' + formsList.length + ')';
    }
  }

  function populateFilterDropdown() {
    els.recordsFilterSelect.innerHTML =
      '<option value="">All Forms</option>' +
      formsList
        .map((f) => '<option value="' + f.id + '">' + esc(f.appendix + ' â€” ' + f.title) + '</option>')
        .join('');
  }

  function updatePageSetup() {
    const def = getActiveFormDef();
    const prefs = appState.pagePrefsByForm[def.id] || {
      paper: def.defaultPaper || 'A4',
      orientation: def.defaultOrientation || 'portrait',
    };
    appState.pagePrefsByForm[def.id] = prefs;

    els.paperSizeSelect.value = prefs.paper;
    els.orientationSelect.value = prefs.orientation;
    els.paperSheet.setAttribute('data-paper', prefs.paper);
    els.paperSheet.setAttribute('data-orientation', prefs.orientation);

    // margin:0 removes browser date/title/URL headers-footers from the printed PDF.
    // .paper-sheet padding provides the printable margin instead.
    els.dynamicPageStyle.textContent =
      '@page { size: ' + prefs.paper + ' ' + prefs.orientation + '; margin: 0; }' +
      '@media print { body { margin: 0 !important; background: #fff !important; } .paper-sheet, .paper-sheet.appendix61-sheet { margin: 0 auto !important; box-shadow: none !important; border: none !important; padding: 12mm 14mm !important; box-sizing: border-box !important; } }';
  }

  function updateStatusBar(status) {
    if (!status) {
      els.statusBar.hidden = true;
      els.statusBar.textContent = '';
      return;
    }
    els.statusBar.hidden = false;
    els.statusBar.className = 'status-bar no-print status-' + (status.type || 'info');
    els.statusBar.textContent = status.text;
  }

  function updateSaveButtonLabel() {
    els.saveRecordBtn.disabled = appState.activeFormId === 'dashboard';
    const loaded = appState.loadedRecordByForm[appState.activeFormId];
    if (appState.dbConnected && loaded && loaded.id) {
      els.saveRecordBtn.textContent = 'Update #' + loaded.id;
      els.saveRecordBtn.title = 'Update loaded Supabase record: ' + loaded.label;
    } else {
      els.saveRecordBtn.textContent = appState.dbConnected ? 'Save to DB' : 'Save';
      els.saveRecordBtn.title = appState.dbConnected
        ? 'Save current form to Supabase'
        : 'Save current form as local draft';
    }
  }

  function resizeAllTextareas() {
    const areas = els.formContainer.querySelectorAll('textarea.f-textarea');
    areas.forEach(autoResizeTextarea);
  }


  function normalizeRef(v) {
    return String(v || '').trim().toLowerCase().replace(/s+/g, ' ');
  }

  function findRecordByRef(formId, refValue) {
    const ref = normalizeRef(refValue);
    if (!ref) return null;
    const pool = (appState.dbConnected ? appState.dbRecords : appState.localDrafts)
      .filter((r) => (r.form_id || r.formId) === formId);
    const sorted = pool.slice().sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
    const candidatesOf = (r) => {
      const d = r.data || r.state || {};
      return [r.reference_no, r.record_label, r.name, d.prNo, d.poNo, d.dvNo, d.orsBursNo];
    };
    return sorted.find((r) => candidatesOf(r).some((c) => normalizeRef(c) === ref))
      || sorted.find((r) => candidatesOf(r).some((c) => normalizeRef(c) && normalizeRef(c).indexOf(ref) !== -1))
      || null;
  }

  function findLoadedRecordForForm(formId) {
    const loaded = appState.loadedRecordByForm[formId];
    if (!loaded || !loaded.id) return null;
    const pool = appState.dbConnected ? appState.dbRecords : appState.localDrafts;
    return pool.find((r) => String(r.id) === String(loaded.id)) || { id: loaded.id, form_id: formId, record_label: loaded.label };
  }

  function syncLinkedRefs(sourceFormId, sourceState) {
    const prNo = String(sourceState.prNo || '').trim();
    const poNo = String(sourceState.poNo || '').trim();
    const dvNo = String(sourceState.dvNo || '').trim();

    // propagate based on what the source form owns
    if (sourceFormId === 'appendix60') {
      // PR -> PO/DV: set their linkedPrNo when their ref matches
      const poRef = String(sourceState.linkedPoNo || poNo || '').trim();
      const dvRef = String(sourceState.linkedDvNo || '').trim();
      if (poRef) {
        const poState = appState.statesByForm.appendix61;
        if (poState && !String(poState.poNo || '').trim()) poState.poNo = poRef;
        if (poState) poState.linkedPrNo = prNo || poState.linkedPrNo;
        // also update loaded PO record in-memory data
        const poRec = findRecordByRef('appendix61', poRef) || (String((appState.statesByForm.appendix61||{}).poNo||'').trim().toLowerCase()===poRef.toLowerCase()?findLoadedRecordForForm('appendix61'):null);
        if (poRec && poRec.data) poRec.data.linkedPrNo = prNo || poRec.data.linkedPrNo;
      }
      if (dvRef) {
        const dvState = appState.statesByForm.appendix32;
        if (dvState) { dvState.linkedPrNo = prNo || dvState.linkedPrNo; if(poRef) dvState.linkedPoNo = poRef || dvState.linkedPoNo; }
        const dvRec = findRecordByRef('appendix32', dvRef);
        if (dvRec && dvRec.data) { dvRec.data.linkedPrNo = prNo || dvRec.data.linkedPrNo; if(poRef) dvRec.data.linkedPoNo = poRef || dvRec.data.linkedPoNo; }
      }
    } else if (sourceFormId === 'appendix61') {
      const prRef = String(sourceState.linkedPrNo || '').trim();
      const dvRef = String(sourceState.linkedDvNo || '').trim();
      if (prRef) {
        const prState = appState.statesByForm.appendix60;
        if (prState) { prState.linkedPoNo = poNo || prState.linkedPoNo; if(dvRef) prState.linkedDvNo = dvRef || prState.linkedDvNo; }
        const prRec = findRecordByRef('appendix60', prRef);
        if (prRec && prRec.data) { prRec.data.linkedPoNo = poNo || prRec.data.linkedPoNo; if(dvRef) prRec.data.linkedDvNo = dvRef || prRec.data.linkedDvNo; }
      }
      if (dvRef) {
        const dvState = appState.statesByForm.appendix32;
        if (dvState) { dvState.linkedPoNo = poNo || dvState.linkedPoNo; if(prRef) dvState.linkedPrNo = prRef || dvState.linkedPrNo; }
        const dvRec = findRecordByRef('appendix32', dvRef);
        if (dvRec && dvRec.data) { dvRec.data.linkedPoNo = poNo || dvRec.data.linkedPoNo; if(prRef) dvRec.data.linkedPrNo = prRef || dvRec.data.linkedPrNo; }
      }
    } else if (sourceFormId === 'appendix32') {
      const prRef = String(sourceState.linkedPrNo || '').trim();
      const poRef = String(sourceState.linkedPoNo || '').trim();
      if (poRef) {
        const poState = appState.statesByForm.appendix61;
        if (poState) { poState.linkedDvNo = dvNo || poState.linkedDvNo; if(prRef) poState.linkedPrNo = prRef || poState.linkedPrNo; }
        const poRec = findRecordByRef('appendix61', poRef);
        if (poRec && poRec.data) { poRec.data.linkedDvNo = dvNo || poRec.data.linkedDvNo; if(prRef) poRec.data.linkedPrNo = prRef || poRec.data.linkedPrNo; }
      }
      if (prRef) {
        const prState = appState.statesByForm.appendix60;
        if (prState) { prState.linkedDvNo = dvNo || prState.linkedDvNo; if(poRef) prState.linkedPoNo = poRef || prState.linkedPoNo; }
        const prRec = findRecordByRef('appendix60', prRef);
        if (prRec && prRec.data) { prRec.data.linkedDvNo = dvNo || prRec.data.linkedDvNo; if(poRef) prRec.data.linkedPoNo = poRef || prRec.data.linkedPoNo; }
      }
    }
    persistStates();
  }

  function renderDashboard() {
    els.paperSheet.classList.add('dashboard-mode');
    els.toolbarAppendix.textContent = 'Overview';
    els.toolbarTitle.textContent = 'Dashboard';
    updatePageSetup();
    updateSaveButtonLabel();
    renderNav();

    els.formContainer.innerHTML = buildDashboardHtml();

    updateStatusBar(null);
    resizeAllTextareas();
    applyPdfLockState();
  }

  const FORM_VISUALS = {
    appendix61: {
      accent: 'blue',
      desc: 'Issue purchase orders with supplier details, itemized costs, and signatories.',
      icon:
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/>' +
        '<path d="M14 3v5h5"/><path d="M9 12h6"/><path d="M9 16h6"/></svg>',
    },
    appendix60: {
      accent: 'violet',
      desc: 'Prepare purchase requests with item specifications, quantities, and estimated costs.',
      icon:
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1z"/>' +
        '<path d="M8 6H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-2"/>' +
        '<path d="M8 12h8"/><path d="M8 16h5"/></svg>',
    },
    appendix32: {
      accent: 'emerald',
      desc: 'Process disbursement vouchers with payee details, accounting entries, and approvals.',
      icon:
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
        '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/>' +
        '<path d="M2.5 10h19"/><path d="M6 15h4"/></svg>',
    },
  };

  function getFormVisual(id) {
    return FORM_VISUALS[id] || { accent: 'slate', desc: '', icon: '' };
  }

  const STAT_ICONS = {
    forms:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M12 3 3 7.5 12 12l9-4.5L12 3z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/></svg>',
    records:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      '<ellipse cx="12" cy="5.5" rx="7.5" ry="3"/><path d="M4.5 5.5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6"/>' +
      '<path d="M4.5 11.5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6"/></svg>',
    storage:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/>' +
      '<path d="M7 7.5h.01"/><path d="M7 16.5h.01"/></svg>',
    pdf:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M12 3 5 6v5c0 4.4 3 8.3 7 10 4-1.7 7-5.6 7-10V6l-7-3z"/><path d="m9 12 2 2 4-4"/></svg>',
  };

  function dashStat(label, value, tone, sub, icon) {
    return (
      '<div class="dash-stat dash-stat-' + tone + '">' +
      '<span class="dash-stat-icon">' + (icon || '') + '</span>' +
      '<div class="dash-stat-body">' +
      '<div class="dash-stat-value">' + esc(String(value)) + '</div>' +
      '<div class="dash-stat-label">' + esc(label) + '</div>' +
      (sub ? '<div class="dash-stat-sub">' + esc(sub) + '</div>' : '') +
      '</div>' +
      '</div>'
    );
  }

  function buildDashboardHtml() {
    const visibleForms = formsList.filter((f) => DASHBOARD_FORM_IDS.indexOf(f.id) !== -1);
    const recordCount = appState.dbConnected
      ? appState.dbRecords.length
      : appState.localDrafts.filter((d) => KEPT_FORM_IDS.indexOf(d.formId) !== -1).length;
    const storageLabel = appState.dbConnected ? 'Supabase' : 'Local';
    const storageSub = appState.dbConnected ? 'Private records' : 'Browser storage';

    const cards = visibleForms
      .map((form) => {
        const visual = getFormVisual(form.id);
        const safeTitle = esc(form.title);
        const safeAppendix = esc(form.appendix.replace('Appendix ', 'App. '));
        const safeCategory = esc(form.category);
        const safeDesc = esc(visual.desc || 'Open this form to create, edit, and print its PDF.');
        const paper = form.defaultPaper || 'A4';
        const orientation = form.defaultOrientation === 'landscape' ? 'Landscape' : 'Portrait';
        return (
          '<article class="dash-card dash-accent-' + visual.accent + '">' +
          '<div class="dash-card-top">' +
          '<span class="dash-appendix">' + safeAppendix + '</span>' +
          '<span class="dash-category">' + safeCategory + '</span>' +
          '</div>' +
          '<span class="dash-card-icon">' + visual.icon + '</span>' +
          '<h3 class="dash-title">' + safeTitle + '</h3>' +
          '<p class="dash-desc">' + safeDesc + '</p>' +
          '<div class="dash-meta">' +
          '<span class="dash-meta-item">' + esc(paper) + '</span>' +
          '<span class="dash-meta-item">' + esc(orientation) + '</span>' +
          '<span class="dash-meta-item">PDF ready</span>' +
          '</div>' +
          '<button type="button" class="btn btn-primary dash-open" data-form-id="' + esc(form.id) + '">' +
          'Open Form<span class="dash-open-arrow" aria-hidden="true">&#8594;</span>' +
          '</button>' +
          '</article>'
        );
      })
      .join('');

    const now = new Date();
    const hour = now.getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const today = now.toLocaleDateString('en-US', {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
    });

    const localVisible = appState.localDrafts
      .map((d, idx) => ({ d, idx }))
      .filter(({ d }) => KEPT_FORM_IDS.indexOf(d.formId) !== -1);
    const recent = appState.dbConnected
      ? appState.dbRecords.slice(0, 6)
      : localVisible.slice(0, 6);
    const recentTotal = appState.dbConnected ? appState.dbRecords.length : localVisible.length;
    const recentHtml = recent.length
      ? '<section class="dash-recent">' +
        '<div class="dash-section-head">' +
        '<h3>Recent Records</h3>' +
        '<span>' + recent.length + ' of ' + recentTotal + ' &bull; click to open</span>' +
        '</div>' +
        '<div class="dash-recent-list">' +
        recent
          .map((item) => {
            if (appState.dbConnected) {
              const rec = item;
              const visual = getFormVisual(rec.form_id);
              const appendix = String(rec.appendix || '').replace('Appendix ', 'App. ');
              const meta = [appendix, '#' + rec.id, rec.reference_no].filter(Boolean).join(' â€¢ ');
              return (
                '<button type="button" class="dash-recent-item dash-accent-' + visual.accent + '" data-open-record="' + esc(String(rec.id)) + '">' +
                '<span class="dash-recent-icon">' + visual.icon + '</span>' +
                '<span class="dash-recent-main">' +
                '<span class="dash-recent-title">' + esc(rec.record_label || 'Untitled record') + '</span>' +
                '<span class="dash-recent-sub">' + esc(meta) + '</span>' +
                '</span>' +
                '<span class="dash-recent-arrow" aria-hidden="true">&#8594;</span>' +
                '</button>'
              );
            }
            const d = item.d;
            const def = getFormDef(d.formId);
            const visual = getFormVisual(d.formId);
            const appendix = def ? def.appendix.replace('Appendix ', 'App. ') : d.formId;
            const amtRaw = (d.data && (d.data.grandTotal || d.data.amountDue || d.data.totalAmount || d.data.totalDebit)) || '';
            const meta = [appendix, amtRaw ? 'â‚±' + amtRaw : '', d.savedAt].filter(Boolean).join(' â€¢ ');
            return (
              '<button type="button" class="dash-recent-item dash-accent-' + visual.accent + '" data-open-local-record="' + item.idx + '">' +
              '<span class="dash-recent-icon">' + visual.icon + '</span>' +
              '<span class="dash-recent-main">' +
              '<span class="dash-recent-title">' + esc(d.name || 'Untitled draft') + '</span>' +
              '<span class="dash-recent-sub">' + esc(meta) + '</span>' +
              '</span>' +
              '<span class="dash-recent-arrow" aria-hidden="true">&#8594;</span>' +
              '</button>'
            );
          })
          .join('') +
        '</div>' +
        '</section>'
      : '';

    return (
      '<div class="dash-wrap">' +
      '<section class="dash-hero">' +
      '<div class="dash-aurora" aria-hidden="true"><span></span><span></span><span></span></div>' +
      '<div class="dash-hero-top">' +
      '<div class="dash-eyebrow"><span class="dash-eyebrow-dot"></span>COA GAM Forms Suite</div>' +
      '<div class="dash-date"><span class="dash-live-dot"></span>' + esc(today) + '</div>' +
      '</div>' +
      '<h2 class="dash-main-title">Document Dashboard</h2>' +
      '<p class="dash-subtitle">' + esc(greeting) + ' â€” everything you need to prepare, review, and print official COA forms.</p>' +
      '<div class="dash-stats">' +
      dashStat('Active forms', visibleForms.length, 'blue', 'Focused set', STAT_ICONS.forms) +
      dashStat('Saved records', recordCount, 'emerald', appState.dbConnected ? 'In database' : 'In browser', STAT_ICONS.records) +
      dashStat('Storage', storageLabel, 'violet', storageSub, STAT_ICONS.storage) +
      dashStat('PDF mode', 'Locked', 'amber', 'Print-ready', STAT_ICONS.pdf) +
      '</div>' +
      '</section>' +
      '<div class="dash-section-head">' +
      '<h3>Available Forms</h3>' +
      '<span>' + visibleForms.length + ' official documents</span>' +
      '</div>' +
      '<div class="dash-grid">' + cards + '</div>' +
      recentHtml +
      '<div class="dash-footer">Print / Save PDF produces a locked, non-editable document.</div>' +
      '</div>'
    );
  }

  function setActiveForm(formId) {
    const def = getFormDef(formId);
    if (!def && formId !== 'dashboard') return;
    appState.activeFormId = formId;
    persistStates();
    renderActiveForm();
    if (els.sidebar) els.sidebar.classList.remove('open');
  }

  function autoFillLinks(def, state) {
    try {
      const prNo = String(state.prNo || '').trim();
      const poNo = String(state.poNo || '').trim();
      const dvNo = String(state.dvNo || '').trim();
      const pool = (appState.dbConnected ? appState.dbRecords : (appState.localDrafts||[]));
      const byForm = (formId) => pool.filter(r => (r.form_id||r.formId) === formId).map(r => ({ rec:r, d:r.data||r.state||{} }));

      if (def.id === 'appendix60') {
        if (!String(state.linkedPoNo||'').trim() && prNo) {
          const m = byForm('appendix61').find(x => normalizeRef(x.d.linkedPrNo) === normalizeRef(prNo)) || byForm('appendix61').find(x => normalizeRef(x.d.poNo) && normalizeRef(x.d.linkedPrNo) === normalizeRef(prNo));
          if (m && m.d.poNo) state.linkedPoNo = m.d.poNo;
        }
        if (!String(state.linkedDvNo||'').trim() && prNo) {
          const m = byForm('appendix32').find(x => normalizeRef(x.d.linkedPrNo) === normalizeRef(prNo));
          if (m && m.d.dvNo) state.linkedDvNo = m.d.dvNo;
        }
        // also try from PO record that points to this PR
        if (!String(state.linkedPoNo||'').trim() && prNo) {
          const m = byForm('appendix61').find(x => normalizeRef(x.d.linkedPrNo) === normalizeRef(prNo));
          if (m && m.d.poNo) state.linkedPoNo = m.d.poNo;
        }
      } else if (def.id === 'appendix61') {
        if (!String(state.linkedPrNo||'').trim() && poNo) {
          const m = byForm('appendix60').find(x => normalizeRef(x.d.linkedPoNo) === normalizeRef(poNo));
          if (m && m.d.prNo) state.linkedPrNo = m.d.prNo;
        }
        if (!String(state.linkedDvNo||'').trim() && poNo) {
          const m = byForm('appendix32').find(x => normalizeRef(x.d.linkedPoNo) === normalizeRef(poNo));
          if (m && m.d.dvNo) state.linkedDvNo = m.d.dvNo;
        }
      } else if (def.id === 'appendix32') {
        if (!String(state.linkedPoNo||'').trim() && dvNo) {
          const m = byForm('appendix61').find(x => normalizeRef(x.d.linkedDvNo) === normalizeRef(dvNo));
          if (m && m.d.poNo) state.linkedPoNo = m.d.poNo;
        }
        if (!String(state.linkedPrNo||'').trim() && dvNo) {
          const m = byForm('appendix60').find(x => normalizeRef(x.d.linkedDvNo) === normalizeRef(dvNo));
          if (m && m.d.prNo) state.linkedPrNo = m.d.prNo;
        }
        if (!String(state.linkedPrNo||'').trim() && String(state.linkedPoNo||'').trim()) {
          const m = byForm('appendix60').find(x => normalizeRef(x.d.linkedPoNo) === normalizeRef(state.linkedPoNo));
          if (m && m.d.prNo) state.linkedPrNo = m.d.prNo;
        }
      }
    } catch (_) { /* non-fatal */ }
  }

  function renderActiveForm() {
    const def = getActiveFormDef();
    if (!def || def.id === 'dashboard' || appState.activeFormId === 'dashboard') {
      renderDashboard();
      return;
    }
    const state = getActiveState();
    autoFillLinks(def, state);
    els.paperSheet.classList.remove('dashboard-mode');
    let status = null;
    if (appState.autoCalc && typeof def.recalculate === 'function') {
      status = def.recalculate(state);
    }

    els.toolbarAppendix.textContent = def.appendix;
    els.toolbarTitle.textContent = def.title;
    updatePageSetup();
    updateSaveButtonLabel();
    renderNav();

    els.paperSheet.classList.toggle('appendix61-sheet', def.id === 'appendix61');
    els.formContainer.innerHTML = buildFormLetterhead() + def.render(state, appState.autoCalc);
    updateStatusBar(status);
    resizeAllTextareas();
    applyPdfLockState();
  }

  function buildFormLetterhead() {
    return (
      '<div class="form-letterhead">' +
      '<img class="form-letterhead-logo" src="logo.jpg" alt="Agusan del Sur State University logo" />' +
      '<div class="form-letterhead-text">' +
      '<div class="form-letterhead-republic">Republic of the Philippines</div>' +
      '<div class="form-letterhead-name">Agusan del Sur State University</div>' +
      '</div>' +
      '</div>'
    );
  }

  function syncComputedDom(state) {
    const inputs = els.formContainer.querySelectorAll('[data-path]');
    inputs.forEach((el) => {
      if (el === document.activeElement) return;
      const path = el.getAttribute('data-path');
      const val = getByPath(state, path);
      if (el.type === 'checkbox') {
        el.checked = Boolean(val);
      } else {
        const strVal = val === null || val === undefined ? '' : String(val);
        if (el.value !== strVal) {
          el.value = strVal;
          if (el.tagName === 'TEXTAREA') autoResizeTextarea(el);
        }
      }
    });
  }

  function handleFormInput(e) {
    if (isCurrentFormLocked()) return;
    const target = e.target;
    if (!target || !target.hasAttribute('data-path')) return;

    const path = target.getAttribute('data-path');
    const def = getActiveFormDef();
    const state = getActiveState();

    let value = target.type === 'checkbox' ? target.checked : target.value;

    // Auto-insert thousand separators in numeric fields (e.g. 41200 -> 41,200).
    // On blur, money fields are normalized to 2 decimals (e.g. 41,200.00).
    const isNumericField =
      typeof value === 'string' &&
      !target.readOnly &&
      target.classList.contains('f-input') &&
      target.classList.contains('right');
    const isQty = /(^|\.)(quantity|qty|recQty|issQty|balQty)$/i.test(path || '');

    if (isNumericField) {
      const formatted = formatNumberInputWithCaret(value, target.selectionStart);
      value = formatted.value;
      if (e.type === 'change' && !isQty) {
        value = formatMoneyInput(value);
      }
      if (target.value !== value) {
        target.value = value;
        if (e.type !== 'change') {
          try {
            target.setSelectionRange(formatted.caret, formatted.caret);
          } catch (_) {}
        }
      }
    }

    setByPath(state, path, value);

    if (def.id === 'appendix61' && path === 'totalAmountWords') {
      state.wordsManual = Boolean(String(value).trim());
    }

    if (target.tagName === 'TEXTAREA') {
      autoResizeTextarea(target);
    }

    if (appState.autoCalc && typeof def.recalculate === 'function') {
      const status = def.recalculate(state);
      syncComputedDom(state);
      updateStatusBar(status);
    }

    persistStates({ debounce: true });
  }

  function addRowsToTable(tableKey, count) {
    if (isCurrentFormLocked()) return;
    const def = getActiveFormDef();
    const state = getActiveState();
    const factory = tableKey === 'accountingRows' ? def.accountingRowFactory : def.rowFactory;
    if (!factory || !Array.isArray(state[tableKey])) return;

    for (let i = 0; i < count; i++) {
      state[tableKey].push(factory());
    }
    persistStates();
    renderActiveForm();
  }

  function removeRowFromTable(tableKey, idx) {
    if (isCurrentFormLocked()) return;
    const state = getActiveState();
    if (!Array.isArray(state[tableKey]) || state[tableKey].length <= 1) {
      showToast('At least 1 row must remain in the table.', 'warn');
      return;
    }
    state[tableKey].splice(idx, 1);
    persistStates();
    renderActiveForm();
  }

  function suggestRecordLabel(def, state) {
    const ref =
      state.reportNo ||
      state.poNo ||
      state.prNo ||
      state.dvNo ||
      state.jevNo ||
      state.serialNo ||
      state.uacsCode ||
      state.glCode ||
      state.itemCode ||
      state.stockNo ||
      '';
    const party =
      state.supplier ||
      state.payee ||
      state.claimantName ||
      state.accountTitle ||
      state.accountOf ||
      state.item ||
      '';
    const parts = [def.appendix];
    if (ref) parts.push(ref);
    if (party) parts.push(party);
    if (parts.length === 1) parts.push(new Date().toLocaleDateString());
    return parts.join(' â€” ');
  }

  // Keep complete records for linked references and keyword/amount search.
  let refreshSeq = 0;

  function setDbRecords(records) {
    refreshSeq++;
    els.dbStatusBadge.textContent = 'Supabase';
    els.dbStatusBadge.className = 'db-badge db-supabase';
    els.recordsModalSub.textContent = 'Your private Supabase records';
    records.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at) || b.id - a.id);
    appState.dbRecords = records.filter((row) => !row.deleted_at);
    appState.dbDeletedRecords = records.filter((row) => row.deleted_at);
    updateRecordsBadge();
    if (appState.activeFormId === 'dashboard') renderDashboard();
  }

  function applyDbChange(row, purged = false) {
    const records = appState.dbRecords.concat(appState.dbDeletedRecords).filter((r) => r.id !== row.id);
    if (!purged) records.push(row);
    setDbRecords(records);
  }

  async function fetchDbRecords() {
    const seq = ++refreshSeq;
    try {
      const records = await cloud.list();
      if (seq === refreshSeq) setDbRecords(records);
    } catch (err) {
      if (seq === refreshSeq) {
        els.dbStatusBadge.textContent = 'Supabase unavailable';
        els.dbStatusBadge.className = 'db-badge db-local';
        els.recordsModalSub.textContent = 'Refresh failed. Reopen Records to retry. ' + err.message;
      }
      throw err;
    }
  }

  function filteredRecords(records, query, formId) {
    return records.filter((row) => {
      if (formId && row.form_id !== formId) return false;
      if (!query) return true;
      const text = [row.record_label, row.appendix, row.form_title, row.reference_no,
        row.entity_name, row.payee_or_party, row.fund_cluster, row.record_date,
        Number(row.total_amount).toFixed(2), JSON.stringify(row.data)].join(' ');
      return searchMatchesText(text, query);
    });
  }

  function syncSideRecordsCount() {
    if (els.sideRecordsCount) {
      els.sideRecordsCount.textContent = els.recordsCount.textContent;
    }
  }

  async function loadDbRecord(id) {
    const rec = await cloud.load(id);
    const def = getFormDef(rec.form_id);
    if (!def) {
      showToast('This record belongs to a removed form.', 'error');
      return;
    }
    appState.statesByForm[def.id] = Object.assign(
      def.createInitialState(),
      rec.data || {}
    );
    appState.loadedRecordByForm[def.id] = { id: rec.id, label: rec.record_label };
    appState.lockedByForm[def.id] = false;
    appState.activeFormId = def.id;
    syncLinkedRefs(def.id, appState.statesByForm[def.id]);
    persistStates();
    renderActiveForm();
    els.recordsModal.hidden = true;
    showToast('Loaded record #' + rec.id + '.', 'ok');
  }

  function loadLocalDraft(idx) {
    const draft = appState.localDrafts[idx];
    const def = draft && getFormDef(draft.formId);
    if (!draft || !def) return false;
    appState.statesByForm[def.id] = Object.assign(
      def.createInitialState(),
      clone(draft.data)
    );
    appState.lockedByForm[def.id] = false;
    appState.activeFormId = def.id;
    persistStates();
    renderActiveForm();
    els.recordsModal.hidden = true;
    showToast('Loaded local draft.', 'ok');
    return true;
  }

  function renderSideSearchResults(results) {
    if (!results.length) {
      els.sideSearchResults.innerHTML = '<div class="side-search-empty">No matching records.</div>';
      els.sideSearchResults.hidden = false;
      return;
    }
    els.sideSearchResults.innerHTML =
      results.map((rec) => {
        const amount = rec.amount > 0
          ? ' &bull; \u20B1' + rec.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
          : '';
        return (
          '<button type="button" class="side-search-item" data-side-load="' + esc(String(rec.id)) + '" data-side-kind="' + esc(rec.kind) + '">' +
          '<span class="side-search-title">' + esc(rec.label || 'Untitled') + '</span>' +
          '<span class="side-search-meta">' + esc(rec.appendix || '') + amount + '</span>' +
          '</button>'
        );
      }).join('') +
      '<button type="button" class="side-search-all" data-side-all="1">View all results</button>';
    els.sideSearchResults.hidden = false;
  }

  let sideSearchTimer = null;
  let sideSearchSeq = 0;

  async function runSideSearch() {
    const q = els.sideSearchInput.value.trim();
    const seq = ++sideSearchSeq;
    if (!q) {
      els.sideSearchResults.hidden = true;
      els.sideSearchResults.innerHTML = '';
      return;
    }
    let results = [];
    try {
      if (appState.dbConnected) {
        results = filteredRecords(appState.dbRecords, q)
          .slice(0, 7)
          .map((rec) => ({
            kind: 'db',
            id: rec.id,
            label: rec.record_label,
            appendix: rec.appendix,
            amount: Number(rec.total_amount || 0),
          }));
      } else {
        results = appState.localDrafts
          .map((draft, idx) => ({ draft, idx }))
          .filter(({ draft }) => (
            KEPT_FORM_IDS.indexOf(draft.formId) !== -1 &&
            searchMatchesText(localDraftSearchText(draft), q)
          ))
          .slice(0, 7)
          .map(({ draft, idx }) => {
            const def = getFormDef(draft.formId);
            return {
              kind: 'local',
              id: idx,
              label: draft.name || 'Untitled draft',
              appendix: def ? def.appendix : '',
              amount: 0,
            };
          });
      }
    } catch (_) {
      results = [];
    }
    if (seq !== sideSearchSeq) return;
    renderSideSearchResults(results);
  }

  function updateRecordsBadge() {
    if (appState.dbConnected) {
      els.recordsCount.textContent = String(appState.dbRecords.length);
    } else {
      els.recordsCount.textContent = String(
        appState.localDrafts.filter((d) => KEPT_FORM_IDS.indexOf(d.formId) !== -1).length
      );
    }
    updateDeletedCount();
    syncSideRecordsCount();
  }

  function updateDeletedCount() {
    if (!els.deletedRecordsCount) return;
    const count = appState.dbConnected ? appState.dbDeletedRecords.length : appState.deletedDrafts.length;
    els.deletedRecordsCount.textContent = String(count);
  }

  function updateRecordsViewButtons() {
    if (!els.deletedRecordsBtn) return;
    const deletedView = appState.recordsView === 'deleted';
    els.deletedRecordsBtn.classList.toggle('is-active', deletedView);
    if (els.recordsBreakdown) {
      els.recordsBreakdown.classList.toggle('is-muted', deletedView);
    }
    updateDeletedCount();
  }

  async function saveNewToDbOrLocal(label) {
    const def = getActiveFormDef();
    const state = getActiveState();
    if (appState.autoCalc && typeof def.recalculate === 'function') {
      def.recalculate(state);
    }

    if (appState.dbConnected) {
      const res = await cloud.insert(cloud.record(def, state, label));
      applyDbChange(res);
      appState.loadedRecordByForm[def.id] = { id: res.id, label };
      syncLinkedRefs(def.id, state);
      updateSaveButtonLabel();
      renderActiveForm();
      flashSaved('Saved #' + res.id);
      showToast('Saved record #' + res.id + ' to Supabase.', 'ok');
    } else {
      appState.localDrafts.unshift({
        name: label,
        formId: def.id,
        savedAt: new Date().toLocaleString(),
        data: clone(state),
      });
      persistLocalDrafts();
      flashSaved('Draft Saved');
      showToast('Saved local draft.', 'ok');
    }
  }

  async function updateLoadedInDb(label) {
    const def = getActiveFormDef();
    const loaded = appState.loadedRecordByForm[def.id];
    if (!appState.dbConnected || !loaded || !loaded.id) return;
    const state = getActiveState();
    if (appState.autoCalc && typeof def.recalculate === 'function') {
      def.recalculate(state);
    }

    const row = await cloud.update(loaded.id, cloud.record(def, state, label || loaded.label));
    applyDbChange(row);
    loaded.label = label || loaded.label;
    syncLinkedRefs(def.id, state);
    updateSaveButtonLabel();
    renderActiveForm();
    flashSaved('Updated #' + loaded.id);
    showToast('Updated record #' + loaded.id + ' in Supabase.', 'ok');
  }

  function renderRecordsBreakdown() {
    if (!els.recordsBreakdown) return;
    const dbSource = appState.dbRecords;
    const source = appState.dbConnected
      ? dbSource.map((r) => r.form_id)
      : appState.localDrafts
          .filter((d) => KEPT_FORM_IDS.indexOf(d.formId) !== -1)
          .map((d) => d.formId);

    const counts = {};
    KEPT_FORM_IDS.forEach((id) => { counts[id] = 0; });
    source.forEach((fid) => {
      if (fid in counts) counts[fid]++;
    });

    const activeFilter = els.recordsFilterSelect.value;
    const pills = [
      '<button type="button" class="records-filter-pill' + (activeFilter === '' ? ' active' : '') + '" data-filter-form="">All (' + source.length + ')</button>',
    ].concat(
      formsList.map((f) => {
        const shortLabel = f.appendix.replace('Appendix ', 'App. ');
        const isActive = activeFilter === f.id;
        return (
          '<button type="button" class="records-filter-pill' + (isActive ? ' active' : '') + '" data-filter-form="' + esc(f.id) + '">' +
          esc(shortLabel) + ' (' + (counts[f.id] || 0) + ')' +
          '</button>'
        );
      })
    );
    els.recordsBreakdown.innerHTML = pills.join('');
  }

  function renderRecordsList() {
    renderRecordsBreakdown();
    updateRecordsViewButtons();
    if (appState.recordsView === 'deleted') {
      renderDeletedRecordsList();
      return;
    }
    if (appState.dbConnected) {
      const list = filteredRecords(appState.dbRecords, els.recordsSearchInput.value.trim(), els.recordsFilterSelect.value);
      if (!list.length) {
        els.recordsList.innerHTML =
          '<div class="empty-state">No matching records in Supabase. Click <strong>Save as New</strong> or <strong>Import File</strong> to add records.</div>';
        return;
      }
      els.recordsList.innerHTML = list
        .map((rec) => {
          const amtNum = Number(rec.total_amount || 0);
          const amtText = amtNum > 0 ? ' &bull; â‚±' + amtNum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
          return (
            '<div class="draft-item">' +
            '<div>' +
            '<div class="draft-meta-title">#' + rec.id + ' &mdash; ' + esc(rec.record_label) + '</div>' +
            '<div class="draft-meta-sub">' +
            esc(rec.appendix + ' (' + rec.form_title + ')') +
            (rec.reference_no ? ' &bull; Ref: ' + esc(rec.reference_no) : '') +
            amtText +
            ' &bull; ' + esc(rec.updated_at || '') +
            '</div>' +
            '</div>' +
            '<div class="draft-actions">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-load-db="' + rec.id + '">Load</button>' +
            '<button type="button" class="btn btn-danger-outline btn-sm" data-del-db="' + rec.id + '">Delete</button>' +
            '</div>' +
            '</div>'
          );
        })
        .join('');
      return;
    }

    const q = els.recordsSearchInput.value.trim().toLowerCase();
    const f = els.recordsFilterSelect.value;
    const filtered = appState.localDrafts
      .map((d, idx) => ({ d, idx }))
      .filter(({ d }) => {
        if (KEPT_FORM_IDS.indexOf(d.formId) === -1) return false;
        if (f && d.formId !== f) return false;
        if (!q) return true;
        return searchMatchesText(localDraftSearchText(d), q);
      });

    if (filtered.length === 0) {
      els.recordsList.innerHTML =
        '<div class="empty-state">No saved local drafts match your search.</div>';
      return;
    }

    els.recordsList.innerHTML = filtered
      .map(({ d, idx }) => {
        const def = getFormDef(d.formId);
        const label = def ? def.appendix + ' â€” ' + def.title : d.formId;
        const amtRaw = (d.data && (d.data.grandTotal || d.data.amountDue || d.data.totalAmount || d.data.totalDebit)) || '';
        const amtText = amtRaw ? ' &bull; â‚±' + esc(String(amtRaw)) : '';
        return (
          '<div class="draft-item">' +
          '<div>' +
          '<div class="draft-meta-title">' + esc(d.name) + '</div>' +
          '<div class="draft-meta-sub">' + esc(label) + amtText + ' &bull; ' + esc(d.savedAt) + '</div>' +
          '</div>' +
          '<div class="draft-actions">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-load-local="' + idx + '">Load</button>' +
          '<button type="button" class="btn btn-danger-outline btn-sm" data-del-local="' + idx + '">Delete</button>' +
          '</div>' +
          '</div>'
        );
      })
      .join('');
  }

  function renderDeletedRecordsList() {
    const q = els.recordsSearchInput.value.trim().toLowerCase();
    const f = els.recordsFilterSelect.value;

    if (appState.dbConnected) {
      const list = filteredRecords(appState.dbDeletedRecords, q, f);
      if (!list.length) {
        els.recordsList.innerHTML =
          '<div class="empty-state">No recently deleted records.</div>';
        return;
      }
      els.recordsList.innerHTML = list
        .map((rec) => {
          const amtNum = Number(rec.total_amount || 0);
          const amtText = amtNum > 0 ? ' &bull; \u20B1' + amtNum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
          return (
            '<div class="draft-item is-deleted">' +
            '<div>' +
            '<div class="draft-meta-title">#' + rec.id + ' &mdash; ' + esc(rec.record_label) + '</div>' +
            '<div class="draft-meta-sub">' +
            esc(rec.appendix + ' (' + rec.form_title + ')') +
            amtText +
            ' &bull; Deleted ' + esc(rec.deleted_at || '') +
            '</div>' +
            '</div>' +
            '<div class="draft-actions">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-restore-db="' + rec.id + '">Restore</button>' +
            '<button type="button" class="btn btn-danger-outline btn-sm" data-purge-db="' + rec.id + '">Delete Forever</button>' +
            '</div>' +
            '</div>'
          );
        })
        .join('');
      return;
    }

    const filtered = appState.deletedDrafts
      .map((d, idx) => ({ d, idx }))
      .filter(({ d }) => {
        if (KEPT_FORM_IDS.indexOf(d.formId) === -1) return false;
        if (f && d.formId !== f) return false;
        if (!q) return true;
        return searchMatchesText(localDraftSearchText(d), q);
      });

    if (!filtered.length) {
      els.recordsList.innerHTML =
        '<div class="empty-state">No recently deleted drafts.</div>';
      return;
    }

    els.recordsList.innerHTML = filtered
      .map(({ d, idx }) => {
        const def = getFormDef(d.formId);
        const label = def ? def.appendix + ' \u2014 ' + def.title : d.formId;
        const amtRaw = (d.data && (d.data.grandTotal || d.data.amountDue || d.data.totalAmount || d.data.totalDebit)) || '';
        const amtText = amtRaw ? ' &bull; \u20B1' + esc(String(amtRaw)) : '';
        return (
          '<div class="draft-item is-deleted">' +
          '<div>' +
          '<div class="draft-meta-title">' + esc(d.name) + '</div>' +
          '<div class="draft-meta-sub">' + esc(label) + amtText + ' &bull; Deleted ' + esc(d.deletedAt || '') + '</div>' +
          '</div>' +
          '<div class="draft-actions">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-restore-local="' + idx + '">Restore</button>' +
          '<button type="button" class="btn btn-danger-outline btn-sm" data-purge-local="' + idx + '">Delete Forever</button>' +
          '</div>' +
          '</div>'
        );
      })
      .join('');
  }

  function openRecordsModal(focusLabel) {
    const def = getActiveFormDef();
    const state = getActiveState();
    const loaded = appState.loadedRecordByForm[def.id];

    els.recordLabelInput.value = loaded && loaded.label ? loaded.label : suggestRecordLabel(def, state);
    els.updateRecordBtn.hidden = !(appState.dbConnected && loaded && loaded.id);
    if (!els.updateRecordBtn.hidden) {
      els.updateRecordBtn.textContent = 'Update #' + loaded.id;
    }

    els.recordLabelInput.parentElement.hidden = def.id === 'dashboard';
    els.recordsModal.hidden = false;
    appState.recordsView = 'active';
    updateRecordsViewButtons();
    if (focusLabel) {
      setTimeout(() => {
        els.recordLabelInput.focus();
        els.recordLabelInput.select();
      }, 30);
    }

    if (appState.dbConnected) {
      renderRecordsList();
      fetchDbRecords().then(renderRecordsList).catch((err) => showToast('Refresh failed: ' + err.message, 'error'));
    } else {
      renderRecordsList();
    }
  }

  function bindEvents() {
    els.formNav.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-form-id]');
      if (!btn) return;
      appState.activeFormId = btn.getAttribute('data-form-id');
      persistStates();
      renderActiveForm();
      els.sidebar.classList.remove('open');
    });

    els.openSidebarBtn.addEventListener('click', () => els.sidebar.classList.add('open'));
    els.closeSidebarBtn.addEventListener('click', () => els.sidebar.classList.remove('open'));

    els.formContainer.addEventListener('input', handleFormInput);
    els.formContainer.addEventListener('change', handleFormInput);

    els.formContainer.addEventListener('click', (e) => {
      if (isCurrentFormLocked()) return;
      const delBtn = e.target.closest('[data-del-table]');
      if (delBtn) {
        const tableKey = delBtn.getAttribute('data-del-table');
        const idx = Number(delBtn.getAttribute('data-del-idx'));
        removeRowFromTable(tableKey, idx);
        return;
      }

      const addBtn = e.target.closest('[data-add-table]');
      if (addBtn) {
        addRowsToTable(addBtn.getAttribute('data-add-table'), 1);
      }
    });

    els.formContainer.addEventListener('click', (e) => {
      const openBtn = e.target.closest('[data-form-id]');
      if (openBtn) {
        appState.activeFormId = openBtn.getAttribute('data-form-id');
        persistStates();
        renderActiveForm();
        els.sidebar.classList.remove('open');
        return;
      }


      const recordBtn = e.target.closest('[data-open-record]');
      if (recordBtn) {
        const id = Number(recordBtn.getAttribute('data-open-record'));
        recordBtn.classList.add('is-loading');
        loadDbRecord(id)
          .catch((err) => showToast('Load failed: ' + err.message, 'error'))
          .finally(() => recordBtn.classList.remove('is-loading'));
        return;
      }

      const localBtn = e.target.closest('[data-open-local-record]');
      if (localBtn) {
        const idx = Number(localBtn.getAttribute('data-open-local-record'));
        const draft = appState.localDrafts[idx];
        if (!draft || !getFormDef(draft.formId)) return;
        const def = getFormDef(draft.formId);
        appState.statesByForm[def.id] = Object.assign(
          def.createInitialState(),
          clone(draft.data)
        );
        appState.lockedByForm[def.id] = false;
        appState.activeFormId = def.id;
        persistStates();
        renderActiveForm();
        showToast('Loaded ' + draft.name + '.', 'ok');
      }
    });

    els.paperSizeSelect.addEventListener('change', () => {
      const def = getActiveFormDef();
      appState.pagePrefsByForm[def.id] = {
        paper: els.paperSizeSelect.value,
        orientation: els.orientationSelect.value,
      };
      updatePageSetup();
    });

    els.orientationSelect.addEventListener('change', () => {
      const def = getActiveFormDef();
      appState.pagePrefsByForm[def.id] = {
        paper: els.paperSizeSelect.value,
        orientation: els.orientationSelect.value,
      };
      updatePageSetup();
    });

    els.autoCalcToggle.addEventListener('change', () => {
      appState.autoCalc = els.autoCalcToggle.checked;
      renderActiveForm();
    });

    els.loadSampleBtn.addEventListener('click', () => {
      if (appState.activeFormId === 'dashboard') {
        formsList.forEach((def) => {
          if (!appState.lockedByForm[def.id] && sampleMap[def.id]) {
            appState.statesByForm[def.id] = mergeSampleIntoState(def, sampleMap[def.id]);
            delete appState.loadedRecordByForm[def.id];
          }
        });
        if (!appState.dbConnected && sampleRecords.length) {
          seedLocalSampleRecords({ silent: true, updateExisting: true });
        }
        persistStates();
        renderDashboard();
        flashSaved('Samples Loaded');
        showToast(cloud ? 'Samples loaded. Save each form to add it to Supabase.' : 'Loaded samples into forms and local Records.', 'ok');
        return;
      }

      if (isCurrentFormLocked()) return;
      const def = getActiveFormDef();
      const sets = Array.isArray(sampleSets[def.id]) && sampleSets[def.id].length ? sampleSets[def.id] : null;
      if (sets) {
        const nextIdx = ((sampleCursorByForm[def.id] ?? -1) + 1) % sets.length;
        sampleCursorByForm[def.id] = nextIdx;
        const chosen = sets[nextIdx];
        appState.statesByForm[def.id] = mergeSampleIntoState(def, chosen.data);
        delete appState.loadedRecordByForm[def.id];
        persistStates();
        renderActiveForm();
        flashSaved('Sample ' + (nextIdx + 1) + '/' + sets.length);
        showToast('Loaded Sample ' + (nextIdx + 1) + ' of ' + sets.length + ': ' + chosen.label, 'ok');
        return;
      }

      const sample = sampleMap[def.id];
      if (!sample) {
        showToast('No sample preset found for ' + def.appendix, 'warn');
        return;
      }
      appState.statesByForm[def.id] = mergeSampleIntoState(def, sample);
      delete appState.loadedRecordByForm[def.id];
      persistStates();
      renderActiveForm();
      flashSaved('Sample Loaded');
      showToast('Loaded sample data for ' + def.appendix + '.', 'ok');
    });

    els.saveRecordBtn.addEventListener('click', async () => {
      const def = getActiveFormDef();
      const loaded = appState.loadedRecordByForm[def.id];
      try {
        if (appState.dbConnected && loaded && loaded.id) {
          await updateLoadedInDb(loaded.label);
        } else {
          openRecordsModal(true);
        }
      } catch (err) {
        showToast('Save error: ' + err.message, 'error');
      }
    });

    els.clearFormBtn.addEventListener('click', () => {
      if (isCurrentFormLocked()) return;
      const def = getActiveFormDef();
      if (!confirm('Clear all fields in ' + def.appendix + ' (' + def.title + ')?')) return;
      appState.statesByForm[def.id] = def.createInitialState();
      delete appState.loadedRecordByForm[def.id];
      persistStates();
      renderActiveForm();
      showToast('Cleared ' + def.appendix + '.', 'ok');
    });

    els.unlockEditBtn.addEventListener('click', () => {
      if (isCurrentFormLocked()) {
        appState.lockedByForm[appState.activeFormId] = false;
        persistStates();
        renderActiveForm();
        showToast('Form unlocked for editing.', 'ok');
      } else {
        appState.lockedByForm[appState.activeFormId] = true;
        persistStates();
        resizeAllTextareas();
        applyPdfLockState();
        showToast('Form locked for PDF / read-only editing.', 'warn');
      }
    });

    const originalTitle = document.title;
    window.addEventListener('beforeprint', () => {
      // Blank title prevents the browser from printing date/title in the PDF header.
      document.title = ' ';
    });
    window.addEventListener('afterprint', () => {
      document.title = originalTitle;
    });

    els.printPdfBtn.addEventListener('click', () => {
      appState.lockedByForm[appState.activeFormId] = true;
      persistStates();
      resizeAllTextareas();
      applyPdfLockState();
      showToast('Form locked as Read-Only for PDF.', 'warn');
      requestAnimationFrame(() => {
        window.print();
      });
    });

    // ---------- Sidebar Quick Actions ----------
    function requireOpenForm() {
      if (appState.activeFormId === 'dashboard') {
        showToast('Open a form first, then use this action.', 'warn');
        return false;
      }
      return true;
    }

    function closeSidebarOnMobile() {
      els.sidebar.classList.remove('open');
    }

    if (els.sideRecordsBtn) {
      els.sideRecordsBtn.addEventListener('click', () => {
        openRecordsModal(false);
        closeSidebarOnMobile();
      });
    }

    if (els.sideLoadSampleBtn) {
      els.sideLoadSampleBtn.addEventListener('click', () => {
        closeSidebarOnMobile();
        els.loadSampleBtn.click();
      });
    }

    if (els.sideSaveRecordBtn) {
      els.sideSaveRecordBtn.addEventListener('click', () => {
        if (!requireOpenForm()) return;
        closeSidebarOnMobile();
        els.saveRecordBtn.click();
      });
    }

    if (els.sidePrintBtn) {
      els.sidePrintBtn.addEventListener('click', () => {
        if (!requireOpenForm()) return;
        closeSidebarOnMobile();
        els.printPdfBtn.click();
      });
    }

    function downloadTextFile(filename, content, mimeType) {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    }

    function csvCell(val) {
      const s = String(val === null || val === undefined ? '' : val);
      return '"' + s.replace(/"/g, '""') + '"';
    }

    function parseCsvLines(text) {
      const rows = [];
      let row = [];
      let cell = '';
      let inQuotes = false;
      const clean = String(text || '').replace(/^\uFEFF/, '');
      for (let i = 0; i < clean.length; i++) {
        const ch = clean[i];
        if (inQuotes) {
          if (ch === '"' && clean[i + 1] === '"') {
            cell += '"';
            i++;
          } else if (ch === '"') {
            inQuotes = false;
          } else {
            cell += ch;
          }
        } else if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(cell);
          cell = '';
        } else if (ch === '\r' || ch === '\n') {
          if (ch === '\r' && clean[i + 1] === '\n') i++;
          row.push(cell);
          if (row.some((v) => v.trim() !== '')) rows.push(row);
          row = [];
          cell = '';
        } else {
          cell += ch;
        }
      }
      if (cell.length || row.length) {
        row.push(cell);
        if (row.some((v) => v.trim() !== '')) rows.push(row);
      }
      return rows;
    }

    function detectFormIdFromData(obj) {
      if (!obj || typeof obj !== 'object') return null;
      if (obj.poNo || obj.supplier) return 'appendix61';
      if (obj.prNo || obj.officeSection) return 'appendix60';
      if (obj.dvNo || obj.payee || obj.accountingRows) return 'appendix32';

      return null;
    }

    async function exportFullBackup() {
      let exportedRecords = [];
      if (appState.dbConnected) {
        await fetchDbRecords();
        exportedRecords = appState.dbRecords.map((row) => ({
          formId: row.form_id,
          label: row.record_label,
          savedAt: row.record_date || row.updated_at,
          data: row.data,
        }));
      } else {
        exportedRecords = appState.localDrafts
          .filter((d) => KEPT_FORM_IDS.indexOf(d.formId) !== -1)
          .map((d) => clone(d));
      }

      const payload = {
        type: 'nexus-gam-backup',
        version: 2,
        exportedAt: new Date().toISOString(),
        statesByForm: appState.statesByForm,
        records: exportedRecords,
      };
      const stamp = new Date().toISOString().slice(0, 10);
      downloadTextFile('nexus-gam-backup-' + stamp + '.json', JSON.stringify(payload, null, 2), 'application/json');
      showToast('Exported full backup (' + exportedRecords.length + ' records & all forms).', 'ok');
    }

    function exportRecordsCsv() {
      const f = els.recordsFilterSelect.value;
      const q = els.recordsSearchInput.value.trim().toLowerCase();
      let rows;
      if (appState.dbConnected) {
        rows = filteredRecords(appState.dbRecords, q, f).map((r) => ({
          label: r.record_label,
          appendix: r.appendix,
          title: r.form_title,
          ref: r.reference_no,
          party: r.payee_or_party,
          date: r.record_date,
          amount: r.total_amount,
        }));
      } else {
        rows = appState.localDrafts
          .filter((d) => {
            if (KEPT_FORM_IDS.indexOf(d.formId) === -1) return false;
            if (f && d.formId !== f) return false;
            if (!q) return true;
            return searchMatchesText(localDraftSearchText(d), q);
          })
          .map((d) => {
            const def = getFormDef(d.formId);
            const data = d.data || {};
            return {
              label: d.name,
              appendix: def ? def.appendix : d.formId,
              title: def ? def.title : '',
              ref: data.reportNo || data.poNo || data.prNo || data.dvNo || data.jevNo || '',
              party: data.supplier || data.payee || data.officeSection || '',
              date: data.date || data.periodCovered || d.savedAt || '',
              amount: data.grandTotal || data.amountDue || data.totalAmount || data.totalDebit || '',
            };
          });
      }

      const header = ['Record Label', 'Appendix', 'Form Title', 'Reference No.', 'Payee / Party', 'Date / Period', 'Amount'];
      const lines = [header.map(csvCell).join(',')].concat(
        rows.map((r) => [r.label, r.appendix, r.title, r.ref, r.party, r.date, r.amount].map(csvCell).join(','))
      );
      const stamp = new Date().toISOString().slice(0, 10);
      downloadTextFile('nexus-gam-records-' + stamp + '.csv', '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
      showToast('Exported ' + rows.length + ' record(s) to CSV.', 'ok');
    }

    async function saveImportedRecordEntry(def, state, label) {
      if (appState.dbConnected) {
        applyDbChange(await cloud.insert(cloud.record(def, state, label)));
      } else {
        const exists = appState.localDrafts.some((d) => d.formId === def.id && d.name === label);
        if (!exists) {
          appState.localDrafts.unshift({
            name: label,
            formId: def.id,
            savedAt: state.date || new Date().toLocaleDateString(),
            data: clone(state),
          });
          persistLocalDrafts();
        }
      }
    }

    async function importBatchRecords(recordsArray) {
      let importedCount = 0;
      if (appState.dbConnected) {
        const payloadRecords = [];
        recordsArray.forEach((rec) => {
          const fid = rec.formId || rec.form_id;
          const def = getFormDef(fid);
          if (!def) return;
          // Accept a JSON export of the previous MySQL form_records table too.
          const data = rec.data ?? rec.form_data;
          const parsed = typeof data === 'string' ? JSON.parse(data) : data;
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('Missing form data for ' + def.appendix);
          }
          if (rec.deleted_at) return;
          const state = mergeSampleIntoState(def, parsed);
          const label = rec.label || rec.name || rec.record_label || suggestRecordLabel(def, state);
          payloadRecords.push(cloud.record(def, state, label));
        });
        if (payloadRecords.length) {
          importedCount = await cloud.importRows(payloadRecords);
          await fetchDbRecords();
        }
      } else {
        const existingKeys = new Set(
          appState.localDrafts.map((d) => String(d.formId || '') + '|' + String(d.name || ''))
        );
        for (let i = recordsArray.length - 1; i >= 0; i--) {
          const rec = recordsArray[i];
          const fid = rec.formId || rec.form_id;
          const def = getFormDef(fid);
          if (!def) continue;
          const state = mergeSampleIntoState(def, rec.data || {});
          const label = rec.label || rec.name || rec.record_label || suggestRecordLabel(def, state);
          const key = def.id + '|' + label;
          if (existingKeys.has(key)) continue;
          existingKeys.add(key);
          appState.localDrafts.unshift({
            name: label,
            formId: def.id,
            savedAt: rec.savedAt || state.date || new Date().toLocaleDateString(),
            data: state,
          });
          importedCount++;
        }
        if (importedCount > 0) persistLocalDrafts();
      }
      return importedCount;
    }

    els.exportJsonBtn.addEventListener('click', () => {
      if (appState.activeFormId === 'dashboard') {
        exportFullBackup().catch((err) => showToast('Export failed: ' + err.message, 'error'));
        return;
      }
      const def = getActiveFormDef();
      const state = getActiveState();
      const payload = {
        formId: def.id,
        appendix: def.appendix,
        title: def.title,
        exportedAt: new Date().toISOString(),
        data: state,
      };
      const refSlug = String(state.reportNo || state.poNo || state.prNo || state.dvNo || state.jevNo || '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-|-$/g, '');
      const filename = def.id + (refSlug ? '-' + refSlug : '') + '-' + new Date().toISOString().slice(0, 10) + '.json';
      downloadTextFile(filename, JSON.stringify(payload, null, 2), 'application/json');
      showToast('Exported ' + def.appendix + ' (' + def.title + ') as JSON for backup or sharing.', 'ok');
    });

    if (els.importRecordsBtn) {
      els.importRecordsBtn.addEventListener('click', () => {
        els.importFileInput.value = '';
        els.importFileInput.click();
      });
    }

    els.importJsonBtn.addEventListener('click', () => {
      if (appState.activeFormId !== 'dashboard' && isCurrentFormLocked()) return;
      els.importFileInput.value = '';
      els.importFileInput.click();
    });

    els.importFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const isCsv = /\.csv$/i.test(file.name);
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const text = String(reader.result || '');
          if (isCsv) {
            const rowsParsed = parseCsvLines(text);
            if (rowsParsed.length < 2) throw new Error('File has no data rows.');
            let headerIdx = 0;
            for (let i = 0; i < Math.min(rowsParsed.length, 10); i++) {
              const joined = (rowsParsed[i] || []).join(' ').toLowerCase();
              if (joined.includes('payee') || joined.includes('amount') || joined.includes('particular') || joined.includes('description') || joined.includes('quantity')) { headerIdx = i; break; }
            }
            const bodyRows = rowsParsed.slice(headerIdx + 1).filter((r) => (r || []).some((c) => String(c||'').trim() !== ''));
            if (appState.activeFormId === 'dashboard') throw new Error('Open a form first, then import the CSV data into it.');
            const def = getActiveFormDef();
            const state = getActiveState();
            if (Array.isArray(state.items)) {
              state.items = bodyRows.map((cols) => { const row = def.rowFactory(); Object.keys(row).forEach((key, idx) => { row[key] = cols[idx] !== undefined ? cols[idx] : ''; }); return row; });
              if (typeof def.recalculate === 'function') def.recalculate(state);
              persistStates(); renderActiveForm();
              showToast('Imported ' + bodyRows.length + ' row(s) from CSV into ' + def.appendix + '.', 'ok');
              return;
            }
            throw new Error('Active form does not accept imported rows.');
          }

          const parsed = JSON.parse(String(reader.result || ''));

          // 1. Full system backup or records list bundle
          const backupList = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsed.records)
              ? parsed.records
              : null;

          if (parsed && (parsed.type === 'nexus-gam-backup' || parsed.statesByForm || backupList)) {
            if (parsed.statesByForm && typeof parsed.statesByForm === 'object') {
              formsList.forEach((def) => {
                if (parsed.statesByForm[def.id]) {
                  appState.statesByForm[def.id] = mergeSampleIntoState(def, parsed.statesByForm[def.id]);
                  delete appState.loadedRecordByForm[def.id];
                  appState.lockedByForm[def.id] = false;
                }
              });
              persistStates();
            }
            const added = backupList ? await importBatchRecords(backupList) : 0;
            renderActiveForm();
            if (!els.recordsModal.hidden) renderRecordsList();
            showToast('Imported backup (' + added + ' new record(s) added to Records).', 'ok');
            return;
          }

          // 2. Single form JSON (wrapped { formId, data } or raw legacy form JSON)
          const rawData = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
          let targetId = parsed.formId && getFormDef(parsed.formId) ? parsed.formId : detectFormIdFromData(rawData);
          if (!targetId && appState.activeFormId !== 'dashboard' && getFormDef(appState.activeFormId)) {
            targetId = appState.activeFormId;
          }
          const def = getFormDef(targetId);
          if (!def) {
            throw new Error('Could not recognize which form this JSON belongs to.');
          }

          const merged = mergeSampleIntoState(def, rawData);
          appState.statesByForm[def.id] = merged;
          appState.lockedByForm[def.id] = false;
          delete appState.loadedRecordByForm[def.id];
          appState.activeFormId = def.id;
          persistStates();
          await saveImportedRecordEntry(def, merged, 'Imported â€” ' + suggestRecordLabel(def, merged));
          renderActiveForm();
          if (!els.recordsModal.hidden) renderRecordsList();
          showToast('Imported into ' + def.appendix + ' and saved to Records.', 'ok');
        } catch (err) {
          showToast('Import failed: ' + err.message, 'error');
        }
      };
            reader.readAsText(file);
    });

    els.recordsBtn.addEventListener('click', () => openRecordsModal(false));

    els.deletedRecordsBtn.addEventListener('click', () => {
      appState.recordsView = appState.recordsView === 'deleted' ? 'active' : 'deleted';
      updateRecordsViewButtons();
      renderRecordsList();
    });

    els.sideSearchInput.addEventListener('input', () => {
      clearTimeout(sideSearchTimer);
      sideSearchTimer = setTimeout(runSideSearch, 240);
    });

    els.sideSearchInput.addEventListener('focus', () => {
      if (els.sideSearchInput.value.trim() && els.sideSearchResults.innerHTML) {
        els.sideSearchResults.hidden = false;
      }
    });

    els.sideSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        els.sideSearchResults.hidden = true;
        return;
      }
      if (e.key !== 'Enter') return;
      const q = els.sideSearchInput.value.trim();
      if (!q) return;
      e.preventDefault();
      clearTimeout(sideSearchTimer);
      openRecordsModal(false);
      els.recordsSearchInput.value = q;
      els.recordsSearchInput.focus();
      renderRecordsList();
      els.sideSearchResults.hidden = true;
    });

    els.sideSearchResults.addEventListener('click', async (e) => {
      const item = e.target.closest('[data-side-load]');
      if (item) {
        const kind = item.getAttribute('data-side-kind');
        const id = Number(item.getAttribute('data-side-load'));
        try {
          if (kind === 'local') {
            loadLocalDraft(id);
          } else {
            await loadDbRecord(id);
          }
          els.sideSearchResults.hidden = true;
        } catch (err) {
          showToast('Load failed: ' + err.message, 'error');
        }
        return;
      }
      if (e.target.closest('[data-side-all]')) {
        const q = els.sideSearchInput.value.trim();
        openRecordsModal(false);
        els.recordsSearchInput.value = q;
        els.recordsSearchInput.focus();
        renderRecordsList();
        els.sideSearchResults.hidden = true;
      }
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.sidebar-search')) {
        els.sideSearchResults.hidden = true;
      }
    });

    els.closeRecordsModalBtn.addEventListener('click', () => {
      els.recordsModal.hidden = true;
    });
    els.recordsModal.addEventListener('click', (e) => {
      if (e.target === els.recordsModal) {
        els.recordsModal.hidden = true;
        return;
      }
      const pill = e.target.closest('[data-filter-form]');
      if (pill) {
        appState.recordsView = 'active';
        updateRecordsViewButtons();
        els.recordsFilterSelect.value = pill.getAttribute('data-filter-form') || '';
        renderRecordsList();
      }
    });

    let searchTimer = null;
    els.recordsSearchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        renderRecordsList();
      }, 220);
    });

    els.recordsFilterSelect.addEventListener('change', () => {
      renderRecordsList();
    });

    els.saveNewRecordBtn.addEventListener('click', async () => {
      const label = els.recordLabelInput.value.trim();
      if (!label) {
        showToast('Please enter a record label.', 'warn');
        els.recordLabelInput.focus();
        return;
      }
      try {
        await saveNewToDbOrLocal(label);
        renderRecordsList();
        els.updateRecordBtn.hidden = !appState.dbConnected;
        const loaded = appState.loadedRecordByForm[appState.activeFormId];
        if (loaded && loaded.id) {
          els.updateRecordBtn.textContent = 'Update #' + loaded.id;
        }
      } catch (err) {
        showToast('Save failed: ' + err.message, 'error');
      }
    });

    els.updateRecordBtn.addEventListener('click', async () => {
      const label = els.recordLabelInput.value.trim();
      try {
        await updateLoadedInDb(label);
        renderRecordsList();
      } catch (err) {
        showToast('Update failed: ' + err.message, 'error');
      }
    });

    els.recordsList.addEventListener('click', async (e) => {
      const loadDbBtn = e.target.closest('[data-load-db]');
      if (loadDbBtn) {
        const id = Number(loadDbBtn.getAttribute('data-load-db'));
        try {
          await loadDbRecord(id);
        } catch (err) {
          showToast('Load failed: ' + err.message, 'error');
        }
        return;
      }

      const delDbBtn = e.target.closest('[data-del-db]');
      if (delDbBtn) {
        const id = Number(delDbBtn.getAttribute('data-del-db'));
        if (!confirm('Move Supabase record #' + id + ' to Recently Deleted?')) return;
        try {
          applyDbChange(await cloud.trash(id));
          Object.keys(appState.loadedRecordByForm).forEach((fid) => {
            if (appState.loadedRecordByForm[fid].id === id) {
              delete appState.loadedRecordByForm[fid];
            }
          });
          persistStates();
          updateSaveButtonLabel();
          renderRecordsList();
          showToast('Moved record #' + id + ' to Recently Deleted.', 'ok');
        } catch (err) {
          showToast('Delete failed: ' + err.message, 'error');
        }
        return;
      }

      const restoreDbBtn = e.target.closest('[data-restore-db]');
      if (restoreDbBtn) {
        const id = Number(restoreDbBtn.getAttribute('data-restore-db'));
        try {
          applyDbChange(await cloud.restore(id));
          renderRecordsList();
          showToast('Restored record #' + id + '.', 'ok');
        } catch (err) {
          showToast('Restore failed: ' + err.message, 'error');
        }
        return;
      }

      const purgeDbBtn = e.target.closest('[data-purge-db]');
      if (purgeDbBtn) {
        const id = Number(purgeDbBtn.getAttribute('data-purge-db'));
        if (!confirm('Permanently delete Supabase record #' + id + '? This cannot be undone.')) return;
        try {
          applyDbChange(await cloud.purge(id), true);
          renderRecordsList();
          showToast('Record #' + id + ' permanently deleted.', 'ok');
        } catch (err) {
          showToast('Permanent delete failed: ' + err.message, 'error');
        }
        return;
      }

      const loadLocalBtn = e.target.closest('[data-load-local]');
      if (loadLocalBtn) {
        const idx = Number(loadLocalBtn.getAttribute('data-load-local'));
        loadLocalDraft(idx);
        return;
      }

      const delLocalBtn = e.target.closest('[data-del-local]');
      if (delLocalBtn) {
        const idx = Number(delLocalBtn.getAttribute('data-del-local'));
        const draft = appState.localDrafts[idx];
        if (!draft) return;
        appState.localDrafts.splice(idx, 1);
        appState.deletedDrafts.unshift(Object.assign({}, draft, { deletedAt: new Date().toLocaleString() }));
        persistLocalDrafts();
        persistDeletedDrafts();
        renderRecordsList();
        showToast('Moved local draft to Recently Deleted.', 'ok');
        return;
      }

      const restoreLocalBtn = e.target.closest('[data-restore-local]');
      if (restoreLocalBtn) {
        const idx = Number(restoreLocalBtn.getAttribute('data-restore-local'));
        const draft = appState.deletedDrafts[idx];
        if (!draft) return;
        appState.deletedDrafts.splice(idx, 1);
        const restored = Object.assign({}, draft);
        delete restored.deletedAt;
        appState.localDrafts.unshift(restored);
        persistLocalDrafts();
        persistDeletedDrafts();
        renderRecordsList();
        showToast('Restored local draft.', 'ok');
        return;
      }

      const purgeLocalBtn = e.target.closest('[data-purge-local]');
      if (purgeLocalBtn) {
        const idx = Number(purgeLocalBtn.getAttribute('data-purge-local'));
        if (!confirm('Permanently delete this draft? This cannot be undone.')) return;
        appState.deletedDrafts.splice(idx, 1);
        persistDeletedDrafts();
        renderRecordsList();
        showToast('Draft permanently deleted.', 'ok');
      }
    });
  }

  async function init() {
    cloud = await global.setupAccount();
    appState.dbConnected = Boolean(cloud);
    els.recordsModalSub.textContent = cloud
      ? 'Your private Supabase records'
      : 'Local drafts saved in this browser';
    if (cloud) els.saveIndicator.title = 'Tab draft only. Use Save to DB to store changes in Supabase.';
    populateFilterDropdown();
    loadStorage();
    global.addEventListener('pagehide', flushStatePersistence);
    updateRecordsBadge();
    bindEvents();
    renderActiveForm();
    if (cloud) {
      try {
        await fetchDbRecords();
      } catch (err) {
        showToast('Supabase unavailable. Open Records to retry. ' + err.message, 'error');
      }
    }
  }

  init();
})(window);


