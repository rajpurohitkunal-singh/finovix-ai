(() => {
  'use strict';

  const renderShell = () => {
    const loginEntry = '/login';
    const page = document.body.dataset.page || 'landing';
    const header = document.getElementById('site-header');
    const footer = document.getElementById('site-footer');
    const legacyHashPage = /^#(\d+)$/.exec(window.location.hash);

    if (page === 'landing' && legacyHashPage) {
      window.location.replace(loginEntry);
      return;
    }

    const navItems = page === 'landing'
      ? [
          { label: t('nav.home'), href: '#home' },
          { label: t('nav.features'), href: '#features' },
          { label: t('nav.faq'), href: '#faq' },
        ]
      : [
          { label: t('nav.home'), href: '/' },
          { label: t('nav.features'), href: '/#features' },
          { label: t('nav.faq'), href: '/#faq' },
        ];

    if (header) {
      header.innerHTML = `
        <nav class="landing-nav" aria-label="${t('nav.main')}">
          <a class="landing-brand" href="/" aria-label="${t('nav.brandHome')}">
            <span class="landing-brand-mark" aria-hidden="true">F<span>.</span></span>
            <span>Finovix</span>
          </a>
          <button class="landing-menu-toggle" type="button" aria-expanded="false" aria-controls="landing-nav-links" aria-label="${t('nav.openMenu')}">
            <span></span><span></span><span></span>
          </button>
          <div class="landing-nav-links" id="landing-nav-links">
            ${navItems.map((item) => `<a href="${item.href}">${item.label}</a>`).join('')}
            <a class="landing-login-link" href="${loginEntry}">${t('nav.login')}</a>
            ${languageSwitcherMarkup()}
          </div>
        </nav>
      `;

      const menuButton = header.querySelector('.landing-menu-toggle');
      const links = header.querySelector('.landing-nav-links');
      menuButton?.addEventListener('click', () => {
        const isExpanded = menuButton.getAttribute('aria-expanded') === 'true';
        menuButton.setAttribute('aria-expanded', String(!isExpanded));
        menuButton.setAttribute('aria-label', isExpanded ? t('nav.openMenu') : t('nav.closeMenu'));
        links?.classList.toggle('is-open', !isExpanded);
      });

      links?.addEventListener('click', (event) => {
        if (event.target instanceof HTMLAnchorElement) {
          menuButton?.setAttribute('aria-expanded', 'false');
          menuButton?.setAttribute('aria-label', t('nav.openMenu'));
          links.classList.remove('is-open');
        }
      });
    }

    if (footer) {
      footer.innerHTML = `
        <div class="container landing-footer-inner">
          <a class="landing-brand" href="/">
            <span class="landing-brand-mark" aria-hidden="true">F<span>.</span></span>
            <span>Finovix</span>
          </a>
          <p>${t('landing.footer.tagline')}</p>
          <div class="landing-footer-links">
            <a href="/privacy">${t('nav.privacy')}</a>
            <a href="/contact">${t('nav.contact')}</a>
          </div>
        </div>
      `;
    }
  };

  window.i18nReady.then(renderShell);
  document.addEventListener('languagechange', renderShell);
})();
