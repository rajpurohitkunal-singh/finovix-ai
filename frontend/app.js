(() => {
  'use strict';

  const feedbackForm = document.getElementById('feedback-form');
  const feedbackStatus = document.getElementById('feedback-status');

  if (feedbackForm && feedbackStatus) {
    feedbackForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const name = new FormData(feedbackForm).get('name')?.toString().trim();
      feedbackStatus.textContent = name
        ? t('landing.feedback.thanksNamed', { name })
        : t('landing.feedback.thanks');
      feedbackForm.reset();
    });
  }

  const revealItems = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.body.classList.add('reveal-enabled');
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          currentObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    revealItems.forEach((item) => observer.observe(item));
  } else {
    revealItems.forEach((item) => item.classList.add('is-visible'));
  }

  if (document.body.dataset.page === 'privacy') {
    const privacyKey = 'finovix_privacy_mode';
    const toggle = document.getElementById('privacy-mode-toggle');
    const label = document.getElementById('privacy-toggle-text');
    const badge = document.getElementById('privacy-state-badge');
    const status = document.getElementById('privacy-feedback-bar');

    const updatePrivacyState = (enabled) => {
      if (label) label.textContent = t('privacy.modeState', {
        state: t(enabled ? 'privacy.on' : 'privacy.off'),
      });
      if (badge) badge.textContent = t(enabled ? 'privacy.badgeOn' : 'privacy.badge');
    };
    document.addEventListener('languagechange', () => updatePrivacyState(toggle?.checked || false));

    if (toggle instanceof HTMLInputElement) {
      toggle.checked = localStorage.getItem(privacyKey) === 'true';
      updatePrivacyState(toggle.checked);
      toggle.addEventListener('change', () => {
        localStorage.setItem(privacyKey, String(toggle.checked));
        updatePrivacyState(toggle.checked);
      });
    }

    document.getElementById('wipe-storage-btn')?.addEventListener('click', () => {
      localStorage.removeItem('finovix_session_id');
      localStorage.removeItem('finovix_analysis_data');
      if (status) {
        status.hidden = false;
        status.textContent = t('privacy.savedCleared');
      }
    });
  }
})();
