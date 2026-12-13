(function (global) {
  'use strict';

  async function setupAccount() {
    const badge = document.getElementById('dbStatusBadge');
    const dialog = document.getElementById('accountDialog');
    const form = document.getElementById('signInForm');
    const signOut = document.getElementById('signOutBtn');
    const info = document.getElementById('accountInfo');
    const error = document.getElementById('accountError');

    function report(message) {
      error.textContent = message;
      error.hidden = !message;
    }

    badge.disabled = false;
    badge.onclick = () => dialog.showModal();
    document.getElementById('closeAccount').onclick = () => dialog.close();
    form.hidden = true;
    const projectKey = 'gam_supabase_project';
    const project = document.getElementById('projectForm');
    const forget = document.getElementById('forgetProject');
    const defaults = global.GAM_SUPABASE;
    const useLocalConfig = !defaults.url && !defaults.publishableKey;
    if (useLocalConfig && !localStorage.getItem(projectKey)) {
      badge.textContent = 'Local · Connect';
      project.hidden = false;
      info.textContent = 'Use the values from your Supabase Connect panel. This browser will remember the project. Never enter a secret key or database password here.';
      project.onsubmit = (event) => {
        event.preventDefault();
        const url = project.elements.projectUrl.value.trim().replace(/\/$/, '');
        const publishableKey = project.elements.publishableKey.value.trim();
        if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !/^sb_publishable_[\w-]+$/.test(publishableKey)) {
          report('Enter the project URL ending in .supabase.co and the sb_publishable_ key.');
          return;
        }
        localStorage.setItem(projectKey, JSON.stringify({ url, publishableKey }));
        global.location.reload();
      };
      return null;
    }
    forget.hidden = !useLocalConfig;
    forget.onclick = () => {
      localStorage.removeItem(projectKey);
      global.location.reload();
    };
    let cloud;
    let session;
    let config;
    try {
      config = useLocalConfig ? JSON.parse(localStorage.getItem(projectKey)) : defaults;
      cloud = global.GamCloud.connect(config);
      const current = await cloud.auth.getSession();
      if (current.error) throw current.error;
      session = current.data.session;
    } catch (err) {
      info.textContent = 'Could not configure Supabase. Local mode is active.';
      report(err.message);
      dialog.showModal();
      return null;
    }

    if (!session) {
      badge.textContent = 'Local · Sign in';
      form.hidden = false;
      info.textContent = 'Sign in to ' + new URL(config.url).hostname + '. Local drafts stay in this browser and are kept separate.';
      form.onsubmit = async (event) => {
        event.preventDefault();
        const button = form.querySelector('button');
        button.disabled = true;
        report('');
        try {
          const { error } = await cloud.auth.signInWithPassword({
            email: form.elements.email.value.trim(),
            password: form.elements.password.value,
          });
          if (error) throw error;
          global.location.reload();
        } catch (err) {
          report(err.message);
          button.disabled = false;
        } finally {
          form.elements.password.value = '';
        }
      };
      return null;
    }

    badge.textContent = 'Supabase';
    forget.hidden = true;
    badge.className = 'db-badge db-supabase';
    badge.title = 'Manage Supabase account';
    info.textContent = 'Signed in as ' + session.user.email +
      '. Save changes to Records before signing out. Unsaved edits are kept only in this tab.';
    signOut.hidden = false;
    signOut.onclick = async () => {
      signOut.disabled = true;
      try {
        const { error } = await cloud.auth.signOut({ scope: 'local' });
        if (error) throw error;
      } catch (err) {
        report(err.message);
        signOut.disabled = false;
      }
    };
    cloud.draftKey = 'gam_tab_' + session.user.id;
    cloud.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        cloud.signedOut = true;
        sessionStorage.removeItem(cloud.draftKey);
        global.location.reload();
      }
    });
    return cloud;
  }

  global.setupAccount = setupAccount;
})(window);
