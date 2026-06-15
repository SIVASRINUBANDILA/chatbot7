/**
 * frontend/auth-helper.js — Shared utilities for all auth pages.
 */

/** Toggle password visibility */
function togglePwd(inputId, btn) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  const isHidden = inp.type === 'password';
  inp.type = isHidden ? 'text' : 'password';
  btn.textContent = isHidden ? '🙈' : '👁';
}

/** Show a styled message box */
function showMsg(text, type, boxId = 'msg-box') {
  const box = document.getElementById(boxId);
  if (!box) return;
  const icons = { success: '✅ ', error: '⚠ ', warn: '🔔 ' };
  box.className = 'msg-box ' + type;
  box.innerHTML = (icons[type] || '') + text;
  box.style.display = 'flex';
}

/** Parse current page query params using native URLSearchParams */
function getQueryParams() {
  return Object.fromEntries(new URLSearchParams(window.location.search));
}

/** Redirect to index.html if a valid JWT is already stored */
function redirectIfLoggedIn() {
  const token = localStorage.getItem('ragToken');
  if (!token) return;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    if (payload.exp > Date.now() / 1000) window.location.href = 'index.html';
  } catch {
    localStorage.removeItem('ragToken');
    localStorage.removeItem('ragUser');
  }
}

document.addEventListener('DOMContentLoaded', redirectIfLoggedIn);
