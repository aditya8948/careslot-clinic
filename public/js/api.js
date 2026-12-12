const STORAGE_TOKEN_KEY = 'careslot_token';
const STORAGE_USER_KEY = 'careslot_user';

function getToken() {
  return localStorage.getItem(STORAGE_TOKEN_KEY);
}

function getUser() {
  const raw = localStorage.getItem(STORAGE_USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function setSession(token, user) {
  localStorage.setItem(STORAGE_TOKEN_KEY, token);
  localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem(STORAGE_TOKEN_KEY);
  localStorage.removeItem(STORAGE_USER_KEY);
}

async function apiRequest(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && token) {
      clearSession();
    }
    throw new Error(payload.message || `Request failed (${response.status})`);
  }
  return payload;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTime12h(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${String(hour12).padStart(2, '0')}:${mStr} ${period}`;
}

function formatReadableDate(dateStr) {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

let toastTimer = null;
function showToast(message, type = 'success') {
  let toastEl = document.getElementById('toast');
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.id = 'toast';
    toastEl.className = 'toast';
    document.body.appendChild(toastEl);
  }
  toastEl.textContent = message;
  toastEl.className = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.className = 'toast';
  }, 3400);
}

function renderNavbar(activePage = 'home') {
  const navContainer = document.getElementById('navbar-links');
  if (!navContainer) return;

  const user = getUser();
  const links = [];

  if (user && user.role === 'patient') {
    links.push(
      `<a class="nav-link ${activePage === 'patient' ? 'active' : ''}" href="/patient.html">My Appointments</a>`
    );
  }
  if (user && user.role === 'admin') {
    links.push(
      `<a class="nav-link ${activePage === 'admin' ? 'active' : ''}" href="/admin.html">Admin Dashboard</a>`
    );
  }

  if (user) {
    links.push(
      `<span class="user-pill"><span class="user-name">${escapeHtml(user.name)}</span><span class="user-role">${escapeHtml(user.role)}</span></span>`
    );
    links.push('<button type="button" id="logout-btn" class="btn btn-outline btn-sm">Logout</button>');
  } else {
    links.push(
      `<a class="btn btn-primary btn-sm" href="/login.html">Login / Register</a>`
    );
  }

  navContainer.innerHTML = links.join('');
  const logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      clearSession();
      window.location.href = '/login.html';
    });
  }
}

async function requireAuth(expectedRole) {
  const token = getToken();
  let user = getUser();
  if (!token || !user) {
    window.location.href = '/login.html';
    return null;
  }

  try {
    const res = await apiRequest('/api/auth/me');
    user = res.data.user;
    setSession(token, user);
  } catch {
    clearSession();
    window.location.href = '/login.html';
    return null;
  }

  if (expectedRole && user.role !== expectedRole) {
    window.location.href = user.role === 'admin' ? '/admin.html' : '/patient.html';
    return null;
  }
  return user;
}
