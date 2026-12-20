'use strict';

/* =========================================================
   Teléfono AL — Lógica del marcador WebRTC y PWA
   ========================================================= */

const SIGNAL_URL = '/api/telefono/presencia';
const SIGNAL_SEND_URL = '/api/telefono/signal';

const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

const STORAGE_KEY_HISTORY = 'telefono_historial';
const STORAGE_KEY_CONTACTS = 'telefono_contactos';

const el = {
  fileWarning: document.getElementById('file-warning'),
  authPanel: document.getElementById('phone-auth-panel'),
  appPanel: document.getElementById('phone-app-panel'),
  headerActions: document.getElementById('phone-header-actions'),
  userAvatar: document.getElementById('phone-user-avatar'),
  userName: document.getElementById('phone-user-name'),
  userChip: document.getElementById('phone-user-chip'),
  btnLogout: document.getElementById('btn-telefono-logout'),

  loginForm: document.getElementById('form-phone-login'),
  loginError: document.getElementById('phone-login-error'),
  regForm: document.getElementById('form-phone-registro'),
  regError: document.getElementById('phone-registro-error'),

  statusDot: document.getElementById('phone-status-dot'),
  statusText: document.getElementById('phone-status-text'),

  viewDialer: document.getElementById('phone-view-dialer'),
  viewContacts: document.getElementById('phone-view-contacts'),
  viewHistory: document.getElementById('phone-view-history'),
  navTabs: document.querySelectorAll('.phone-nav-tab'),

  targetInput: document.getElementById('phone-target'),
  keypad: document.getElementById('phone-keypad'),
  btnCall: document.getElementById('btn-call'),

  contactsList: document.getElementById('phone-contacts-list'),
  contactsEmpty: document.getElementById('phone-contacts-empty'),
  btnAddContact: document.getElementById('btn-add-contact'),
  formAddContact: document.getElementById('form-add-contact'),
  contactEmailInput: document.querySelector('#form-add-contact input[name="contactEmail"]'),
  btnSaveContact: document.getElementById('btn-save-contact'),
  btnCancelContact: document.getElementById('btn-cancel-contact'),
  contactError: document.getElementById('contact-error'),

  historyList: document.getElementById('phone-history-list'),
  historyEmpty: document.getElementById('phone-history-empty'),
  btnClearHistory: document.getElementById('btn-clear-history'),

  incomingOverlay: document.getElementById('phone-incoming'),
  incomingFrom: document.getElementById('phone-incoming-from'),
  btnAnswer: document.getElementById('btn-answer'),
  btnReject: document.getElementById('btn-reject'),

  activeOverlay: document.getElementById('phone-active'),
  activePeer: document.getElementById('phone-active-peer'),
  timer: document.getElementById('phone-timer'),
  btnMute: document.getElementById('btn-mute'),
  btnHangup: document.getElementById('btn-hangup'),

  ringtone: document.getElementById('phone-ringtone'),
  remoteAudio: document.getElementById('phone-remote')
};

let currentUser = null;
let eventSource = null;
let pc = null;
let localStream = null;
let activePeerEmail = null;
let incomingOfferData = null;
let callTimer = null;
let callSeconds = 0;
let isMuted = false;
let iceCandidateQueue = [];

/* ---------- Inicialización ---------- */

document.addEventListener('DOMContentLoaded', async () => {
  if (window.location.protocol === 'file:') {
    el.fileWarning.hidden = false;
    return;
  }

  bindAuthTabs();
  bindNavTabs();
  bindKeypad();
  bindActions();

  try {
    const data = await Api.get('/api/sesion');
    if (data && data.usuario) {
      setAuthenticatedUser(data.usuario);
    } else {
      showAuthPanel();
    }
  } catch (err) {
    showAuthPanel();
  }

  renderHistory();
  renderContacts();
});

function showAuthPanel() {
  el.authPanel.hidden = false;
  el.appPanel.hidden = true;
  el.headerActions.hidden = true;
}

function setAuthenticatedUser(user) {
  currentUser = user;
  el.userName.textContent = user.nombre;
  el.userAvatar.textContent = (user.nombre || 'U').charAt(0).toUpperCase();
  el.userChip.title = user.email;
  el.authPanel.hidden = true;
  el.appPanel.hidden = false;
  el.headerActions.hidden = false;

  connectSignaling();
}

/* ---------- Autenticación ---------- */

function bindAuthTabs() {
  document.querySelectorAll('[data-phone-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-phone-tab');
      const isReg = tab === 'registro';
      document.querySelectorAll('[data-phone-tab]').forEach((b) => {
        const active = b.getAttribute('data-phone-tab') === tab;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      el.loginForm.hidden = isReg;
      el.regForm.hidden = !isReg;
    });
  });

  el.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    el.loginError.hidden = true;
    const email = el.loginForm.elements.email.value.trim();
    const password = el.loginForm.elements.password.value;
    const submitBtn = el.loginForm.querySelector('button[type="submit"]');
    UI.setBusy(submitBtn, true, 'Entrando...');
    try {
      const data = await Api.post('/api/login', { email, password });
      setAuthenticatedUser(data.usuario);
      UI.toast('Sesión iniciada. Hola, ' + data.usuario.nombre, 'success');
    } catch (err) {
      el.loginError.textContent = err.message;
      el.loginError.hidden = false;
    } finally {
      UI.setBusy(submitBtn, false);
    }
  });

  el.regForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    el.regError.hidden = true;
    const nombre = el.regForm.elements.nombre.value.trim();
    const email = el.regForm.elements.email.value.trim();
    const password = el.regForm.elements.password.value;
    const submitBtn = el.regForm.querySelector('button[type="submit"]');
    UI.setBusy(submitBtn, true, 'Creando...');
    try {
      const data = await Api.post('/api/registro', { nombre, email, password });
      setAuthenticatedUser(data.usuario);
      UI.toast('Cuenta creada. ¡Bienvenido!', 'success');
    } catch (err) {
      el.regError.textContent = err.message;
      el.regError.hidden = false;
    } finally {
      UI.setBusy(submitBtn, false);
    }
  });

  el.btnLogout.addEventListener('click', async () => {
    try {
      await Api.post('/api/logout', {});
    } catch (e) {}
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    cleanupCall(false);
    currentUser = null;
    showAuthPanel();
    UI.toast('Sesión cerrada.', 'info');
  });
}

/* ---------- Navegación de vistas ---------- */

function bindNavTabs() {
  el.navTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const view = btn.getAttribute('data-phone-view');
      el.navTabs.forEach((b) => b.classList.toggle('is-active', b === btn));
      el.viewDialer.hidden = view !== 'dialer';
      el.viewContacts.hidden = view !== 'contacts';
      el.viewHistory.hidden = view !== 'history';
    });
  });
}

function bindKeypad() {
  el.targetInput.addEventListener('input', () => {
    const val = el.targetInput.value.trim();
    el.btnCall.disabled = !val || !isValidEmail(val);
  });

  el.keypad.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-key]');
    if (!btn) return;
    const key = btn.dataset.key;
    if (key === 'back') {
      el.targetInput.value = el.targetInput.value.slice(0, -1);
    } else {
      const digit = key.replace(/[*#]/, '');
      el.targetInput.value += digit;
    }
    el.targetInput.dispatchEvent(new Event('input'));
  });
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/* ---------- Señalización (SSE) ---------- */

function connectSignaling() {
  if (eventSource) {
    try { eventSource.close(); } catch (e) {}
    eventSource = null;
  }

  setStatus('Conectando...', false);
  eventSource = new EventSource(SIGNAL_URL, { withCredentials: true });

  eventSource.onopen = () => {
    setStatus('Conectado y listo', true);
  };

  eventSource.addEventListener('registered', (e) => {
    try {
      const data = JSON.parse(e.data);
      if (data && data.user) {
        setStatus(`Conectado como ${data.user.email}`, true);
      }
    } catch (err) {}
  });

  eventSource.addEventListener('signal', async (e) => {
    try {
      const msg = JSON.parse(e.data);
      await handleIncomingSignal(msg);
    } catch (err) {
      console.error('Error procesando señal:', err);
    }
  });

  eventSource.onerror = () => {
    setStatus('Desconectado (reintentando...)', false);
  };
}

function setStatus(text, online) {
  if (!el.statusText || !el.statusDot) return;
  el.statusText.textContent = text;
  el.statusDot.className = 'dot ' + (online ? 'online' : '');
}

async function sendSignal(to, payload) {
  const res = await fetch(SIGNAL_SEND_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ to, ...payload })
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Error al enviar señal');
  }
  return res.json();
}

/* ---------- WebRTC & Llamadas ---------- */

async function handleIncomingSignal(msg) {
  const { from, fromName, type, offer, answer, candidate } = msg;

  if (type === 'offer') {
    if (pc || activePeerEmail) {
      // Ocupado o llamada en curso
      sendSignal(from, { type: 'hangup' }).catch(() => {});
      return;
    }
    incomingOfferData = { from, fromName, offer };
    el.incomingFrom.textContent = fromName || from;
    playRingtone();
    el.incomingOverlay.hidden = false;
    return;
  }

  if (type === 'answer' && pc) {
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
      processIceQueue();
    } catch (err) {
      console.error('Error aplicando answer:', err);
      cleanupCall(true);
    }
    return;
  }

  if (type === 'ice' && candidate) {
    const cand = new RTCIceCandidate(candidate);
    if (pc && pc.remoteDescription && pc.remoteDescription.type) {
      try {
        await pc.addIceCandidate(cand);
      } catch (e) {}
    } else {
      iceCandidateQueue.push(cand);
    }
    return;
  }

  if (type === 'hangup') {
    UI.toast('Llamada finalizada por el otro usuario.', 'info');
    cleanupCall(false);
  }
}

async function processIceQueue() {
  while (iceCandidateQueue.length > 0 && pc && pc.remoteDescription && pc.remoteDescription.type) {
    const cand = iceCandidateQueue.shift();
    try {
      await pc.addIceCandidate(cand);
    } catch (e) {}
  }
}

function createPeerConnection(peerEmail) {
  const connection = new RTCPeerConnection(RTC_CONFIG);
  activePeerEmail = peerEmail;

  connection.onicecandidate = (event) => {
    if (event.candidate) {
      sendSignal(peerEmail, { type: 'ice', candidate: event.candidate }).catch(() => {});
    }
  };

  connection.ontrack = (event) => {
    const [stream] = event.streams;
    if (stream && el.remoteAudio) {
      el.remoteAudio.srcObject = stream;
      el.remoteAudio.play().catch(() => {});
    }
  };

  connection.onconnectionstatechange = () => {
    if (connection.connectionState === 'connected') {
      stopRingtone();
      el.incomingOverlay.hidden = true;
      el.activeOverlay.hidden = false;
      el.activePeer.textContent = peerEmail;
      startTimer();
      addHistory({ peer: peerEmail, type: 'Saliente / Activa', time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
    } else if (['disconnected', 'failed', 'closed'].includes(connection.connectionState)) {
      cleanupCall(false);
    }
  };

  return connection;
}

async function startCall(targetEmail) {
  if (!targetEmail || !isValidEmail(targetEmail)) {
    UI.toast('Introduce un email válido.', 'error');
    return;
  }

  try {
    localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  } catch (err) {
    UI.toast('No se pudo acceder al micrófono. Revisa los permisos.', 'error');
    return;
  }

  pc = createPeerConnection(targetEmail);
  localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));

  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await sendSignal(targetEmail, { type: 'offer', offer });
    UI.toast(`Llamando a ${targetEmail}...`, 'info');
    setStatus(`Llamando a ${targetEmail}`, true);
  } catch (err) {
    UI.toast('Error al iniciar la llamada: ' + err.message, 'error');
    cleanupCall(true);
  }
}

async function answerIncomingCall() {
  if (!incomingOfferData) return;
  stopRingtone();
  el.incomingOverlay.hidden = true;

  try {
    localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  } catch (err) {
    UI.toast('No se pudo acceder al micrófono.', 'error');
    cleanupCall(false);
    return;
  }

  const fromEmail = incomingOfferData.from;
  pc = createPeerConnection(fromEmail);
  localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));

  try {
    await pc.setRemoteDescription(new RTCSessionDescription(incomingOfferData.offer));
    processIceQueue();

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await sendSignal(fromEmail, { type: 'answer', answer });

    el.activeOverlay.hidden = false;
    el.activePeer.textContent = fromEmail;
    startTimer();
    addHistory({ peer: fromEmail, type: 'Entrante / Activa', time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
  } catch (err) {
    UI.toast('Error al aceptar la llamada.', 'error');
    cleanupCall(false);
  }

  incomingOfferData = null;
}

function rejectIncomingCall() {
  stopRingtone();
  if (incomingOfferData) {
    sendSignal(incomingOfferData.from, { type: 'hangup' }).catch(() => {});
    incomingOfferData = null;
  }
  el.incomingOverlay.hidden = true;
}

function cleanupCall(notifyPeer = true) {
  if (notifyPeer && activePeerEmail) {
    sendSignal(activePeerEmail, { type: 'hangup' }).catch(() => {});
  }
  stopRingtone();

  if (pc) {
    try { pc.close(); } catch (e) {}
    pc = null;
  }

  if (localStream) {
    localStream.getTracks().forEach((t) => t.stop());
    localStream = null;
  }

  if (el.remoteAudio) el.remoteAudio.srcObject = null;

  isMuted = false;
  el.btnMute.textContent = 'Silenciar micro';
  stopTimer();

  el.incomingOverlay.hidden = true;
  el.activeOverlay.hidden = true;
  activePeerEmail = null;
  incomingOfferData = null;
  iceCandidateQueue = [];

  setStatus(currentUser ? `Conectado como ${currentUser.email}` : 'Desconectado', Boolean(currentUser));
}

function bindActions() {
  el.btnCall.addEventListener('click', () => {
    const target = el.targetInput.value.trim();
    if (target) startCall(target);
  });

  el.btnAnswer.addEventListener('click', answerIncomingCall);
  el.btnReject.addEventListener('click', rejectIncomingCall);

  el.btnHangup.addEventListener('click', () => {
    cleanupCall(true);
    UI.toast('Llamada finalizada.', 'info');
  });

  el.btnMute.addEventListener('click', () => {
    if (!localStream) return;
    isMuted = !isMuted;
    localStream.getAudioTracks().forEach((t) => (t.enabled = !isMuted));
    el.btnMute.textContent = isMuted ? 'Activar micro' : 'Silenciar micro';
  });

  /* Contactos UI */
  el.btnAddContact.addEventListener('click', () => {
    el.formAddContact.hidden = false;
    el.btnAddContact.hidden = true;
    el.contactError.hidden = true;
    el.contactEmailInput.value = '';
  });

  el.btnCancelContact.addEventListener('click', () => {
    el.formAddContact.hidden = true;
    el.btnAddContact.hidden = false;
  });

  el.btnSaveContact.addEventListener('click', () => {
    const email = el.contactEmailInput.value.trim();
    if (!isValidEmail(email)) {
      el.contactError.textContent = 'Introduce un email válido.';
      el.contactError.hidden = false;
      return;
    }
    saveContact(email);
    el.formAddContact.hidden = true;
    el.btnAddContact.hidden = false;
  });

  el.btnClearHistory.addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY_HISTORY);
    renderHistory();
    UI.toast('Historial vaciado.', 'info');
  });

  /* Delegación para llamar desde contactos/historial */
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-dial]');
    if (!btn) return;
    const email = btn.getAttribute('data-dial');
    if (email) {
      el.targetInput.value = email;
      el.targetInput.dispatchEvent(new Event('input'));
      // Cambiar a vista marcador
      el.navTabs.forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-phone-view') === 'dialer'));
      el.viewDialer.hidden = false;
      el.viewContacts.hidden = true;
      el.viewHistory.hidden = true;
      startCall(email);
    }
  });
}

/* ---------- Temporizador y Tono ---------- */

function startTimer() {
  stopTimer();
  callSeconds = 0;
  el.timer.textContent = '00:00';
  callTimer = setInterval(() => {
    callSeconds++;
    const m = Math.floor(callSeconds / 60);
    const s = callSeconds % 60;
    el.timer.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }, 1000);
}

function stopTimer() {
  if (callTimer) {
    clearInterval(callTimer);
    callTimer = null;
  }
}

function playRingtone() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.4);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    window._ringOsc = osc;
    window._ringGain = gain;
  } catch (e) {}
}

function stopRingtone() {
  if (window._ringOsc) {
    try { window._ringOsc.stop(); } catch (e) {}
    window._ringOsc = null;
  }
  if (window._ringGain) {
    try { window._ringGain.gain.setValueAtTime(0, window._ringGain.context.currentTime); } catch (e) {}
    window._ringGain = null;
  }
}

/* ---------- Almacenamiento Local (Contactos e Historial) ---------- */

function getStorageKey(base) {
  return currentUser ? `${base}_${currentUser.email}` : base;
}

function saveContact(email) {
  const key = getStorageKey(STORAGE_KEY_CONTACTS);
  const contacts = JSON.parse(localStorage.getItem(key) || '[]');
  if (contacts.some((c) => c.email === email)) return;
  contacts.push({ email, name: email.split('@')[0], added: new Date().toISOString() });
  localStorage.setItem(key, JSON.stringify(contacts));
  renderContacts();
  UI.toast('Contacto guardado.', 'success');
}

function renderContacts() {
  const key = getStorageKey(STORAGE_KEY_CONTACTS);
  const contacts = JSON.parse(localStorage.getItem(key) || '[]');
  el.contactsList.innerHTML = '';
  if (contacts.length === 0) {
    el.contactsEmpty.hidden = false;
    return;
  }
  el.contactsEmpty.hidden = true;
  contacts.forEach((c) => {
    const li = document.createElement('li');
    li.className = 'phone-item';
    li.innerHTML = `
      <div class="phone-item__info">
        <span class="phone-item__name">${escapeHtml(c.name)}</span>
        <span class="phone-item__meta">${escapeHtml(c.email)}</span>
      </div>
      <div class="phone-item__actions">
        <button class="btn btn--primary btn--sm" type="button" data-dial="${escapeHtml(c.email)}">Llamar</button>
      </div>
    `;
    el.contactsList.appendChild(li);
  });
}

function addHistory(entry) {
  const key = getStorageKey(STORAGE_KEY_HISTORY);
  const history = JSON.parse(localStorage.getItem(key) || '[]');
  history.unshift(entry);
  if (history.length > 50) history.length = 50;
  localStorage.setItem(key, JSON.stringify(history));
  renderHistory();
}

function renderHistory() {
  const key = getStorageKey(STORAGE_KEY_HISTORY);
  const history = JSON.parse(localStorage.getItem(key) || '[]');
  el.historyList.innerHTML = '';
  if (history.length === 0) {
    el.historyEmpty.hidden = false;
    return;
  }
  el.historyEmpty.hidden = true;
  history.forEach((h) => {
    const li = document.createElement('li');
    li.className = 'phone-item';
    li.innerHTML = `
      <div class="phone-item__info">
        <span class="phone-item__name">${escapeHtml(h.peer)}</span>
        <span class="phone-item__meta">${escapeHtml(h.type)} · ${escapeHtml(h.time)}</span>
      </div>
      <div class="phone-item__actions">
        <button class="btn btn--ghost btn--sm" type="button" data-dial="${escapeHtml(h.peer)}">Llamar</button>
      </div>
    `;
    el.historyList.appendChild(li);
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}
