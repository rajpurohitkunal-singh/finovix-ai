(() => {
  'use strict';

  const DEMO_ID = 'demo@finovix.in';
  const DEMO_PASSWORD = 'Demo@123';
  const AUTH_KEY = 'finovix_auth';
  const DASHBOARD_ENTRY = '/dashboard';

  const form = document.getElementById('login-form');
  const card = document.getElementById('login-card');
  const idInput = document.getElementById('login-id');
  const passwordInput = document.getElementById('login-password');
  const passwordToggle = document.getElementById('password-toggle');
  const errorMessage = document.getElementById('login-error');
  const submitButton = document.getElementById('login-submit');

  if (
    !(form instanceof HTMLFormElement) ||
    !(card instanceof HTMLElement) ||
    !(idInput instanceof HTMLInputElement) ||
    !(passwordInput instanceof HTMLInputElement) ||
    !(passwordToggle instanceof HTMLButtonElement) ||
    !(errorMessage instanceof HTMLElement) ||
    !(submitButton instanceof HTMLButtonElement)
  ) {
    return;
  }

  const renderPasswordToggle = (showPassword) => {
    passwordToggle.textContent = t(showPassword ? 'login.hide' : 'login.show');
    passwordToggle.setAttribute('aria-label', t(showPassword ? 'login.hidePassword' : 'login.showPassword'));
    passwordToggle.setAttribute('aria-pressed', String(showPassword));
  };

  passwordToggle.addEventListener('click', () => {
    const showPassword = passwordInput.type === 'password';
    passwordInput.type = showPassword ? 'text' : 'password';
    renderPasswordToggle(showPassword);
    passwordInput.focus();
  });
  document.addEventListener('languagechange', () => {
    renderPasswordToggle(passwordInput.type === 'text');
    if (!submitButton.disabled) submitButton.textContent = t('login.submit');
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    errorMessage.hidden = true;
    errorMessage.textContent = '';

    const loginId = idInput.value.trim();
    const password = passwordInput.value;
    if (!loginId || !password) {
      errorMessage.textContent = t('login.required');
      errorMessage.hidden = false;
      return;
    }

    if (loginId !== DEMO_ID || password !== DEMO_PASSWORD) {
      errorMessage.textContent = t('login.invalid');
      errorMessage.hidden = false;
      card.classList.remove('login-card-shake');
      void card.offsetWidth;
      card.classList.add('login-card-shake');
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = t('login.loggingIn');
    sessionStorage.setItem(AUTH_KEY, 'true');
    window.setTimeout(() => {
      window.location.href = DASHBOARD_ENTRY;
    }, 600);
  });
})();
