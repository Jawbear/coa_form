import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import '../scripts/build.mjs';

test('sign in, save, update, search, reload, restore, purge and sign out', async (t) => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const dialogs = [];
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.message());
    return dialog.accept();
  });
  let pendingWrite;

  // No credentials or external requests. Exercise the bundled SDK against fixture responses.
  const user = { id: '00000000-0000-4000-8000-000000000001', email: 'tester@example.test' };
  const jwt = [{ alg: 'HS256' }, { sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 }, 'test']
    .map((part) => Buffer.from(JSON.stringify(part)).toString('base64url')).join('.');
  let row;
  let workspace;
  let failWrite = false;
  let invalidSession = false;
  let databaseRequests = 0;
  let admin = false;
  const other = {
    user_id: '00000000-0000-4000-8000-000000000002',
    email: 'other@example.test', confirmed: true, is_admin: false,
  };
  await page.route('**/*', async (route) => {
    const req = route.request();
    const { pathname, searchParams, host } = new URL(req.url());
    if (host === 'forms.test') {
      if (pathname === '/js/config.js') {
        return route.fulfill({ contentType: 'text/javascript',
          body: "window.GAM_SUPABASE = {url:'https://fixture.supabase.co',publishableKey:'sb_publishable_test'};" });
      }
      return route.fulfill({ path: 'dist' + pathname });
    }
    if (pathname === '/auth/v1/token') {
      if (req.postDataJSON().password !== 'fixture') {
        return route.fulfill({ status: 400, json: { message: 'Invalid login credentials' } });
      }
      return route.fulfill({ json: { user, access_token: jwt, refresh_token: 'test', expires_in: 3600, token_type: 'bearer' } });
    }
    if (pathname === '/auth/v1/user') {
      if (invalidSession) return route.fulfill({ status: 401, json: { message: 'Invalid session' } });
      return route.fulfill({ json: user });
    }
    if (pathname === '/auth/v1/logout') return route.fulfill({ status: 204 });
    if (!pathname.startsWith('/rest/v1/')) return route.abort();
    databaseRequests++;
    assert.equal(req.headers().authorization, 'Bearer ' + jwt);
    assert.equal(req.headers().apikey, 'sb_publishable_test');
    const method = req.method();
    if (pathname === '/rest/v1/rpc/gam_accounts') {
      const me = { user_id: user.id, email: user.email, is_admin: admin, confirmed: true };
      return route.fulfill({ json: admin ? [me, other] : [me] });
    }
    if (pathname === '/rest/v1/rpc/gam_set_admin') {
      assert.equal(admin, true);
      const change = req.postDataJSON();
      assert.equal(change.target_id, other.user_id);
      other.is_admin = change.make_admin;
      return route.fulfill({ status: 204 });
    }
    if (pathname === '/rest/v1/form_workspaces') {
      if (method === 'GET') return route.fulfill({ json: workspace ? [workspace] : [] });
      if (failWrite) return route.fulfill({ status: 403, json: { message: 'Storage unavailable' } });
      if (method === 'PATCH') assert.equal(searchParams.get('revision'), 'eq.' + workspace.revision);
      else assert.equal(method, 'POST');
      workspace = { draft: req.postDataJSON().draft, revision: (workspace?.revision || 0) + 1 };
      return route.fulfill({ json: { revision: workspace.revision } });
    }
    assert.equal(pathname, '/rest/v1/form_records');
    if (method === 'POST' && Array.isArray(req.postDataJSON())) {
      const rows = req.postDataJSON();
      assert.equal(rows.length, 1);
      const { form_data, ...fields } = rows[0];
      row = { id: 2, owner_id: user.id, updated_at: new Date().toISOString(), ...fields, data: form_data };
      return route.fulfill({ status: 201, body: '' });
    }
    if (method === 'POST' || method === 'PATCH') {
      const { form_data, ...fields } = req.postDataJSON();
      if (form_data && method === 'PATCH') {
        assert.equal(searchParams.get('updated_at'), 'eq.' + row.updated_at);
        assert.equal(searchParams.get('deleted_at'), 'is.null');
        if (pendingWrite) {
          const saved = await pendingWrite.promise;
          if (!saved) return route.fulfill({ status: 403, json: { message: 'Payment write rejected' } });
        }
      }
      const base = method === 'PATCH' ? row : {
        id: (row?.id || 0) + 1, owner_id: user.id, created_at: '2026-12-13T16:01:00Z',
      };
      row = { ...base, updated_at: new Date().toISOString(), ...fields, data: form_data || base.data };
    }
    if (method === 'DELETE') {
      assert.equal(searchParams.get('deleted_at'), 'not.is.null');
      row = null;
      return route.fulfill({ json: { id: 1 } });
    }
    if (method === 'GET' && searchParams.get('id') === 'gt.0') {
      return route.fulfill({ json: row ? [row] : [], headers: {
        'access-control-expose-headers': 'Content-Range',
        'content-range': row ? '0-0/1' : '*/0',
      } });
    }
    return route.fulfill({ json: row });
  });

  const click = (selector) => page.locator(selector).click();
  const wait = (selector) => page.locator(selector).waitFor();
  await page.goto('https://forms.test/index.html');
  await wait('#loginSubmit:enabled');
  assert.equal(await page.title(), 'Sign in · COA Forms Portal');
  assert.equal(await page.textContent('.login-product strong'), 'COA Forms Portal');
  for (const size of [16, 32, 48, 180]) {
    const href = await page.locator(`link[sizes="${size}x${size}"]`).getAttribute('href');
    const png = await readFile('dist/' + href);
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
  assert.equal(await page.locator('.app-shell').count(), 0);
  await page.fill('[name="email"]', user.email);
  await page.fill('[name="password"]', 'invalid');
  await click('#togglePassword');
  assert.equal(await page.getAttribute('#loginPassword', 'type'), 'text');
  await click('#togglePassword');
  await click('#loginSubmit');
  await wait('#loginError');
  assert.equal(databaseRequests, 0);
  assert.equal(await page.locator('.app-shell').count(), 0);
  await page.fill('[name="password"]', 'fixture');
  await click('#loginSubmit');
  await wait('#dbStatusBadge:has-text("Supabase")');
  await wait('#formNav [data-form-id="appendix61"]');
  assert.equal(await page.textContent('#recordsCount'), '0');
  assert.equal(await page.locator('#formLinks button').count(), 9);
  await page.fill('#formSearch', 'ledger');
  assert.equal(await page.locator('#formLinks button:visible').count(), 3);
  await page.fill('#formSearch', 'jev');
  assert.equal(await page.locator('#formLinks button:visible').getAttribute('data-form-id'), 'appendix36');
  await page.fill('#formSearch', 'unknown');
  assert.ok(await page.isVisible('#formSearchEmpty'));
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#formLinks button:visible').count(), 9);
  assert.equal(await page.textContent('.brand-title'), 'COA Forms Portal');
  assert.equal(await page.textContent('#dbStatusBadge'), 'Supabase · User');
  assert.equal(await page.isVisible('#printPdfBtn'), false);
  await page.setViewportSize({width: 390, height: 844});
  await click('#openSidebarBtn');
  await click('#formNav [data-form-id="appendix32"]');
  await wait('#printPdfBtn');
  assert.equal(await page.isVisible('#sidebar'), false);
  await click('#optionsBtn');
  await wait('#orientationSelect');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#optionsPanel'), false);
  await click('#openSidebarBtn');
  await click('#formNav [data-form-id="dashboard"]');
  await page.setViewportSize({width: 1440, height: 960});
  await click('#dbStatusBadge');
  assert.equal(await page.isVisible('#adminPanel'), false);
  await click('#closeAccount');
  assert.equal(await page.title(), 'COA Forms Portal · Government Accounting Forms');
  await click('#formNav [data-form-id="appendix61"]');
  await wait('#saveIndicator:has-text("Draft saved")');
  failWrite = true;
  await page.fill('[data-path="poNo"]', 'PO-555');
  await wait('#saveIndicator:has-text("Retry")');
  failWrite = false;
  await click('#saveIndicator');
  await wait('#saveIndicator:has-text("Draft saved")');
  assert.equal(workspace.draft.statesByForm.appendix61.poNo, 'PO-555');
  await click('#optionsBtn');
  await page.selectOption('#paperSizeSelect', 'legal');
  await click('#optionsBtn');
  await page.fill('[data-path="supplier"]', 'Fixture supplier');
  await page.fill('[data-path="items.0.quantity"]', '2');
  await page.fill('[data-path="items.0.unitCost"]', '4000');
  const formButtons = '#formPayment .payment-buttons';
  assert.ok(await page.isEnabled(formButtons + ' [data-status="Paid"]'));
  await click(formButtons + ' [data-status="Paid"]');
  await wait('#paperSheet > .paid-watermark');
  await click(formButtons + ' [data-status="Unpaid"]');
  assert.equal(await page.locator('#paperSheet > .paid-watermark').count(), 0);
  assert.equal(await page.textContent('#recordsCount'), '0');
  await click('#saveRecordBtn');
  await page.fill('#recordLabelInput', 'First record');
  await click('#saveNewRecordBtn');
  await wait('[data-load-db]');
  assert.equal(row.reference_no, 'PO-555');
  assert.equal(row.total_amount, 8000);
  assert.equal(row.data.paymentStatus, 'Unpaid');
  const stamp = '#paperSheet > .paid-watermark';
  assert.equal(await page.locator(stamp).count(), 0);
  const payment = '#recordsList [data-payment-id="1"]';
  assert.deepEqual(await page.locator(payment + ' button').allTextContents(), ['Unpaid', 'Paid']);
  const dialogCount = dialogs.length;
  await click(payment + ' [data-status="Paid"]');
  assert.equal(dialogs.length, dialogCount);
  await wait(payment + '[aria-busy="false"] [data-status="Paid"][aria-pressed="true"]');
  assert.equal(await page.textContent(stamp + ' strong'), 'PAID');
  const paidMeta = await page.textContent(stamp + ' small');
  assert.match(paidMeta, /^CTRL-61-20261214-0001 • .+ [AP]M$/);
  const paidAt = row.data.paidAt;
  assert.ok(Number.isFinite(Date.parse(paidAt)));
  assert.equal(row.data.paymentStatus, 'Paid');
  assert.equal(row.data.supplier, 'Fixture supplier');
  await page.selectOption('#paymentFilter', 'Unpaid');
  await wait('#recordsList .empty-state');
  await page.selectOption('#paymentFilter', '');
  await page.fill('#recordLabelInput', 'Changed record');
  await click('#updateRecordBtn');
  await wait('.draft-meta-title:has-text("Changed record")');
  assert.equal(row.data.paymentStatus, 'Paid');
  assert.equal(row.data.paidAt, paidAt);
  await page.fill('#recordsSearchInput', 'no such supplier');
  await wait('#recordsList .empty-state');
  await page.fill('#recordsSearchInput', '₱8,000.00');
  await click('[data-load-db]');
  await wait('#saveIndicator:has-text("Draft saved")');
  await printOnePage('paid purchase order', true);
  assert.equal(workspace.draft.pagePrefsByForm.appendix61.paper, 'legal');
  await page.fill('[data-path="supplier"]', 'Draft only');
  await click('#optionsBtn');
  await click('#unlockEditBtn');
  await wait('#saveIndicator:has-text("Draft saved")');
  assert.equal(row.data.supplier, 'Fixture supplier');
  assert.equal(await page.evaluate(() => JSON.stringify(sessionStorage).includes('Draft only')), false);
  await page.reload();
  await wait('[data-path="supplier"]');
  await wait(stamp);
  assert.equal(await page.textContent(stamp + ' small'), paidMeta);
  assert.equal(await page.inputValue('[data-path="supplier"]'), 'Draft only');
  assert.equal(await page.inputValue('#paperSizeSelect'), 'legal');
  assert.ok(await page.isDisabled('[data-path="supplier"]'));
  await click('#optionsBtn');
  await click('#unlockEditBtn');
  await click('#formNav [data-form-id="dashboard"]');
  await wait('[data-payment-filter="Paid"] .dash-stat-value:has-text("1")');
  assert.equal(await page.locator(stamp).count(), 0);
  await click('[data-payment-filter="Paid"]');
  await wait(payment + '[aria-busy="false"] [data-status="Paid"][aria-pressed="true"]');
  assert.equal(await page.inputValue('#paymentFilter'), 'Paid');
  await click('#closeRecordsModalBtn');
  const download = page.waitForEvent('download');
  await click('#exportJsonBtn');
  await wait('#toastBanner:has-text("Exported full backup")');
  const backup = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  assert.match((await download).suggestedFilename(), /^coa-forms-portal-backup-/);
  assert.equal(backup.type, 'coa-forms-portal-backup');
  assert.equal(backup.records[0].data.poNo, 'PO-555');
  assert.equal(backup.records[0].data.paymentStatus, 'Paid');
  await click('#recordsBtn');
  await click('[data-del-db]');
  await wait('#recordsList .empty-state');
  await click('#deletedRecordsBtn');
  await click('[data-restore-db]');
  await wait('#recordsList .empty-state');
  await click('#deletedRecordsBtn');
  await wait(payment + '[aria-busy="false"] [data-status="Paid"][aria-pressed="true"]');
  await click('[data-load-db]');
  await wait(stamp);
  await click('#recordsBtn');
  await wait(payment + '[aria-busy="false"] [data-status="Paid"][aria-pressed="true"]');
  await click(payment + ' [data-status="Unpaid"]');
  await wait(payment + '[aria-busy="false"] [data-status="Unpaid"][aria-pressed="true"]');
  assert.equal(row.data.paymentStatus, 'Unpaid');
  assert.equal(row.data.paidAt, null);
  assert.equal(await page.locator(stamp).count(), 0);
  await click('#closeRecordsModalBtn');
  await page.fill('[data-path="supplier"]', 'Draft before toggle');
  const beforePaid = dialogs.length;
  for (const succeeds of [false, true]) {
    pendingWrite = Promise.withResolvers();
    await click(formButtons + ' [data-status="Paid"]');
    assert.equal(dialogs.length, beforePaid);
    assert.equal(await page.textContent(stamp + ' strong'), 'PAID');
    assert.ok(await page.isDisabled('#printPdfBtn'));
    assert.equal(row.data.paymentStatus, 'Unpaid');
    pendingWrite.resolve(succeeds);
    await wait(formButtons + '[aria-busy="false"]');
    pendingWrite = null;
    if (!succeeds) {
      await wait('#toastBanner:has-text("Payment status not saved")');
      assert.equal(await page.locator(stamp).count(), 0);
      assert.ok(await page.isEnabled('#printPdfBtn'));
    }
  }
  assert.equal(row.data.paymentStatus, 'Paid');
  assert.ok(await page.isEnabled('#printPdfBtn'));
  await wait(stamp);
  assert.equal(row.data.supplier, 'Fixture supplier');
  assert.equal(await page.inputValue('[data-path="supplier"]'), 'Draft before toggle');
  await click(formButtons + ' [data-status="Unpaid"]');
  await wait(formButtons + '[aria-busy="false"] [data-status="Unpaid"][aria-pressed="true"]');
  assert.equal(row.data.paymentStatus, 'Unpaid');
  assert.equal(row.data.paidAt, null);
  await printOnePage('unpaid purchase order');
  await click('#formNav [data-form-id="dashboard"]');
  await click('#recordsBtn');
  await page.fill('#recordsSearchInput', 'paid');
  await wait('#recordsList .empty-state');
  await page.fill('#recordsSearchInput', '');
  await wait(payment);
  await click('[data-del-db]');
  await wait('#recordsList .empty-state');
  await click('#deletedRecordsBtn');
  await click('[data-purge-db]');
  await wait('#recordsList .empty-state');
  assert.equal(row, null);
  await click('#closeRecordsModalBtn');
  const purchaseRequest = {
    form_id: 'appendix60', record_label: 'Request',
    form_data: JSON.stringify({ prNo: 'PR-11', items: [{ quantity: '2', unitCost: '150' }] }),
  };
  const voucher = {
    formId: 'appendix32', label: 'Voucher', data: { dvNo: 'DV-11', items: [{ amount: '3,123.45' }] },
  };
  const upload = (rows) => page.setInputFiles('#importFileInput', {
    name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(rows)),
  });
  await upload([purchaseRequest, purchaseRequest]);
  await wait('[data-open-record]:has-text("Request")');
  assert.equal(row.total_amount, 300);
  await upload([purchaseRequest, voucher]);
  await wait('[data-open-record]:has-text("Voucher")');
  assert.equal(row.total_amount, 3123.45);
  await click('#dbStatusBadge');
  await click('#signOutBtn');
  await wait('#loginSubmit:enabled');
  assert.equal(await page.locator('.app-shell').count(), 0);
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage).includes('Fixture supplier')), false);
  assert.equal(await page.evaluate(() => JSON.stringify(sessionStorage).includes('Fixture supplier')), false);
  admin = true;
  row.owner_id = other.user_id;
  await page.fill('[name="email"]', user.email);
  await page.fill('[name="password"]', 'fixture');
  await click('#loginSubmit');
  await wait('#formNav [data-form-id="appendix61"]');
  await wait('[data-open-record]:has-text("Voucher")');
  await wait('#dbStatusBadge:has-text("Admin")');
  await click('#dbStatusBadge');
  await click('#accountList button:has-text("Make Admin")');
  await wait('#accountList button:has-text("Make User")');
  assert.equal(other.is_admin, true);
  await click('#accountList button:has-text("Make User")');
  await wait('#accountList button:has-text("Make Admin")');
  assert.equal(other.is_admin, false);
  await click('#closeAccount');
  await click('#recordsBtn');
  await wait('.draft-meta-sub:has-text("other@example.test")');
  await page.selectOption('#ownerFilter', user.id);
  await wait('#recordsList .empty-state');
  await page.selectOption('#ownerFilter', other.user_id);
  await wait('[data-load-db]');
  await click('#closeRecordsModalBtn');
  // Check the actual table bounds, since counting pages alone would also
  // accept a half-empty page or a clipped signature block.
  async function printOnePage(label, paid = false, meta = paidMeta) {
    await page.evaluate(() => {
      window.addEventListener('beforeprint', () => {
        const sheet = document.querySelector('.print-copy');
        window.printMarks = [...sheet.querySelectorAll('.paid-watermark')].map(mark => mark.textContent);
        const table = [...sheet.querySelectorAll('table')].at(-1).getBoundingClientRect();
        const area = sheet.getBoundingClientRect();
        window.printGaps = [table.left - area.left, area.right - table.right, area.bottom - table.bottom];
      }, { once: true });
    });
    const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
    assert.equal(pdf.match(/\/Type \/Page\b/g)?.length, 1, label);
    assert.deepEqual(await page.evaluate(() => window.printMarks), paid ? ['PAID' + meta] : [], label);
    const gaps = await page.evaluate(() => window.printGaps);
    assert.ok(gaps.every(gap => gap >= -1 && gap < 3), label + ' print gaps in px: ' + gaps);
    assert.equal(await page.locator('.print-copy').count(), 0);
    return pdf;
  }
  for (const id of [36, 44, 58, 57, 5, 6, 60, 32, 61].map(n => 'appendix' + n)) {
    await click('#formNav [data-form-id="' + id + '"]');
    await click('#optionsBtn');
    await page.selectOption('#paperSizeSelect', 'A4');
    await click('#loadSampleBtn');
    await page.evaluate(() => document.fonts.ready);
    for (const orientation of ['landscape', 'portrait']) {
      await click('#optionsBtn');
      await page.selectOption('#orientationSelect', orientation);
      await click('#optionsBtn');
      const pdf = await printOnePage(id + ' ' + orientation);
      const [, w, h] = pdf.match(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/);
      const [short, long] = orientation === 'portrait' ? [w, h] : [h, w];
      assert.ok(Math.abs(short - 595) < 2 && Math.abs(long - 842) < 2);
    }
    if (id === 'appendix60') {
      const rows = Array.from({length: 55}, (_, i) => (i + 1) + ',box,Office supplies,2,500');
      await page.setInputFiles('#importFileInput', {
        name: 'items.csv', mimeType: 'text/csv',
        buffer: Buffer.from(['Stock,Unit,Description,Quantity,Unit Cost', ...rows].join('\n')),
      });
      await wait('[data-path="items.54.description"]');
      await printOnePage('55 line items');
      assert.equal(await page.inputValue('[data-path="items.54.description"]'), 'Office supplies');
    }
  }
  // An unsaved General Ledger can be marked and printed before it has a control number.
  await click('#formNav [data-form-id="appendix5"]');
  const draftDialogs = dialogs.length;
  await page.setViewportSize({ width: 320, height: 740 });
  await click(formButtons + ' [data-status="Paid"]');
  assert.equal(dialogs.length, draftDialogs);
  const draftMeta = await page.textContent(stamp + ' small');
  assert.match(draftMeta, /^DRAFT • /);
  await wait('#saveIndicator:has-text("Draft saved")');
  const draftPaidAt = workspace.draft.statesByForm.appendix5.paidAt;
  assert.ok(Number.isFinite(Date.parse(draftPaidAt)));
  assert.equal(workspace.draft.statesByForm.appendix5.paymentStatus, 'Paid');
  const panel = await page.locator(formButtons).boundingBox();
  assert.ok(panel.x >= 0 && panel.x + panel.width <= 320);
  await page.reload();
  await wait(stamp);
  assert.equal(await page.textContent(stamp + ' small'), draftMeta);
  await page.setViewportSize({width: 1440, height: 960});
  await printOnePage('Paid ledger draft', true, draftMeta);
  await click(formButtons + ' [data-status="Unpaid"]');
  assert.equal(await page.locator(stamp).count(), 0);
  await click(formButtons + ' [data-status="Paid"]');
  await wait('#saveIndicator:has-text("Draft saved")');
  const clickedAt = workspace.draft.statesByForm.appendix5.paidAt;
  await click('#saveRecordBtn');
  await page.fill('#recordLabelInput', 'Ledger draft');
  await click('#saveNewRecordBtn');
  await wait('#recordsList [data-load-db="3"]');
  assert.equal(row.data.paymentStatus, 'Paid');
  assert.equal(row.data.paidAt, clickedAt);
  assert.match(await page.textContent(stamp + ' small'), /^CTRL-5-/);
  await click('#closeRecordsModalBtn');
  await click('#formNav [data-form-id="appendix61"]');
  await page.fill('[data-path="poNo"]', 'LAST-EDIT');
  await click('#logoutBtn');
  await wait('#loginSubmit:enabled');
  assert.equal(workspace.draft.statesByForm.appendix61.poNo, 'LAST-EDIT');
  await page.fill('[name="email"]', user.email);
  await page.fill('[name="password"]', 'fixture');
  await click('#loginSubmit');
  await wait('#dbStatusBadge:has-text("Admin")');
  invalidSession = true;
  await page.reload();
  await wait('#loginError');
  assert.equal(await page.locator('.app-shell').count(), 0);
  assert.deepEqual(errors, []);
});
