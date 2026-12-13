import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('records are private and only trashed records can be purged', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const a = '00000000-0000-4000-8000-000000000001';
  const b = '00000000-0000-4000-8000-000000000002';
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, deleted_at timestamptz);
    insert into auth.users values ('${a}', 'a@example.test', now(), null),
      ('${b}', 'b@example.test', now(), null);
    create function auth.uid() returns uuid language sql stable as $$
      select current_setting('request.jwt.claim.sub', true)::uuid
    $$;
    grant usage on schema auth to authenticated;
  `);
  await db.exec(await readFile('supabase/migrations/202612130001_form_records.sql', 'utf8'));
  await db.exec(await readFile('supabase/migrations/202612130002_workspaces.sql', 'utf8'));
  await db.exec(await readFile('supabase/migrations/202612130003_roles.sql', 'utf8'));
  await db.exec(await readFile('supabase/migrations/202612140004_forms.sql', 'utf8'));
  await db.exec('set role anon');
  await assert.rejects(db.query('select * from gam_accounts()'), /permission denied/);
  await assert.rejects(db.query('select * from form_records'), /permission denied/);
  await assert.rejects(db.query('select * from form_workspaces'), /permission denied/);
  await db.exec(`set role authenticated; set request.jwt.claim.sub = '${a}'`);
  await db.query(`insert into form_workspaces (draft) values ('{"autoCalc":true}')`);
  const changeDraft = `update form_workspaces set draft = '{"autoCalc":false}' where revision = 1 returning revision`;
  assert.equal((await db.query(changeDraft)).rows[0].revision, 2);
  assert.equal((await db.query(changeDraft)).affectedRows, 0);
  await assert.rejects(db.query(`update form_workspaces set owner_id = '${b}'`), /row-level security/);
  const insert = `insert into form_records (form_id, appendix, form_title, record_label, form_data)
    values ('appendix61', 'Appendix 61', 'Purchase Order', 'Test', '{"items":[{"quantity":5}]}') returning *`;
  await db.exec('begin');
  for (const n of [32, 36, 60, 61, 44, 58, 57, 5, 6]) {
    await db.query(insert.replace('appendix61', 'appendix' + n));
  }
  await db.exec('rollback');
  await assert.rejects(db.query(insert.replace('appendix61', 'unknown')), /form_records_form_id_check/);
  const row = (await db.query(insert)).rows[0];
  assert.equal(row.owner_id, a);
  assert.equal(row.form_data.items[0].quantity, 5);
  await assert.rejects(db.query(`update form_records set owner_id = '${b}'`), /permission denied/);
  await assert.rejects(db.query(`insert into gam_private.admins values ('${a}')`), /permission denied/);
  await assert.rejects(db.query(`select gam_set_admin('${a}', true)`), /Admin access required/);
  assert.deepEqual((await db.query('select email, is_admin from gam_accounts()')).rows,
    [{ email: 'a@example.test', is_admin: false }]);
  assert.equal((await db.query('delete from form_records')).affectedRows, 0);
  await db.exec(`set request.jwt.claim.sub = '${b}'`);
  assert.equal((await db.query('select * from form_workspaces')).rows.length, 0);
  assert.equal((await db.query("update form_workspaces set draft = '{}'")).affectedRows, 0);
  await db.query(`insert into form_workspaces (draft) values ('{"autoCalc":true}')`);
  assert.equal((await db.query('select * from form_records')).rows.length, 0);
  assert.equal((await db.query('update form_records set deleted_at = now()')).affectedRows, 0);
  await db.exec(`set request.jwt.claim.sub = '${a}'`);
  assert.deepEqual((await db.query('select draft from form_workspaces')).rows, [{ draft: { autoCalc: false } }]);
  const trash = 'update form_records set deleted_at = now() returning updated_at';
  assert.ok((await db.query(trash)).rows[0].updated_at > row.updated_at);
  assert.equal((await db.query('update form_records set deleted_at = null')).affectedRows, 1);
  await db.query(trash);
  await db.exec(`set request.jwt.claim.sub = '${b}'`);
  assert.equal((await db.query('delete from form_records')).affectedRows, 0);
  await db.exec(`set request.jwt.claim.sub = '${a}'`);
  assert.equal((await db.query('delete from form_records')).affectedRows, 1);

  await db.query(insert);
  await db.exec(`reset role; insert into gam_private.admins values ('${b}');
    set role authenticated; set request.jwt.claim.sub = '${b}'`);
  assert.equal((await db.query('select * from gam_accounts()')).rows.length, 2);
  assert.deepEqual((await db.query('select owner_id from form_workspaces')).rows, [{owner_id:b}]);
  assert.equal((await db.query('select * from form_records')).rows[0].owner_id, a);
  await assert.rejects(db.query(`update form_records set owner_id = '${b}'`), /permission denied/);
  assert.equal((await db.query("update form_records set record_label = 'Checked'")).affectedRows, 1);
  assert.equal((await db.query('delete from form_records')).affectedRows, 0);
  assert.equal((await db.query(trash)).affectedRows, 1);
  assert.equal((await db.query('update form_records set deleted_at = null')).affectedRows, 1);
  await db.query(trash);
  assert.equal((await db.query('delete from form_records')).affectedRows, 1);
  await assert.rejects(db.query(`select gam_set_admin('${b}', false)`), /another account/);
  await db.query(`select gam_set_admin('${a}', true)`);
  await db.exec(`set request.jwt.claim.sub = '${a}'`);
  await db.query(`select gam_set_admin('${b}', false)`);
  await db.exec(`set request.jwt.claim.sub = '${b}'`);
  await assert.rejects(db.query(`select gam_set_admin('${a}', false)`), /Admin access required/);
  assert.equal((await db.query('select * from gam_accounts()')).rows.length, 1);
});
