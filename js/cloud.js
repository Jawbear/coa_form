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
      'fund_cluster,payee_or_party,record_date,total_amount,deleted_at,updated_at,data:form_data';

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

    function record(def, state, label) {
      const { parseNum } = global.GamUtils;
      const amount = def.id === 'appendix60'
        ? state.items.reduce((sum, item) => sum + (parseNum(item.totalCost) || 0), 0)
        : parseNum(def.id === 'appendix61' ? state.totalAmount : state.amountDue);
      return {
        form_id: def.id,
        appendix: def.appendix,
        form_title: def.title,
        record_label: label.trim(),
        reference_no: state.poNo || state.prNo || state.dvNo || '',
        entity_name: state.entityName || '',
        fund_cluster: state.fundCluster || '',
        payee_or_party: state.supplier || state.payee || state.officeSection || '',
        record_date: state.date || '',
        total_amount: amount || 0,
        form_data: state,
      };
    }

    const one = (request) => result(request.select(columns).single());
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
      load: (id) => result(table().select(columns).eq('id', id).is('deleted_at', null).single()),
      insert: (row) => one(table().insert(row)),
      update: (id, row) => one(table().update(row).eq('id', id).is('deleted_at', null)),
      trash: (id) => one(table().update({ deleted_at: new Date().toISOString() })
        .eq('id', id).is('deleted_at', null)),
      restore: (id) => one(table().update({ deleted_at: null }).eq('id', id).not('deleted_at', 'is', null)),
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
