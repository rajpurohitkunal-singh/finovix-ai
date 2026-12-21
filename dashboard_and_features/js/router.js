const pages = [
    "Dashboard",
    "Transactions",
    "My Plans",
    "Spending Analytics",
    "FinoChat",
    "Savings Goals",
    "Investment Insights",
    "Notifications",
    "Settings",
    "Profile",
    "Cash Flow Forecast",
    "Scam Radar",
  ],
  pageLabelKeys = [
    "nav.dashboard", "nav.transactions", "nav.plans", "nav.analytics",
    "nav.finoChat", "nav.savingsGoals", "nav.investments", "nav.notifications",
    "nav.settings", "nav.profile", "nav.cashFlow", "nav.scamRadar",
  ],
  systemTheme = matchMedia("(prefers-color-scheme: light)");
const pageSlugs = [
  "dashboard",
  "transactions",
  "my-plans",
  "spending-analytics",
  "money-coach",
  "savings-goal",
  "investment-insights",
  "notifications",
  "settings",
  "profile",
  "cash-flow-forecast",
  "scam-radar",
];
const pagePaths = pageSlugs.map((slug, index) =>
  index === 0 ? "/dashboard" : `/dashboard/${slug}`,
);
function routeForPage(index) {
  return pagePaths[index] || pagePaths[0];
}
let page = 0;
function shell() {
  let light =
    db.theme === "Light" || (db.theme === "System" && systemTheme.matches);
  document.documentElement.classList.toggle("light", light);
  document.body.dataset.page = String(page);

  // Keep the primary sidebar focused on the main destinations.
  const primary = getOnboardingAnswers()?.q1?.includes("stay_safe")
    ? [0, 11, 2, 4, 5, 6]
    : [0, 2, 4, 5, 6, 11];
  $("nav").innerHTML = primary
    .map((i) =>
      '<a class="' +
      (page === i ? "active" : "") +
      '" href="' +
      routeForPage(i) +
      '" data-dashboard-page="' +
      i +
      '">' +
      (i === 2
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3v18M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>'
        : i === 4
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a9 9 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3H13a8.5 8.5 0 0 1 8 8.5Z"/></svg>'
          : i === 5
            ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
            : i === 11
              ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 20 7v5c0 4.7-3.3 8-8 9-4.7-1-8-4.3-8-9V7l8-4Z"/><path d="m9 12 2 2 4-4"/></svg>'
              : icon(i)) +
      t(pageLabelKeys[i]) +
      "</a>",
    )
    .join("");

  const dateText = formatSearchDate(today);
  const pageSubtitle = page === 11
    ? t("scam.subtitle")
    : dateText;
  const initials = db.name
    .split(/ +/)
    .map((x) => x[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  $("header").innerHTML =
    btn(icon(10), "menu", "plain mobile-menu", t("nav.toggleNavigation")) +
    '<div class="page-heading"><h1>' +
    t(pageLabelKeys[page]) +
    '</h1><p' + (page === 11 ? ' class="scam-radar-subtitle"' : "") + ">" +
    pageSubtitle +
    "</p>" +
    (page === 11
      ? '<div class="scam-radar-header-meta"><span id="scam-radar-last-updated">' + t("scam.lastUpdated") + ' —</span>' +
        '<button type="button" id="scam-radar-page-refresh">' + t("scam.refresh") + "</button></div>"
      : "") +
    '</div><div class="header-actions">' +
    languageSwitcherMarkup() +
    btn(
      icon(light ? 12 : 13),
      "theme",
      "plain header-icon theme-control",
      t("nav.toggleTheme"),
    ) +
    btn(
      icon(7),
      "go7",
      "plain header-icon notification-control " + (alerts().length ? "dot" : ""),
      t("nav.notifications"),
    ) +
    '<div class="account"><button type="button" class="plain user-trigger" data-act="user" aria-expanded="false" aria-haspopup="true">' +
    '<span class="avatar">' +
    esc(initials) +
    '</span><span class="user-meta"><b>' +
    esc(db.name) +
    "</b><small>" + t("dashboard.workspace") + "</small></span>" +
    icon(17) +
    '</button><div id="account-links" class="account-links" role="menu">' +
    btn(icon(9) + t("nav.profile"), "go9", "dropdown-item", t("nav.profile")) +
    btn(icon(11) + t("nav.search"), "search", "dropdown-item", t("nav.search")) +
    btn(icon(1) + t("nav.transactions"), "go1", "dropdown-item", t("nav.transactions")) +
    btn(icon(3) + t("nav.analytics"), "go3", "dropdown-item", t("nav.analytics")) +
    btn(icon(3) + t("nav.cashFlow"), "go10", "dropdown-item", t("nav.cashFlow")) +
    btn(icon(8) + t("nav.settings"), "go8", "dropdown-item", t("nav.settings")) +
    '<button type="button" class="dropdown-item" data-act="logout" aria-label="' + t("nav.logout") + '" style="color:var(--r)">' +
    icon(16) +
    t("nav.logout") + "</button>" +
    "</div></div></div>";
}
$("nav").addEventListener("click", (e) => {
  if (innerWidth <= 1000 && e.target.closest("a"))
    document.body.classList.remove("fold");
});
