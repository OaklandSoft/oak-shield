// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — PIN prompt for extension pages (toolbar popup, settings page, warning page).
 * withPin(send) returns a send() that, when the background answers "locked", asks for the PIN in a
 * modal <dialog> of this page, unlocks, and retries the change once. The PIN is never asked inside
 * a web page: a page could read the keystrokes there.
 */
const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;

function waitText(retryAt) {
  const s = Math.max(1, Math.ceil((retryAt - Date.now()) / 1000));
  return t('pinWait', [s >= 120 ? Math.ceil(s / 60) + ' min' : s + ' s']);
}

/** Shows the prompt; resolves true once unlocked, false if cancelled. */
export function askPin(rawSend) {
  return new Promise((resolve) => {
    const mk = (tag, props = {}) => Object.assign(document.createElement(tag), props);
    const dlg = mk('dialog', { className: 'oak-pin' });
    const form = mk('form', { method: 'dialog' });
    const title = mk('p', { className: 'oak-pin-title' });
    const input = mk('input', { type: 'password', autocomplete: 'off', maxLength: 64 });
    const error = mk('p', { className: 'oak-pin-error', hidden: true });
    error.setAttribute('role', 'alert');
    const acts = mk('div', { className: 'oak-pin-acts' });
    const cancel = mk('button', { type: 'button', value: 'cancel' });
    const ok = mk('button', { type: 'submit', className: 'primary' });
    acts.append(cancel, ok);
    form.append(title, input, error, acts);
    dlg.append(form);
    title.textContent = t('pinPrompt');
    input.setAttribute('aria-label', t('pinPrompt'));
    cancel.textContent = t('pinCancel');
    ok.textContent = t('pinUnlock');
    const finish = (v) => { dlg.close(); dlg.remove(); resolve(v); };
    const showErr = (text) => { error.textContent = text; error.hidden = false; };
    cancel.addEventListener('click', () => finish(false));
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); finish(false); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      ok.disabled = true;
      try {
        const res = await chrome.runtime.sendMessage({ type: 'oak:unlock', pin: input.value });
        if (res && res.ok) { finish(true); return; }
        const err = res && res.error;
        if (err === 'too many attempts') {
          const st = await rawSend({ type: 'oak:pinStatus' }).catch(() => ({}));
          showErr(st.retryAt ? waitText(st.retryAt) : t('pinWrong'));
        } else showErr(t('pinWrong'));
        input.value = '';
        input.focus();
      } finally {
        ok.disabled = false;
      }
    });
    document.body.append(dlg);
    dlg.showModal();
    input.focus();
  });
}

export function withPin(rawSend) {
  return async function send(msg) {
    try {
      return await rawSend(msg);
    } catch (e) {
      if (!e || e.message !== 'locked') throw e;
      if (!(await askPin(rawSend))) throw Object.assign(new Error('cancelled'), { cancelled: true });
      return rawSend(msg);
    }
  };
}
