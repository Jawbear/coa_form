(function (global) {
  'use strict';

  function connect({ url, publishableKey }) {
    if (!url && !publishableKey) return null;
    if (!url || !publishableKey || !global.supabase) {
      throw new Error('Check js/config.js and run npm install before signing in.');
    }
    if (!publishableKey.startsWith('sb_publishable_')) {
      const payload = publishableKey.split('.')[1] || '';
      if (JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))).role !== 'anon') {
        throw new Error('Only a publishable or anon key is allowed.');
      }
    }
    const client = global.supabase.createClient(url, publishableKey, {
      auth: { storage: sessionStorage, detectSessionInUrl: false },
    });

    const table = () => client.from('form_records');
    const workspace = () => client.from('form_workspaces');
    const columns = 'id,owner_id,form_id,appendix,form_title,record_label,reference_no,entity_name,' +
      'fund_cluster,payee_or_party,record_date,total_amount,deleted_at,created_at,updated_at,data:form_data';

    async function result(request) {
      const { data, error } = await request;
      if (error) throw error;
      return data;
    }

    async function list(ownerId) {
      // Seek by ID so even a project with a low Data API row cap returns every page.
      const rows = [];
      let last = 0;
      for (;;) {
        const query = table().select(columns, { count: 'exact' }).gt('id', last).order('id').limit(250);
        if (ownerId) query.eq('owner_id', ownerId);
        const { data, error, count } = await query;
        if (error) throw error;
        rows.push(...data);
        if (!data.length || data.length === count) break;
        last = data[data.length - 1].id;
      }
      return rows;
    }

    // Older records have no payment field. Only an explicit Paid value counts.
    const paymentStatus = data => data?.paymentStatus === 'Paid' ? 'Paid' : 'Unpaid';

    // Older Paid rows predate paidAt. Keep their timestamp through later edits.
    function paymentFields(data, fallback) {
      const status = paymentStatus(data);
      const date = new Date(data?.paidAt || '');
      return {
        paymentStatus: status,
        paidAt: status === 'Paid' ? (Number.isFinite(date.getTime()) ? date.toISOString() : fallback) : null,
      };
    }

    function record(def, state, label) {
      const { parseNum } = global.GamUtils;
      const items = state.items || [];
      let amount = state.amountDue;
      switch (def.id) {
        case 'appendix60': amount = items.reduce((sum, row) => sum + (parseNum(row.totalCost) || 0), 0); break;
        case 'appendix61': amount = state.totalAmount; break;
        case 'appendix36': amount = state.totalDebit; break;
        case 'appendix44': amount = state.totalSpent; break;
        case 'appendix57': amount = items.findLast(row => parseNum(row.balTotalCost) !== null)?.balTotalCost; break;
        case 'appendix58': amount = 0; break; // Quantity only
        case 'appendix5':
        case 'appendix6': amount = state.endingBalance; break;
      }
      return {
        form_id: def.id,
        appendix: def.appendix,
        form_title: def.title,
        record_label: label.trim(),
        reference_no: state.serialNo || state.poNo || state.prNo || state.dvNo || state.jevNo ||
          state.stockNo || state.itemCode || state.slCode || state.uacsCode || '',
        entity_name: state.entityName || '',
        fund_cluster: state.fundCluster || '',
        payee_or_party: state.supplier || state.payee || state.officeSection ||
          state.claimantName || state.item || state.accountTitle || state.accountOf || '',
        record_date: state.date || items.findLast(row => row.date)?.date || '',
        total_amount: parseNum(amount) || 0,
        form_data: { ...state, ...paymentFields(state, new Date().toISOString()) },
      };
    }

    const one = (request) => result(request.select(columns).single());
    const load = id => result(table().select(columns).eq('id', id).is('deleted_at', null).single());
    const updateCurrent = (current, patch) => one(table().update(patch)
      .eq('id', current.id).eq('updated_at', current.updated_at).is('deleted_at', null));
    async function setDeleted(id, deletedAt) {
      const query = table().select(columns).eq('id', id);
      const current = await result((deletedAt ? query.is('deleted_at', null) : query.not('deleted_at', 'is', null)).single());
      const patch = { deleted_at: deletedAt };
      if (paymentStatus(current.data) === 'Paid' && !current.data.paidAt) {
        patch.form_data = { ...current.data, paidAt: current.updated_at };
      }
      const write = table().update(patch).eq('id', id).eq('updated_at', current.updated_at);
      return one(deletedAt ? write.is('deleted_at', null) : write.not('deleted_at', 'is', null));
    }
    return {
      auth: client.auth,
      accounts: () => result(client.rpc('gam_accounts')),
      setAdmin: (target_id, make_admin) => result(client.rpc('gam_set_admin', { target_id, make_admin })),
      loadWorkspace: () => result(workspace().select('draft,revision').maybeSingle()),
      async saveWorkspace(draft, revision) {
        const write = revision
          ? workspace().update({ draft }).eq('revision', revision)
          : workspace().insert({ draft });
        const { data, error } = await write.select('revision').maybeSingle();
        if (error && error.code !== '23505') throw error;
        if (!data) throw new Error('The draft changed on another device. Export your edits before reloading.');
        return data.revision;
      },
      list,
      record,
      load,
      paymentStatus,
      paidAt: row => paymentFields(row.data, row.updated_at).paidAt,
      insert: (row) => one(table().insert(row)),
      async update(id, row) {
        // An older draft must not undo a separately recorded payment.
        const current = await load(id);
        Object.assign(row.form_data, paymentFields(current.data, current.updated_at));
        return updateCurrent(current, row);
      },
      async setPaymentStatus(record, status, clickedAt) {
        if (status !== 'Paid' && status !== 'Unpaid') throw new Error('Invalid payment status.');
        // Fetch the saved JSON because linked fields in the open draft may have changed.
        const current = await load(record.id);
        if (current.updated_at !== record.updated_at) throw new Error('The record changed. Check it again.');
        const paidAt = status === 'Paid' ? clickedAt || new Date().toISOString() : null;
        return updateCurrent(current, { form_data: { ...current.data, paymentStatus: status, paidAt } });
      },
      trash: id => setDeleted(id, new Date().toISOString()),
      restore: id => setDeleted(id, null),
      purge: (id) => result(table().delete().eq('id', id).not('deleted_at', 'is', null).select('id').single()),
      async importRows(rows) {
        const existing = await list(this.userId);
        const key = (row) => row.form_id + '|' + row.record_label;
        const seen = new Set(existing.map(key));
        const pending = rows.filter((row) => {
          if (seen.has(key(row))) return false;
          seen.add(key(row));
          return true;
        });
        if (pending.length) await result(table().insert(pending));
        return pending.length;
      },
    };
  }

  global.GamCloud = { connect };
})(window);
