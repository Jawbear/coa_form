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
  page.on('dialog', (dialog) => dialog.accept());

  // No credentials or external requests. Exercise the bundled SDK against fixture responses.
  const user = { id: '00000000-0000-4000-8000-000000000001', email: 'tester@example.test' };
  const jwt = [{ alg: 'HS256' }, { sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 }, 'test']
    .map((part) => Buffer.from(JSON.stringify(part)).toString('base64url')).join('.');
  let row;
  await page.route('**/*', async (route) => {
    const req = route.request();
    const { pathname, searchParams, host } = new URL(req.url());
    if (host === 'forms.test') {
      if (pathname === '/js/config.js') {
        return route.fulfill({ contentType: 'text/javascript',
          body: "window.GAM_SUPABASE = {url:'',publishableKey:''};" });
      }
      return route.fulfill({ path: 'dist' + pathname });
    }
    if (pathname === '/auth/v1/token') {
      return route.fulfill({ json: { user, access_token: jwt, refresh_token: 'test', expires_in: 3600, token_type: 'bearer' } });
    }
    if (pathname === '/auth/v1/logout') return route.fulfill({ status: 204 });
    if (pathname !== '/rest/v1/form_records') return route.abort();
    assert.equal(req.headers().authorization, 'Bearer ' + jwt);
    assert.equal(req.headers().apikey, 'sb_publishable_test');
    const method = req.method();
    if (method === 'POST' && Array.isArray(req.postDataJSON())) {
      const rows = req.postDataJSON();
      assert.equal(rows.length, 1);
      const { form_data, ...fields } = rows[0];
      row = { id: 2, updated_at: new Date().toISOString(), ...fields, data: form_data };
      return route.fulfill({ status: 201, body: '' });
    }
    if (method === 'POST' || method === 'PATCH') {
      const { form_data, ...fields } = req.postDataJSON();
      row = { id: 1, updated_at: new Date().toISOString(), ...row, ...fields, data: form_data || row?.data };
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
  await wait('#dbStatusBadge:has-text("Connect")');
  await click('#dbStatusBadge');
  await page.fill('[name="projectUrl"]', 'https://fixture.supabase.co');
  await page.fill('[name="publishableKey"]', 'sb_secret_invalid');
  await click('#projectForm button');
  await wait('#accountError');
  await page.fill('[name="publishableKey"]', 'sb_publishable_test');
  await click('#projectForm button');
  await wait('#dbStatusBadge:has-text("Sign in")');
  const localCount = await page.textContent('#recordsCount');
  await click('#dbStatusBadge');
  await page.fill('[name="email"]', user.email);
  await page.fill('[name="password"]', 'fixture');
  await click('#signInForm button');
  await wait('#dbStatusBadge:has-text("Supabase")');
  await wait('#formNav [data-form-id="appendix61"]');
  assert.equal(await page.textContent('#recordsCount'), '0');
  await click('#formNav [data-form-id="appendix61"]');
  await page.fill('[data-path="poNo"]', 'PO-555');
  await page.fill('[data-path="supplier"]', 'Fixture supplier');
  await page.fill('[data-path="items.0.quantity"]', '2');
  await page.fill('[data-path="items.0.unitCost"]', '4000');
  await click('#saveRecordBtn');
  await page.fill('#recordLabelInput', 'First record');
  await click('#saveNewRecordBtn');
  await wait('[data-load-db]');
  assert.equal(row.reference_no, 'PO-555');
  assert.equal(row.total_amount, 8000);
  await page.fill('#recordLabelInput', 'Changed record');
  await click('#updateRecordBtn');
  await wait('.draft-meta-title:has-text("Changed record")');
  await page.fill('#recordsSearchInput', 'no such supplier');
  await wait('#recordsList .empty-state');
  await page.fill('#recordsSearchInput', '₱8,000.00');
  await click('[data-load-db]');
  await page.reload();
  await wait('[data-path="supplier"]');
  assert.equal(await page.inputValue('[data-path="supplier"]'), 'Fixture supplier');
  await click('#formNav [data-form-id="dashboard"]');
  const download = page.waitForEvent('download');
  await click('#exportJsonBtn');
  await wait('#toastBanner:has-text("Exported full backup")');
  const backup = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  assert.equal(backup.records[0].data.poNo, 'PO-555');
  await click('#recordsBtn');
  await click('[data-del-db]');
  await wait('#recordsList .empty-state');
  await click('#deletedRecordsBtn');
  await click('[data-restore-db]');
  await wait('#recordsList .empty-state');
  await click('#deletedRecordsBtn');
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
  await wait('#dbStatusBadge:has-text("Sign in")');
  assert.equal(await page.textContent('#recordsCount'), localCount);
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage).includes('Fixture supplier')), false);
  assert.equal(await page.evaluate(() => JSON.stringify(sessionStorage).includes('Fixture supplier')), false);
  assert.deepEqual(errors, []);
});
