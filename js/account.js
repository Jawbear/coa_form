(function (global) {
  'use strict';

  async function setupAccount() {
    const form = document.getElementById('signInForm');
    const error = document.getElementById('loginError');
    const submit = document.getElementById('loginSubmit');
    const password = document.getElementById('loginPassword');
    const toggle = document.getElementById('togglePassword');

    function report(message) {
      error.textContent = message;
      error.hidden = !message;
    }

    toggle.onclick = () => {
      const show = password.type === 'password';
      password.type = show ? 'text' : 'password';
      toggle.setAttribute('aria-pressed', String(show));
      toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    };

    let cloud;
    try {
      cloud = global.GamCloud.connect(global.GAM_SUPABASE);
      if (!cloud) throw new Error('Missing project');
    } catch {
      report('Sign-in is unavailable. Please contact your administrator.');
      return null;
    }

    let user;
    try {
      const current = await cloud.auth.getSession();
      if (current.error) throw current.error;
      if (current.data.session) {
        // A cached session alone cannot unlock the workspace.
        const verified = await cloud.auth.getUser();
        if (verified.error || !verified.data.user) throw new Error('Session unavailable');
        user = verified.data.user;
      }
    } catch {
      report('Could not verify your session. Please sign in again.');
    }

    if (!user) {
      cloud.newLogin = true;
      user = await new Promise((resolve) => {
        form.onsubmit = async (event) => {
          event.preventDefault();
          if (submit.disabled) return;
          submit.disabled = true;
          submit.textContent = 'Signing in…';
          report('');
          try {
            const { data, error } = await cloud.auth.signInWithPassword({
              email: form.elements.email.value.trim(),
              password: password.value,
            });
            if (error || !data?.session || !data?.user) throw error || new Error();
            resolve(data.user);
          } catch (err) {
            if (err.status === 429) {
              report('Too many attempts. Please wait before trying again.');
            } else if (err.status >= 400 && err.status < 500) {
              report('Sign-in failed. Check your email and password or contact your administrator.');
            } else {
              report('Could not reach the sign-in service. Check your connection and try again.');
            }
            submit.disabled = false;
            submit.textContent = 'Sign in';
            password.focus();
          } finally {
            password.value = '';
          }
        };
        submit.disabled = false;
      });
    }

    const template = document.getElementById('workspaceTemplate');
    document.getElementById('loginPage').replaceWith(template.content);
    template.remove();
    document.title = 'COA Forms Portal · Government Accounting Forms';

    const dialog = document.getElementById('accountDialog');
    const signOut = document.getElementById('signOutBtn');
    cloud.userId = user.id;
    const badge = document.getElementById('dbStatusBadge');
    const panel = document.getElementById('adminPanel');
    const list = document.getElementById('accountList');
    const accountError = document.getElementById('accountError');
    const owners = document.getElementById('ownerFilter');
    const roleName = (admin) => admin ? 'Admin' : 'User';
    async function refreshAccounts() {
      const accounts = await cloud.accounts();
      const current = accounts.find((account) => account.user_id === user.id);
      if (!current) throw new Error('Unable to verify account access.');
      cloud.isAdmin = current.is_admin;
      cloud.ownerNames = new Map(accounts.map((account) => [account.user_id, account.email]));
      badge.textContent = 'Supabase · ' + roleName(cloud.isAdmin);
      document.getElementById('accountInfo').textContent = user.email + ' · ' + roleName(cloud.isAdmin);
      panel.hidden = owners.hidden = !cloud.isAdmin;
      list.replaceChildren();
      const selected = owners.value;
      owners.replaceChildren(new Option('All record owners', ''));
      if (!cloud.isAdmin) return;
      for (const account of accounts) {
        const self = account.user_id === user.id;
        const email = account.email || account.user_id;
        owners.add(new Option(self ? 'My records' : email, account.user_id));
        const row = document.createElement('div');
        row.className = 'role-row';
        const identity = document.createElement('div');
        identity.textContent = email + (self ? ' (you)' : '');
        const role = document.createElement('small');
        role.textContent = roleName(account.is_admin) + (account.confirmed ? '' : ' · Email unconfirmed');
        identity.append(role);
        row.append(identity);
        if (!self && (account.confirmed || account.is_admin)) {
          const button = document.createElement('button');
          button.className = 'btn btn-secondary btn-sm';
          button.textContent = account.is_admin ? 'Make User' : 'Make Admin';
          button.onclick = async () => {
            const question = account.is_admin
              ? 'Remove Admin access for ' + email + '? They will only have access to their own records.'
              : 'Give ' + email + ' Admin access to all saved records and role management?';
            if (!confirm(question)) return;
            button.disabled = true;
            accountError.hidden = true;
            try {
              await cloud.setAdmin(account.user_id, !account.is_admin);
              await refreshAccounts();
            } catch (err) {
              accountError.textContent = err.message;
              accountError.hidden = false;
              button.disabled = false;
            }
          };
          row.append(button);
        }
        list.append(row);
      }
      if (cloud.ownerNames.has(selected)) owners.value = selected;
    }

    try {
      await refreshAccounts();
    } catch {
      // No records or privileged actions until role verification succeeds.
      document.querySelector('.app-shell').remove();
      dialog.querySelector('h2').textContent = 'Cannot verify account access';
      accountError.textContent = 'Check your connection and reload the page to try again.';
      accountError.hidden = false;
      document.getElementById('closeAccount').remove();
      dialog.oncancel = (event) => event.preventDefault();
      signOut.onclick = async () => {
        await cloud.auth.signOut({ scope: 'local' });
        global.location.reload();
      };
      dialog.showModal();
      return null;
    }
    badge.onclick = async () => {
      accountError.hidden = true;
      dialog.showModal();
      try {
        const previous = cloud.isAdmin;
        await refreshAccounts();
        if (previous !== cloud.isAdmin) await cloud.refreshRecords?.();
      } catch (err) {
        panel.hidden = true;
        accountError.textContent = err.message;
        accountError.hidden = false;
      }
    };
    document.getElementById('closeAccount').onclick = () => dialog.close();

    function lock() {
      if (cloud.signedOut) return;
      cloud.signedOut = true;
      document.body.replaceChildren();
      global.location.reload();
    }

    const logout = document.getElementById('logoutBtn');
    logout.onclick = signOut.onclick = async () => {
      logout.disabled = signOut.disabled = true;
      try {
        if (cloud.flush && !(await cloud.flush()) &&
            !confirm('Some changes have not reached Supabase. Sign out and discard those changes?')) {
          logout.disabled = signOut.disabled = false;
          return;
        }
        const { error } = await cloud.auth.signOut({ scope: 'local' });
        if (error) throw error;
        lock();
      } catch {
        const message = document.getElementById('accountError');
        message.textContent = 'Could not sign out. Check your connection and try again.';
        message.hidden = false;
        if (!dialog.open) dialog.showModal();
        logout.disabled = signOut.disabled = false;
      }
    };

    let expiryTimer;
    cloud.auth.onAuthStateChange((event, session) => {
      clearTimeout(expiryTimer);
      if (event === 'SIGNED_OUT' || !session || session.user.id !== user.id) {
        lock();
      } else if (session.expires_at) {
        // Successful token refreshes reschedule the lock.
        expiryTimer = setTimeout(lock, Math.max(0, session.expires_at * 1000 - Date.now()));
      }
    });

    // Revalidate when returning from the browser's back/forward cache.
    global.addEventListener('pagehide', (event) => {
      if (event.persisted) document.body.hidden = true;
    });
    global.addEventListener('pageshow', (event) => {
      if (event.persisted) global.location.reload();
    });
    return cloud;
  }

  global.setupAccount = setupAccount;
})(window);
