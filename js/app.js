(async function (global) {
  'use strict';

  const cloud = await global.setupAccount();
  if (!cloud) return;

  const formsList = global.GAM_FORMS;
  const FORM_IDS = formsList.map(form => form.id);
  const sampleMap = global.GAM_SAMPLE_DATA || {};
  const sampleSets = global.GAM_SAMPLE_SETS || {};
  const sampleCursorByForm = {};
  const { autoResizeTextarea, esc, formatNumberInputWithCaret, formatMoneyInput } = global.GamUtils;

  const els = {
    optionsBtn: document.getElementById('optionsBtn'),
    workspaceBar: document.getElementById('workspaceBar'),
    sidebar: document.getElementById('sidebar'),
    formNav: document.getElementById('formNav'),
    openSidebarBtn: document.getElementById('openSidebarBtn'),
    closeSidebarBtn: document.getElementById('closeSidebarBtn'),
    toolbarAppendix: document.getElementById('toolbarAppendix'),
    toolbarTitle: document.getElementById('toolbarTitle'),
    saveIndicator: document.getElementById('saveIndicator'),
    dbStatusBadge: document.getElementById('dbStatusBadge'),
    paperSizeSelect: document.getElementById('paperSizeSelect'),
    orientationSelect: document.getElementById('orientationSelect'),
    autoCalcToggle: document.getElementById('autoCalcToggle'),
    loadSampleBtn: document.getElementById('loadSampleBtn'),
    saveRecordBtn: document.getElementById('saveRecordBtn'),
    recordsBtn: document.getElementById('recordsBtn'),
    recordsCount: document.getElementById('recordsCount'),
    sideSearchInput: document.getElementById('sideSearchInput'),
    sideSearchResults: document.getElementById('sideSearchResults'),
    exportJsonBtn: document.getElementById('exportJsonBtn'),
    importJsonBtn: document.getElementById('importJsonBtn'),
    importFileInput: document.getElementById('importFileInput'),
    clearFormBtn: document.getElementById('clearFormBtn'),
    unlockEditBtn: document.getElementById('unlockEditBtn'),
    printPdfBtn: document.getElementById('printPdfBtn'),
    statusBar: document.getElementById('statusBar'),
    formPayment: document.getElementById('formPayment'),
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
    ownerFilter: document.getElementById('ownerFilter'),
    paymentFilter: document.getElementById('paymentFilter'),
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
    pagePrefsByForm: {},
    lockedByForm: {},
    dbRecords: [],
    dbDeletedRecords: [],
    recordsView: 'active',
    loadedRecordByForm: {},
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  let revision;
  let dirty = false;
  let saveTimer;
  let saving;

  function draftStatus(label, failure = '') {
    els.saveIndicator.textContent = label;
    els.saveIndicator.disabled = !failure;
    els.saveIndicator.title = failure || 'Drafts and settings are saved to Supabase.';
    if (failure) showToast(failure, 'error');
  }

  async function loadWorkspace() {
    try {
      const row = await cloud.loadWorkspace();
      const draft = row?.draft || {};
      appState.statesByForm = draft.statesByForm || {};
      appState.loadedRecordByForm = draft.loadedRecordByForm || {};
      if (!cloud.isAdmin) {
        for (const id of FORM_IDS) {
          if (editingAnotherOwner(id)) {
            delete appState.loadedRecordByForm[id];
            delete appState.statesByForm[id];
          }
        }
      }
      appState.lockedByForm = draft.lockedByForm || {};
      appState.pagePrefsByForm = draft.pagePrefsByForm || {};
      appState.autoCalc = draft.autoCalc !== false;
      els.autoCalcToggle.checked = appState.autoCalc;
      if (!cloud.newLogin && getFormDef(draft.activeFormId)) appState.activeFormId = draft.activeFormId;
      revision = row?.revision || 0;
      draftStatus(row ? 'Draft saved' : 'Autosave on');
    } catch (err) {
      draftStatus('Drafts unavailable', 'Unable to load Supabase drafts. ' + err.message);
    }
  }

  // Queue edits made during a write. Each update must match the last server revision.
  async function savePending() {
    try {
      while (dirty && !cloud.signedOut) {
        if (revision === undefined) {
          const row = await cloud.loadWorkspace();
          if (row) throw new Error('A cloud draft exists. Export current edits before reloading.');
          revision = 0;
        }
        const { statesByForm, loadedRecordByForm, lockedByForm, pagePrefsByForm, autoCalc, activeFormId } = appState;
        const snapshot = clone({ statesByForm, loadedRecordByForm, lockedByForm, pagePrefsByForm, autoCalc, activeFormId });
        dirty = false;
        revision = await cloud.saveWorkspace(snapshot, revision);
      }
      draftStatus('Draft saved');
      return true;
    } catch (err) {
      dirty = true;
      draftStatus('Unsaved · Retry', err.message || 'Could not save your draft.');
      return false;
    }
  }

  function flush() {
    clearTimeout(saveTimer);
    if (saving) return saving;
    if (!dirty || cloud.signedOut) return Promise.resolve(true);
    saving = savePending().finally(() => { saving = null; });
    return saving;
  }

  function persistStates(options = {}) {
    dirty = true;
    draftStatus('Saving…');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, options.debounce ? 400 : 0);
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
    const locked = appState.activeFormId !== 'dashboard' && isCurrentFormLocked();
    els.paperSheet.classList.toggle('pdf-locked-sheet', locked);
    els.optionsBtn.querySelector('span').textContent = locked ? 'Locked' : 'Options';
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

  function renderNav() {
    const links = document.getElementById('formLinks');
    if (!links.childElementCount) {
      links.innerHTML = formsList.map(form =>
        '<button type="button" class="nav-item" data-form-id="' + form.id + '">' +
        '<span class="form-icon" aria-hidden="true">' + getFormVisual(form.id).icon + '</span>' +
        '<span class="nav-item-title">' + esc(form.title) + '</span>' +
        '<span class="nav-appx" title="' + esc(form.appendix) + '">' + esc(form.appendix.replace('Appendix ', '')) + '</span>' +
        '</button>').join('');
    }
    els.workspaceBar.classList.toggle('is-dashboard', appState.activeFormId === 'dashboard');
    els.formNav.querySelectorAll('[data-form-id]').forEach(btn => {
      const current = btn.dataset.formId === appState.activeFormId;
      btn.classList.toggle('active', current);
      if (current) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
  }

  function populateFilterDropdown() {
    els.recordsFilterSelect.innerHTML =
      '<option value="">All Forms</option>' +
      formsList
        .map((f) => '<option value="' + f.id + '">' + esc(f.appendix + ' — ' + f.title) + '</option>')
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

    els.dynamicPageStyle.textContent =
      '@page { size: ' + prefs.paper + ' ' + prefs.orientation + '; margin: 0; }';
  }

  function fitPrintPage(page, content) {
    const { width, height } = page.getBoundingClientRect();
    // Find the widest usable text size. Reflow at each trial width so a
    // wrapped description can use fewer lines before reducing the font.
    const measure = scale => {
      content.style.width = (width / scale) + 'px';
      return content.getBoundingClientRect().height;
    };
    let scale = 1;
    const naturalHeight = measure(scale);
    if (naturalHeight > height) {
      let low = height / naturalHeight;
      let high = 1;
      for (let i = 0; i < 8; i++) {
        const mid = (low + high) / 2;
        if (measure(mid) * mid <= height) low = mid;
        else high = mid;
      }
      scale = low;
    }

    // Use spare space for writing in the line items. Only the print copy
    // changes, so blank lines never become new rows in a saved record.
    const space = height / scale - measure(scale);
    if (space > 0) {
      const rows = [...content.querySelectorAll('tbody > tr')];
      const entries = rows.filter(row => row.querySelector('[data-path^="items."]'));
      const targets = entries.length ? entries : rows;
      if (targets.length) {
        const extra = space / targets.length;
        const heights = targets.map(row => row.getBoundingClientRect().height);
        targets.forEach((row, i) => { row.style.height = (heights[i] + extra) + 'px'; });
      }
    }

    // Account for fractional table borders and rounding after layout.
    scale = Math.min(scale, height / content.getBoundingClientRect().height, width / content.scrollWidth);
    content.style.transform = 'scale(' + scale + ')';
  }

  const stampDate = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true,
  });
  const controlDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
  });

  // Preview a click immediately without changing the saved row or the print copy.
  const pendingPayments = new Map();

  const paymentIcons = {
    Unpaid: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    Paid: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.7 2.7L16 9"/>',
  };

  function paymentButtons(record) {
    const status = pendingPayments.get(record.id)?.status || cloud.paymentStatus(record.data);
    const busy = pendingPayments.has(record.id);
    const label = record.id ? 'Payment status for record #' + record.id : 'Draft payment status';
    return '<div class="payment-buttons" role="group" aria-label="' + label +
      '" aria-busy="' + busy + '" data-payment-id="' + (record.id || '') + '">' +
      ['Unpaid', 'Paid'].map(value =>
        '<button type="button" data-status="' + value + '" aria-pressed="' + (value === status) + '"' +
        (busy ? ' disabled' : '') + '>' +
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        paymentIcons[value] + '</svg>' + value + '</button>'
      ).join('') + '</div>';
  }

  function syncPaymentControls(record) {
    const saving = pendingPayments.has(record?.id);
    els.printPdfBtn.disabled = saving;
    els.formPayment.hidden = appState.activeFormId === 'dashboard';
    if (els.formPayment.hidden) {
      els.formPayment.replaceChildren();
      return;
    }
    const detail = saving ? 'Saving…' : !record ? 'Unavailable' : record.id ? 'Record #' + record.id : 'Draft';
    const focused = els.formPayment.querySelector('button:focus-visible')?.dataset.status;
    els.formPayment.innerHTML = '<span class="payment-label">Payment<small>' + detail + '</small></span>' +
      (record ? paymentButtons(record) : '');
    if (focused) els.formPayment.querySelector('[data-status="' + focused + '"]')?.focus({ preventScroll: true });
  }

  // Saved records always use the database status, even if the workspace is stale.
  function syncPaidWatermark(sheet = els.paperSheet) {
    const form = appState.activeFormId;
    const id = appState.loadedRecordByForm[form]?.id;
    const record = id ? appState.dbRecords.find(row => row.id === id && row.form_id === form)
      : { data: appState.statesByForm[form] };
    if (sheet === els.paperSheet) syncPaymentControls(record);
    sheet.querySelector('.paid-watermark')?.remove();
    const pending = sheet === els.paperSheet && pendingPayments.get(id);
    if (!record || form === 'dashboard' || (pending?.status || cloud.paymentStatus(record.data)) !== 'Paid') return;
    const paid = new Date(pending?.paidAt || cloud.paidAt(record) || '');
    let code = 'DRAFT';
    if (id) {
      const created = record.created_at ? new Date(record.created_at) : paid;
      const day = controlDate.format(created).replaceAll('-', '');
      code = 'CTRL-' + form.replace(/^appendix/, '') + '-' + day + '-' + String(id).padStart(4, '0');
    }
    const stamp = document.createElement('span');
    stamp.className = 'paid-watermark';
    const title = document.createElement('strong');
    title.textContent = 'PAID';
    const meta = document.createElement('small');
    meta.textContent = Number.isFinite(paid.getTime()) ? code + ' • ' + stampDate.format(paid) : code;
    stamp.append(title, meta);
    sheet.append(stamp);
  }

  // Measure an independent, printable copy. Native inputs clip long values and
  // textarea heights on screen do not account for the different print width.
  function preparePrint() {
    document.querySelector('.print-copy')?.remove();
    if (appState.activeFormId === 'dashboard') return;
    const sizes = { A4: [210, 297], letter: [215.9, 279.4], legal: [215.9, 355.6] };
    let [width, height] = sizes[els.paperSizeSelect.value] || sizes.A4;
    if (els.orientationSelect.value === 'landscape') [width, height] = [height, width];
    const page = document.createElement('div');
    page.className = 'print-copy';
    page.classList.toggle('landscape', width > height);
    page.setAttribute('aria-hidden', 'true');
    // Keep the inset inside the sheet even with the browser's Margins: None.
    page.style.width = (width - 18) + 'mm';
    page.style.height = (height - 18) + 'mm';
    const copy = els.formContainer.cloneNode(true);
    copy.removeAttribute('id');
    copy.className = 'print-content';
    copy.querySelectorAll('.no-print, .row-action-col, .subtable-toolbar').forEach(el => el.remove());
    for (const field of copy.querySelectorAll('.f-input, .f-textarea')) {
      const value = document.createElement('span');
      value.className = field.className;
      value.dataset.path = field.dataset.path;
      value.textContent = field.value || '\u00a0';
      field.replaceWith(value);
    }
    page.append(copy);
    document.body.append(page);
    fitPrintPage(page, copy);
    syncPaidWatermark(page);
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
    if (loaded && loaded.id) {
      els.saveRecordBtn.textContent = 'Update #' + loaded.id;
      els.saveRecordBtn.title = 'Update loaded Supabase record: ' + loaded.label;
    } else {
      els.saveRecordBtn.textContent = 'Save to DB';
      els.saveRecordBtn.title = 'Save current form to Supabase';
    }
  }

  function resizeAllTextareas() {
    const areas = els.formContainer.querySelectorAll('textarea.f-textarea');
    areas.forEach(autoResizeTextarea);
  }


  function normalizeRef(v) {
    return String(v || '').trim().toLowerCase().replace(/s+/g, ' ');
  }

  function editingAnotherOwner(formId) {
    const owner = appState.loadedRecordByForm[formId]?.ownerId;
    return Boolean(owner && owner !== cloud.userId);
  }

  function ownerLabel(row) {
    if (!cloud.isAdmin) return '';
    return ' · ' + (cloud.ownerNames.get(row.owner_id) || row.owner_id || 'Unknown owner');
  }

  function findRecordByRef(formId, refValue) {
    const ref = normalizeRef(refValue);
    if (!ref) return null;
    const pool = (appState.dbRecords)
      .filter((r) => r.owner_id === cloud.userId && r.form_id === formId);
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
    const pool = appState.dbRecords;
    return pool.find((r) => String(r.id) === String(loaded.id)) || { id: loaded.id, form_id: formId, record_label: loaded.label };
  }

  function syncLinkedRefs(sourceFormId, sourceState) {
    // Never propagate references between different people's forms.
    if (FORM_IDS.some(editingAnotherOwner)) {
      persistStates();
      return;
    }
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
    syncPaidWatermark();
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
    appendix32: { code: 'DV', icon: '💳', accent: 'emerald', desc: 'Record payees, disbursements, accounting entries and approvals.' },
    appendix36: { code: 'JEV', icon: '📑', accent: 'violet', desc: 'Enter journal entries and check that debits and credits balance.' },
    appendix60: { code: 'PR', icon: '📝', accent: 'violet', desc: 'Request items with specifications, quantities and estimated costs.' },
    appendix61: { code: 'PO', icon: '📦', accent: 'blue', desc: 'Issue orders with supplier details, itemized costs and delivery terms.' },
    appendix44: { code: 'LR', icon: '📊', accent: 'emerald', desc: 'Reconcile cash advances against expenses, refunds and reimbursements.' },
    appendix58: { code: 'SC', icon: '📋', accent: 'blue', desc: 'Track quantities received, issued and remaining in stock.' },
    appendix57: { code: 'SLC', icon: '📈', accent: 'emerald', desc: 'Calculate the quantity, unit cost and value of supplies on hand.' },
    appendix5: { code: 'GL', icon: '📚', accent: 'blue', desc: 'Review debits, credits and running balances by account.' },
    appendix6: { code: 'SL', icon: '🗂️', accent: 'violet', desc: 'Track individual account balances and transaction references.' },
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
    unpaid:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    paid:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>',
  };

  function dashStat(label, value, tone, sub, icon, payment) {
    const tag = payment ? 'button' : 'div';
    return (
      '<' + tag + (payment ? ' type="button" data-payment-filter="' + payment + '"' : '') +
      ' class="dash-stat dash-stat-' + tone + '">' +
      '<span class="dash-stat-icon">' + (icon || '') + '</span>' +
      '<span class="dash-stat-body">' +
      '<span class="dash-stat-value">' + esc(String(value)) + '</span>' +
      '<span class="dash-stat-label">' + esc(label) + '</span>' +
      (sub ? '<span class="dash-stat-sub">' + esc(sub) + '</span>' : '') +
      '</span></' + tag + '>'
    );
  }

  function paymentBadge(rec) {
    const status = cloud.paymentStatus(rec.data);
    return '<span class="payment-status is-' + status.toLowerCase() + '">' + status + '</span>';
  }

  function buildDashboardHtml() {
    const recordCount = appState.dbRecords.length;
    const paid = appState.dbRecords.filter(rec => cloud.paymentStatus(rec.data) === 'Paid').length;

    const cards = formsList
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

    const recent = appState.dbRecords.slice(0, 6);
    const recentTotal = appState.dbRecords.length;
    const recentHtml = recent.length
      ? '<section class="dash-recent">' +
        '<div class="dash-section-head">' +
        '<h3>Recent Records</h3>' +
        '<span>' + recent.length + ' of ' + recentTotal + ' &bull; click to open</span>' +
        '</div>' +
        '<div class="dash-recent-list">' +
        recent
          .map((item) => {
            const rec = item;
            const visual = getFormVisual(rec.form_id);
            const appendix = String(rec.appendix || '').replace('Appendix ', 'App. ');
            const meta = [appendix, '#' + rec.id, rec.reference_no].filter(Boolean).join(' • ') + ownerLabel(rec);
            return (
              '<button type="button" class="dash-recent-item dash-accent-' + visual.accent + '" data-open-record="' + esc(String(rec.id)) + '">' +
              '<span class="dash-recent-icon">' + visual.icon + '</span>' +
              '<span class="dash-recent-main">' +
              '<span class="dash-recent-title">' + esc(rec.record_label || 'Untitled record') + '</span>' +
              '<span class="dash-recent-sub">' + esc(meta) + '</span>' +
              '</span>' +
              paymentBadge(rec) +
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
      '<div class="dash-eyebrow"><span class="dash-eyebrow-dot"></span>COA Forms Portal</div>' +
      '<div class="dash-date"><span class="dash-live-dot"></span>' + esc(today) + '</div>' +
      '</div>' +
      '<h2 class="dash-main-title">Document Dashboard</h2>' +
      '<p class="dash-subtitle">' + esc(greeting) + ' — everything you need to prepare, review, and print official COA forms.</p>' +
      '<div class="dash-stats">' +
      dashStat('Active forms', formsList.length, 'blue', 'Focused set', STAT_ICONS.forms) +
      dashStat('Saved records', recordCount, 'violet', cloud.isAdmin ? 'All accounts' : 'My records', STAT_ICONS.records) +
      dashStat('Paid', paid, 'emerald', 'View records →', STAT_ICONS.paid, 'Paid') +
      dashStat('Unpaid', recordCount - paid, 'amber', 'View records →', STAT_ICONS.unpaid, 'Unpaid') +
      '</div>' +
      '</section>' +
      '<div class="dash-section-head">' +
      '<h3>Available Forms</h3>' +
      '<span>' + formsList.length + ' official documents</span>' +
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
    if (els.sidebar) setSidebar(false);
  }

  function autoFillLinks(def, state) {
    if (editingAnotherOwner(def.id)) return;
    try {
      const prNo = String(state.prNo || '').trim();
      const poNo = String(state.poNo || '').trim();
      const dvNo = String(state.dvNo || '').trim();
      const pool = appState.dbRecords.filter((row) => row.owner_id === cloud.userId);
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
    syncPaidWatermark();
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
      state.serialNo ||
      state.reportNo ||
      state.poNo ||
      state.prNo ||
      state.dvNo ||
      state.jevNo ||
      state.slCode ||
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
    return parts.join(' — ');
  }

  // Keep complete records for linked references and keyword/amount search.
  let refreshSeq = 0;

  function setDbRecords(records) {
    refreshSeq++;
    els.dbStatusBadge.textContent = cloud.isAdmin ? 'Supabase · Admin' : 'Supabase · User';
    els.dbStatusBadge.className = 'db-badge db-supabase';
    els.recordsModalSub.textContent = cloud.isAdmin ? 'All accounts · New records are saved under your account' : 'Your saved records';
    records.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at) || b.id - a.id);
    appState.dbRecords = records.filter((row) => !row.deleted_at);
    appState.dbDeletedRecords = records.filter((row) => row.deleted_at);
    updateRecordsBadge();
    if (appState.activeFormId === 'dashboard') renderDashboard();
    else syncPaidWatermark();
  }

  function applyDbChange(row, purged = false) {
    const records = appState.dbRecords.concat(appState.dbDeletedRecords).filter((r) => r.id !== row.id);
    if (!purged) records.push(row);
    setDbRecords(records);
  }

  async function fetchDbRecords() {
    const seq = ++refreshSeq;
    try {
      const records = await cloud.list(cloud.isAdmin ? null : cloud.userId);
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

  function filteredRecords(records, query, formId, ownerId, payment) {
    return records.filter((row) => {
      const status = cloud.paymentStatus(row.data);
      if (payment && status !== payment) return false;
      if (ownerId && row.owner_id !== ownerId) return false;
      if (formId && row.form_id !== formId) return false;
      if (!query) return true;
      if (/^(un)?paid$/i.test(query)) return status.toLowerCase() === query.toLowerCase();
      const text = [row.record_label, ownerLabel(row), row.appendix, row.form_title, row.reference_no,
        row.entity_name, row.payee_or_party, row.fund_cluster, row.record_date,
        Number(row.total_amount).toFixed(2), JSON.stringify(row.data)].join(' ');
      return searchMatchesText(text, query);
    });
  }

  function syncSideRecordsCount() {
  }

  async function loadDbRecord(id) {
    setSidebar(false);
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
    appState.loadedRecordByForm[def.id] = { id: rec.id, label: rec.record_label, ownerId: rec.owner_id };
    appState.lockedByForm[def.id] = false;
    appState.activeFormId = def.id;
    applyDbChange(rec);
    syncLinkedRefs(def.id, appState.statesByForm[def.id]);
    persistStates();
    renderActiveForm();
    els.recordsModal.hidden = true;
    showToast('Loaded record #' + rec.id + '.', 'ok');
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
      results = filteredRecords(appState.dbRecords, q)
        .slice(0, 7)
        .map((rec) => ({
          kind: 'db',
          id: rec.id,
          label: rec.record_label + ownerLabel(rec),
          appendix: rec.appendix + ' · ' + cloud.paymentStatus(rec.data),
          amount: Number(rec.total_amount || 0),
        }));
    } catch (_) {
      results = [];
    }
    if (seq !== sideSearchSeq) return;
    renderSideSearchResults(results);
  }

  function updateRecordsBadge() {
    els.recordsCount.textContent = String(appState.dbRecords.length);
    updateDeletedCount();
    syncSideRecordsCount();
  }

  function updateDeletedCount() {
    if (!els.deletedRecordsCount) return;
    const count = appState.dbDeletedRecords.length;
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

  async function saveNewToDb(label) {
    const def = getActiveFormDef();
    const state = getActiveState();
    if (appState.autoCalc && typeof def.recalculate === 'function') {
      def.recalculate(state);
    }

    // Preserve an explicit draft choice, but never duplicate a saved payment on a copy.
    const data = appState.loadedRecordByForm[def.id]?.id
      ? { ...state, paymentStatus: 'Unpaid', paidAt: null } : state;
    const res = await cloud.insert(cloud.record(def, data, label));
    state.paymentStatus = cloud.paymentStatus(res.data);
    state.paidAt = cloud.paidAt(res);
    applyDbChange(res);
    appState.loadedRecordByForm[def.id] = { id: res.id, label, ownerId: cloud.userId };
    syncLinkedRefs(def.id, state);
    updateSaveButtonLabel();
    renderActiveForm();
    showToast('Saved record #' + res.id + ' to Supabase.', 'ok');
  }

  async function updateLoadedInDb(label) {
    const def = getActiveFormDef();
    const loaded = appState.loadedRecordByForm[def.id];
    if (!loaded || !loaded.id) return;
    if (editingAnotherOwner(def.id) && !confirm('Update record #' + loaded.id + ' for ' +
        (cloud.ownerNames.get(loaded.ownerId) || loaded.ownerId) + '?')) return;
    const state = getActiveState();
    if (appState.autoCalc && typeof def.recalculate === 'function') {
      def.recalculate(state);
    }

    const row = await cloud.update(loaded.id, cloud.record(def, state, label || loaded.label));
    state.paymentStatus = cloud.paymentStatus(row.data);
    state.paidAt = cloud.paidAt(row);
    applyDbChange(row);
    loaded.label = label || loaded.label;
    syncLinkedRefs(def.id, state);
    updateSaveButtonLabel();
    renderActiveForm();
    showToast('Updated record #' + loaded.id + ' in Supabase.', 'ok');
  }

  function renderRecordsBreakdown() {
    if (!els.recordsBreakdown) return;
    const source = filteredRecords(appState.dbRecords, els.recordsSearchInput.value.trim(), '',
      els.ownerFilter.value, els.paymentFilter.value).map((r) => r.form_id);

    const counts = {};
    FORM_IDS.forEach((id) => { counts[id] = 0; });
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
    const list = filteredRecords(appState.dbRecords, els.recordsSearchInput.value.trim(), els.recordsFilterSelect.value, els.ownerFilter.value, els.paymentFilter.value);
    if (!list.length) {
      els.recordsList.innerHTML =
        '<div class="empty-state">No matching records in Supabase. Click <strong>Save as New</strong> or <strong>Import File</strong> to add records.</div>';
      return;
    }
    els.recordsList.innerHTML = list
      .map((rec) => {
        const amtNum = Number(rec.total_amount || 0);
        const amtText = amtNum > 0 ? ' &bull; ₱' + amtNum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
        return (
          '<div class="draft-item">' +
          '<div>' +
          '<div class="draft-meta-title">#' + rec.id + ' &mdash; ' + esc(rec.record_label) + '</div>' +
          '<div class="draft-meta-sub">' +
          esc(rec.appendix + ' (' + rec.form_title + ')') +
          (rec.reference_no ? ' &bull; Ref: ' + esc(rec.reference_no) : '') +
          amtText +
          ' &bull; ' + esc(rec.updated_at || '') + esc(ownerLabel(rec)) +
          '</div>' +
          '</div>' +
          '<div class="draft-actions">' +
          paymentButtons(rec) +
          '<button type="button" class="btn btn-secondary btn-sm" data-load-db="' + rec.id + '">Load</button>' +
          '<button type="button" class="btn btn-danger-outline btn-sm" data-del-db="' + rec.id + '">Delete</button>' +
          '</div>' +
          '</div>'
        );
      })
      .join('');
  }

  function renderDeletedRecordsList() {
    const q = els.recordsSearchInput.value.trim().toLowerCase();
    const f = els.recordsFilterSelect.value;

    const list = filteredRecords(appState.dbDeletedRecords, q, f, els.ownerFilter.value, els.paymentFilter.value);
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
          '<div class="draft-meta-title">#' + rec.id + ' &mdash; ' + esc(rec.record_label) + ' ' + paymentBadge(rec) + '</div>' +
          '<div class="draft-meta-sub">' +
          esc(rec.appendix + ' (' + rec.form_title + ')') +
          amtText +
          ' &bull; Deleted ' + esc(rec.deleted_at || '') + esc(ownerLabel(rec)) +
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
  }

  function openRecordsModal(focusLabel, payment = '') {
    setSidebar(false);
    els.paymentFilter.value = payment;
    if (payment) {
      els.recordsSearchInput.value = '';
      els.recordsFilterSelect.value = '';
      els.ownerFilter.value = '';
    }
    const def = getActiveFormDef();
    const state = getActiveState();
    const loaded = appState.loadedRecordByForm[def.id];

    els.recordLabelInput.value = loaded && loaded.label ? loaded.label : suggestRecordLabel(def, state);
    els.updateRecordBtn.hidden = !(loaded && loaded.id);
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

    renderRecordsList();
    fetchDbRecords().then(renderRecordsList).catch((err) => showToast('Refresh failed: ' + err.message, 'error'));
  }

  function setSidebar(open) {
    els.sidebar.classList.toggle('open', open);
    els.openSidebarBtn.setAttribute('aria-expanded', String(open));
    if (open) els.closeSidebarBtn.focus();
    else if (els.sidebar.contains(document.activeElement) && els.openSidebarBtn.offsetWidth) els.openSidebarBtn.focus();
  }

  function bindEvents() {
    const search = document.getElementById('formSearch');
    search.addEventListener('input', () => {
      const term = search.value.trim().toLowerCase();
      const matches = formsList.filter(form =>
        getFormVisual(form.id).code.toLowerCase() === term ||
        (form.title + ' ' + form.appendix).toLowerCase().includes(term)
      );
      els.formNav.querySelectorAll('#formLinks button').forEach(button => {
        button.hidden = !matches.some(form => form.id === button.dataset.formId);
      });
      document.getElementById('formSearchEmpty').hidden = matches.length > 0;
    });
    search.addEventListener('keydown', event => {
      if (event.key === 'Escape' && search.value) {
        event.preventDefault();
        event.stopPropagation();
        search.value = '';
        search.dispatchEvent(new Event('input'));
      }
    });

    els.formNav.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-form-id]');
      if (!btn) return;
      appState.activeFormId = btn.getAttribute('data-form-id');
      persistStates();
      renderActiveForm();
      setSidebar(false);
    });

    els.openSidebarBtn.addEventListener('click', () => setSidebar(true));
    els.closeSidebarBtn.addEventListener('click', () => setSidebar(false));
    document.getElementById('navShade').onclick = () => setSidebar(false);
    const setOptions = open => els.optionsBtn.setAttribute('aria-expanded', String(open));
    els.optionsBtn.onclick = () => setOptions(els.optionsBtn.getAttribute('aria-expanded') !== 'true');
    document.addEventListener('click', event => {
      if (!event.target.closest('.options-wrap') || event.target.closest('#optionsPanel button')) setOptions(false);
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      if (els.sidebar.classList.contains('open')) setSidebar(false);
      if (els.optionsBtn.getAttribute('aria-expanded') === 'true') {
        setOptions(false);
        els.optionsBtn.focus();
      }
    });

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
      const payment = e.target.closest('[data-payment-filter]');
      if (payment) {
        openRecordsModal(false, payment.dataset.paymentFilter);
        return;
      }
      const openBtn = e.target.closest('[data-form-id]');
      if (openBtn) {
        appState.activeFormId = openBtn.getAttribute('data-form-id');
        persistStates();
        renderActiveForm();
        setSidebar(false);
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
    });

    els.paperSizeSelect.addEventListener('change', () => {
      const def = getActiveFormDef();
      appState.pagePrefsByForm[def.id] = {
        paper: els.paperSizeSelect.value,
        orientation: els.orientationSelect.value,
      };
      persistStates();
      updatePageSetup();
    });

    els.orientationSelect.addEventListener('change', () => {
      const def = getActiveFormDef();
      appState.pagePrefsByForm[def.id] = {
        paper: els.paperSizeSelect.value,
        orientation: els.orientationSelect.value,
      };
      persistStates();
      updatePageSetup();
    });

    els.autoCalcToggle.addEventListener('change', () => {
      appState.autoCalc = els.autoCalcToggle.checked;
      renderActiveForm();
      persistStates();
    });

    els.loadSampleBtn.addEventListener('click', () => {
      if (appState.activeFormId === 'dashboard') {
        formsList.forEach((def) => {
          if (!appState.lockedByForm[def.id] && sampleMap[def.id]) {
            appState.statesByForm[def.id] = mergeSampleIntoState(def, sampleMap[def.id]);
            delete appState.loadedRecordByForm[def.id];
          }
        });
        persistStates();
        renderDashboard();
        showToast('Samples loaded. Save each form to add it to Records.', 'ok');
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
      showToast('Loaded sample data for ' + def.appendix + '.', 'ok');
    });

    els.saveRecordBtn.addEventListener('click', async () => {
      const def = getActiveFormDef();
      const loaded = appState.loadedRecordByForm[def.id];
      try {
        if (loaded && loaded.id) {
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
      preparePrint();
      // Blank title prevents the browser from printing date/title in the PDF header.
      document.title = ' ';
    });
    window.addEventListener('afterprint', () => {
      document.querySelector('.print-copy')?.remove();
      document.title = originalTitle;
    });

    els.printPdfBtn.addEventListener('click', () => {
      if (!requireOpenForm()) return;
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
      if ('serialNo' in obj || 'cashAdvanceAmount' in obj) return 'appendix44';
      if ('stockNo' in obj) return 'appendix58';
      if ('itemCode' in obj) return 'appendix57';
      if ('slCode' in obj || 'accountOf' in obj) return 'appendix6';
      if ('accountTitle' in obj || 'uacsCode' in obj) return 'appendix5';
      if (obj.poNo || obj.supplier) return 'appendix61';
      if (obj.prNo || obj.officeSection) return 'appendix60';
      if ('dvNo' in obj || obj.payee || obj.accountingRows) return 'appendix32';
      if ('jevNo' in obj || obj.items?.some(row => row?.accountsExplanation)) return 'appendix36';

      return null;
    }

    async function exportFullBackup() {
      await fetchDbRecords();
      const exportedRecords = appState.dbRecords.map((row) => ({
        formId: row.form_id,
        label: row.record_label,
        savedAt: row.record_date || row.updated_at,
        data: { ...row.data, paidAt: cloud.paidAt(row) },
      }));

      const payload = {
        type: 'coa-forms-portal-backup',
        version: 2,
        exportedAt: new Date().toISOString(),
        statesByForm: appState.statesByForm,
        records: exportedRecords,
      };
      const stamp = new Date().toISOString().slice(0, 10);
      downloadTextFile('coa-forms-portal-backup-' + stamp + '.json', JSON.stringify(payload, null, 2), 'application/json');
      showToast('Exported full backup (' + exportedRecords.length + ' records & all forms).', 'ok');
    }

    function exportRecordsCsv() {
      const f = els.recordsFilterSelect.value;
      const q = els.recordsSearchInput.value.trim().toLowerCase();
      const rows = filteredRecords(appState.dbRecords, q, f, els.ownerFilter.value, els.paymentFilter.value).map((r) => ({
        label: r.record_label,
        appendix: r.appendix,
        title: r.form_title,
        ref: r.reference_no,
        party: r.payee_or_party,
        date: r.record_date,
        amount: r.total_amount,
        status: cloud.paymentStatus(r.data),
      }));

      const header = ['Record Label', 'Appendix', 'Form Title', 'Reference No.', 'Payee / Party', 'Date / Period', 'Amount', 'Payment Status'];
      const lines = [header.map(csvCell).join(',')].concat(
        rows.map((r) => [r.label, r.appendix, r.title, r.ref, r.party, r.date, r.amount, r.status].map(csvCell).join(','))
      );
      const stamp = new Date().toISOString().slice(0, 10);
      downloadTextFile('coa-forms-portal-records-' + stamp + '.csv', '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
      showToast('Exported ' + rows.length + ' record(s) to CSV.', 'ok');
    }

    async function saveImportedRecordEntry(def, state, label) {
      applyDbChange(await cloud.insert(cloud.record(def, state, label)));
    }

    async function importBatchRecords(recordsArray) {
      let importedCount = 0;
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

          if (parsed && (parsed.type === 'coa-forms-portal-backup' || parsed.type === 'nexus-gam-backup' || parsed.statesByForm || backupList)) {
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
          await saveImportedRecordEntry(def, merged, 'Imported — ' + suggestRecordLabel(def, merged));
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
        const id = Number(item.getAttribute('data-side-load'));
        try {
          await loadDbRecord(id);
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

    els.ownerFilter.addEventListener('change', renderRecordsList);
    els.paymentFilter.addEventListener('change', renderRecordsList);
    els.formPayment.addEventListener('click', changePayment);
    els.recordsList.addEventListener('click', changePayment);

    async function changePayment(event) {
      const button = event.target.closest('button[data-status]');
      if (!button || button.disabled) return;
      const id = Number(button.closest('[data-payment-id]').dataset.paymentId);
      const next = button.dataset.status;
      if (!id && event.currentTarget === els.formPayment && !appState.loadedRecordByForm[appState.activeFormId]?.id) {
        const draft = getActiveState();
        if (next === cloud.paymentStatus(draft)) return;
        draft.paymentStatus = next;
        draft.paidAt = next === 'Paid' ? new Date().toISOString() : null;
        syncPaidWatermark();
        persistStates();
        return;
      }
      const rec = appState.dbRecords.find(row => row.id === id);
      if (!rec || pendingPayments.has(id) || next === cloud.paymentStatus(rec.data)) return;
      if (next === 'Unpaid' && !confirm('Mark #' + id + ' — ' + rec.record_label + ownerLabel(rec) + ' as Unpaid?')) return;
      const paidAt = next === 'Paid' ? new Date().toISOString() : null;
      pendingPayments.set(id, { status: next, paidAt });
      syncPaidWatermark();
      if (!els.recordsModal.hidden) renderRecordsList();
      try {
        const updated = await cloud.setPaymentStatus(rec, next, paidAt);
        applyDbChange(updated);
        const form = updated.form_id;
        if (appState.loadedRecordByForm[form]?.id === updated.id && appState.statesByForm[form]) {
          appState.statesByForm[form].paymentStatus = next;
          appState.statesByForm[form].paidAt = cloud.paidAt(updated);
          persistStates();
        }
        showToast('Record #' + updated.id + ' marked ' + next + '.', 'ok');
      } catch (error) {
        showToast('Payment status not saved. ' + error.message, 'error');
        fetchDbRecords().then(() => {
          if (!els.recordsModal.hidden) renderRecordsList();
        }).catch(() => {});
      } finally {
        pendingPayments.delete(id);
        syncPaidWatermark();
        if (!els.recordsModal.hidden) renderRecordsList();
      }
    }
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
        await saveNewToDb(label);
        renderRecordsList();
        els.updateRecordBtn.hidden = false;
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
              const draft = appState.statesByForm[fid];
              if (draft) {
                draft.paymentStatus = 'Unpaid';
                draft.paidAt = null;
              }
            }
          });
          persistStates();
          updateSaveButtonLabel();
          syncPaidWatermark();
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
    });
  }

  async function init() {
    cloud.refreshRecords = fetchDbRecords;
    populateFilterDropdown();
    await loadWorkspace();
    cloud.flush = flush;
    els.saveIndicator.onclick = () => dirty ? flush() : global.location.reload();
    global.addEventListener('online', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flush();
    });
    global.addEventListener('beforeunload', (event) => {
      if ((dirty || saving) && !cloud.signedOut) {
        flush();
        event.preventDefault();
        event.returnValue = true;
      }
    });
    updateRecordsBadge();
    bindEvents();
    renderActiveForm();
    try {
      await fetchDbRecords();
    } catch (err) {
      showToast('Supabase unavailable. Open Records to retry. ' + err.message, 'error');
    }
  }

  init();
})(window);


