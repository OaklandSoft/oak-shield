// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — "PIN" section of the settings page (phase 7). The PIN itself is checked and stored
// (as a PBKDF2 hash) by the background; this page never keeps it.
import { addRenderer, send, change, el, t, showError, showStatus } from './options.js';

// Elements by id: each page knows which kind of element each id is (input, button…).
const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));

function pinForm(id, submitLabel, onPin) {
  const form = el('form', { class: 'add-row', id });
  const a = el('input', { type: 'password', id: id + '-1', autocomplete: 'new-password', maxlength: '64', placeholder: t('optPinNew') });
  const b = el('input', { type: 'password', id: id + '-2', autocomplete: 'new-password', maxlength: '64', placeholder: t('optPinRepeat') });
  form.append(a, b, el('button', { type: 'submit', class: 'primary' }, submitLabel));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (a.value.length < 4) { showError(new Error(t('optPinTooShort'))); return; }
    if (a.value !== b.value) { showError(new Error(t('optPinMismatch'))); return; }
    await onPin(a.value);
  });
  return form;
}

async function savePin(pin) {
  try {
    const { recovery } = await send({ type: 'oak:setPin', pin });
    $('pin-recovery-code').textContent = recovery;
    $('pin-recovery').hidden = false;
    showStatus(t('optPinSaved'));
  } catch (e) {
    showError(e);
  }
}

function render(state) {
  const body = $('pin-body');
  body.replaceChildren();
  const pin = state.pin || { set: false };
  if (!pin.set) {
    body.append(el('p', { class: 'pin-state', id: 'pin-state' }, t('optPinOff')), pinForm('pin-new', t('optPinSet'), savePin));
    return;
  }
  const mins = Math.max(1, Math.ceil((pin.unlockedUntil - Date.now()) / 60000));
  body.append(el('p', { class: 'pin-state', id: 'pin-state' }, pin.unlocked ? t('optPinUnlocked', [String(mins)]) : t('optPinLocked')));

  const buttons = el('div', { class: 'buttons' });
  const lockBtn = el('button', { type: 'button', id: 'pin-lock' }, t('optPinLockNow'));
  lockBtn.disabled = !pin.unlocked;
  lockBtn.addEventListener('click', () => change({ type: 'oak:lock' }));
  const removeBtn = el('button', { type: 'button', id: 'pin-remove', class: 'danger' }, t('optPinRemove'));
  removeBtn.addEventListener('click', async () => {
    if (!confirm(t('optPinRemoveConfirm'))) return;
    await change({ type: 'oak:removePin' }, t('optPinRemoved'));
  });
  buttons.append(lockBtn, removeBtn);
  body.append(buttons);

  body.append(el('h3', {}, t('optPinChange')), pinForm('pin-change', t('optPinChangeButton'), savePin));

  body.append(el('h3', {}, t('optPinForgot')), el('p', { class: 'help' }, t('optPinForgotHelp')));
  const rec = el('form', { class: 'add-row', id: 'pin-recover' });
  const code = el('input', { type: 'text', id: 'pin-recover-input', autocomplete: 'off', spellcheck: 'false', maxlength: '40', placeholder: 'XXXXX-XXXXX-XXXXX-XXXXX' });
  rec.append(code, el('button', { type: 'submit' }, t('optPinRecover')));
  rec.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await send({ type: 'oak:recoverPin', code: code.value });
      showStatus(t('optPinRemoved'));
    } catch (err) {
      let text = t('optPinBadCode');
      if (err.message === 'too many attempts') {
        const st = await send({ type: 'oak:pinStatus' }).catch(() => ({}));
        if (st.retryAt) text = t('pinWait', [Math.max(1, Math.ceil((st.retryAt - Date.now()) / 1000)) + ' s']);
      }
      showError(new Error(text));
    }
  });
  body.append(rec);
}

$('pin-recovery-done').addEventListener('click', () => {
  $('pin-recovery').hidden = true;
  $('pin-recovery-code').textContent = '';
});

addRenderer(render);
