document.addEventListener('DOMContentLoaded', async () => {
  renderNavbar('login');

  const existingToken = getToken();
  const existingUser = getUser();
  if (existingToken && existingUser) {
    try {
      const me = await apiRequest('/api/auth/me');
      redirectAfterAuth(me.data.user);
      return;
    } catch {
      clearSession();
    }
  }

  const errorBox = document.getElementById('auth-error');
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const tabButtons = document.querySelectorAll('.tab-btn[data-tab]');

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.remove('hidden');
  }

  function clearError() {
    errorBox.textContent = '';
    errorBox.classList.add('hidden');
  }

  function redirectAfterAuth(user) {
    const params = new URLSearchParams(window.location.search);
    const redirectTarget = params.get('redirect');
    if (redirectTarget && redirectTarget.startsWith('/')) {
      window.location.href = redirectTarget;
      return;
    }
    window.location.href = user.role === 'admin' ? '/admin.html' : '/patient.html';
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      clearError();
      const targetTab = btn.dataset.tab;
      tabButtons.forEach((b) => b.classList.toggle('active', b === btn));
      loginForm.classList.toggle('hidden', targetTab !== 'login');
      registerForm.classList.toggle('hidden', targetTab !== 'register');
    });
  });

  async function performLogin(email, password) {
    clearError();
    try {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setSession(res.data.token, res.data.user);
      redirectAfterAuth(res.data.user);
    } catch (err) {
      showError(err.message);
    }
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    await performLogin(email, password);
  });

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();
    const name = document.getElementById('reg-name').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const phone = document.getElementById('reg-phone').value.trim();
    const password = document.getElementById('reg-password').value;

    try {
      const res = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, password }),
      });
      setSession(res.data.token, res.data.user);
      redirectAfterAuth(res.data.user);
    } catch (err) {
      showError(err.message);
    }
  });

  document.getElementById('demo-patient-btn').addEventListener('click', () => {
    performLogin('patient@clinic.com', 'Patient@123');
  });

  document.getElementById('demo-admin-btn').addEventListener('click', () => {
    performLogin('admin@clinic.com', 'Admin@123');
  });
});
