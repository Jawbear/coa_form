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
    document.getElementById('dbStatusBadge').onclick = () => dialog.showModal();
    document.getElementById('closeAccount').onclick = () => dialog.close();
    document.getElementById('accountInfo').textContent = 'Signed in as ' + user.email +
      '. Drafts and settings are saved to Supabase. Use Save to DB to add a record.';

    function lock() {
      if (cloud.signedOut) return;
      cloud.signedOut = true;
      document.body.replaceChildren();
      global.location.reload();
    }

    signOut.onclick = async () => {
      signOut.disabled = true;
      try {
        if (cloud.flush && !(await cloud.flush()) &&
            !confirm('Some changes have not reached Supabase. Sign out and discard those changes?')) {
          signOut.disabled = false;
          return;
        }
        const { error } = await cloud.auth.signOut({ scope: 'local' });
        if (error) throw error;
        lock();
      } catch {
        const message = document.getElementById('accountError');
        message.textContent = 'Could not sign out. Check your connection and try again.';
        message.hidden = false;
        signOut.disabled = false;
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
