function requireDashboardAuth() {
  if (sessionStorage.getItem("finovix_auth") !== "true") {
    window.location.replace("/login");
  }
}
requireDashboardAuth();
window.addEventListener("pageshow", requireDashboardAuth);

const names = {
  tx: "transaction",
  budget: "budget",
  asset: "investment",
  goal: "goal",
  add: "contribution",
  profile: "profile",
  settings: "settings",
  plan: "expected payment",
};
let timer, pendingQuestion = "";
let pendingTransactionSearchQuery = null;
let pendingTransactionHighlight = null;
let statementFlowToken = 0;
let statementImportSession = null;
const onboardingQuestions = [
  {
    id: "q1",
    type: "multi",
    limit: 2,
    title: "onboarding.q1.title",
    hint: "onboarding.q1.hint",
    choices: [
      ["track_spending", "onboarding.q1.trackSpending"],
      ["save_goal", "onboarding.q1.saveGoal"],
      ["cut_subscriptions", "onboarding.q1.cutSubscriptions"],
      ["start_investing", "onboarding.q1.startInvesting"],
      ["stay_safe", "onboarding.q1.staySafe"],
    ],
  },
  {
    id: "q2",
    type: "single",
    title: "onboarding.q2.title",
    choices: [
      ["none", "onboarding.q2.none"],
      ["notebook_excel", "onboarding.q2.notebookExcel"],
      ["another_app", "onboarding.q2.anotherApp"],
      ["bank_app", "onboarding.q2.bankApp"],
    ],
  },
  {
    id: "q3",
    type: "single",
    optional: true,
    title: "onboarding.q3.title",
    hint: "onboarding.q3.hint",
    choices: [
      ["under_25000", "onboarding.q3.under25000"],
      ["range_25_50", "onboarding.q3.range2550"],
      ["range_50_100", "onboarding.q3.range50100"],
      ["over_100000", "onboarding.q3.over100000"],
      ["prefer_not", "onboarding.q3.preferNot"],
    ],
  },
  {
    id: "q4",
    type: "multi",
    limit: 3,
    title: "onboarding.q4.title",
    hint: "onboarding.q4.hint",
    choices: [
      ["food", "onboarding.q4.food"],
      ["shopping", "onboarding.q4.shopping"],
      ["rent_bills", "onboarding.q4.rentBills"],
      ["transport", "onboarding.q4.transport"],
      ["entertainment", "onboarding.q4.entertainment"],
      ["subscriptions", "onboarding.q4.subscriptions"],
    ],
  },
  {
    id: "q5",
    type: "multi",
    title: "onboarding.q5.title",
    choices: [
      ["budget_90", "onboarding.q5.budget90"],
      ["scam_alerts", "onboarding.q5.scamAlerts"],
      ["bill_reminders", "onboarding.q5.billReminders"],
      ["weekly_summary", "onboarding.q5.weeklySummary"],
    ],
  },
];
let onboardingState = null;
let onboardingOverlay = null;

function cleanOnboardingAnswers(value) {
  const answers = {};
  for (const question of onboardingQuestions) {
    const choices = question.choices.map(([id]) => id);
    if (question.type === "multi") {
      const selected = Array.isArray(value?.[question.id])
        ? [...new Set(value[question.id].filter((choice) => choices.includes(choice)))]
            .slice(0, question.limit || choices.length)
        : [];
      if (selected.length) answers[question.id] = selected;
    } else if (choices.includes(value?.[question.id])) {
      answers[question.id] = value[question.id];
    }
  }
  return answers;
}

function onboardingAnswerRows(answers) {
  return onboardingQuestions.map((question) => {
    const value = answers[question.id];
    const selected = question.type === "multi"
      ? Array.isArray(value) ? value : []
      : value ? [value] : [];
    const labels = selected.map((choice) => {
      const option = question.choices.find(([id]) => id === choice);
      return option ? t(option[1]) : "";
    }).filter(Boolean);
    return '<div class="onboarding-summary-row"><b>' + esc(t(question.title)) +
      "</b><span>" + esc(labels.join(", ") || t("onboarding.notAnswered")) +
      "</span></div>";
  }).join("");
}

function renderOnboarding(focusChoice = null) {
  if (!onboardingOverlay || !onboardingState) return;
  const state = onboardingState;
  const step = state.review || state.budgetPrompt
    ? 5
    : state.step + 1;
  let body;
  let controls;
  if (state.budgetPrompt) {
    body = '<h2 id="onboarding-title">' + t("onboarding.budgets.title") +
      "</h2><p>" + t("onboarding.budgets.copy") + "</p>";
    controls = '<div class="onboarding-controls"><button type="button" class="plain" data-act="onboarding-budget-no">' +
      t("onboarding.no") + '</button><button type="button" class="primary" data-act="onboarding-budget-yes">' +
      t("onboarding.yes") + "</button></div>";
  } else if (state.review) {
    body = '<h2 id="onboarding-title">' + t("onboarding.reviewTitle") + "</h2>" +
      '<div class="onboarding-summary">' + onboardingAnswerRows(state.answers) + "</div>";
    controls = '<div class="onboarding-controls"><button type="button" class="plain" data-act="onboarding-back">' +
      t("onboarding.back") + '</button><button type="button" class="primary" data-act="onboarding-finish">' +
      t("onboarding.finish") + "</button></div>";
  } else {
    const question = onboardingQuestions[state.step];
    const selected = state.answers[question.id];
    const canContinue = question.optional ||
      (question.type === "multi" ? Array.isArray(selected) && selected.length > 0 : Boolean(selected));
    body = '<h2 id="onboarding-title">' + t(question.title) + "</h2>" +
      (question.hint ? '<p class="onboarding-hint">' + t(question.hint) + "</p>" : "") +
      '<div class="onboarding-options">' + question.choices.map(([id, label]) => {
        const active = question.type === "multi"
          ? Array.isArray(selected) && selected.includes(id)
          : selected === id;
        return '<button type="button" class="onboarding-option' +
          (active ? " selected" : "") + '" aria-pressed="' + active +
          '" data-onboarding-question="' + question.id +
          '" data-onboarding-choice="' + id + '">' + esc(t(label)) + "</button>";
      }).join("") + "</div>" +
      (state.error ? '<p class="onboarding-error" role="alert">' + t(state.error) + "</p>" : "");
    controls = '<div class="onboarding-controls"><button type="button" class="plain" data-act="onboarding-back"' +
      (state.step === 0 ? " disabled" : "") + ">" + t("onboarding.back") +
      '</button><button type="button" class="primary" data-act="onboarding-next"' +
      (canContinue ? "" : " disabled") + ">" + t("onboarding.next") + "</button></div>";
  }
  onboardingOverlay.innerHTML =
    '<section class="onboarding-card" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">' +
    '<p class="onboarding-welcome">' + t("onboarding.welcome") + "</p>" +
    '<div class="onboarding-progress"><span>' +
    t("onboarding.step", { step }) + '</span><progress max="5" value="' + step +
    '">' + step + "/5</progress></div>" +
    body + controls +
    (state.error && (state.review || state.budgetPrompt)
      ? '<p class="onboarding-error" role="alert">' + t(state.error) + "</p>"
      : "") +
    '<button type="button" class="onboarding-skip" data-act="onboarding-skip">' +
    t("onboarding.skip") + "</button>" +
    '<span id="onboarding-live" class="sr-only" aria-live="polite"></span>' +
    "</section>";
  if (focusChoice) {
    const choice = [...onboardingOverlay.querySelectorAll("[data-onboarding-choice]")]
      .find((button) => button.dataset.onboardingChoice === focusChoice);
    choice?.focus();
  } else {
    onboardingOverlay.querySelector(
      state.budgetPrompt ? '[data-act="onboarding-budget-yes"]' :
        state.review ? '[data-act="onboarding-finish"]' :
          '[data-onboarding-choice]',
    )?.focus();
  }
}

function beginOnboarding(retake = false) {
  onboardingState = {
    answers: retake ? cleanOnboardingAnswers(getOnboardingAnswers()) : {},
    step: 0,
    review: false,
    budgetPrompt: false,
    error: "",
  };
  onboardingOverlay = document.createElement("div");
  onboardingOverlay.className = "onboarding-overlay";
  onboardingOverlay.id = "onboarding-overlay";
  onboardingOverlay.addEventListener("click", (event) => {
    const choice = event.target.closest("[data-onboarding-choice]");
    if (choice) {
      const question = onboardingQuestions.find(
        (item) => item.id === choice.dataset.onboardingQuestion,
      );
      if (!question) return;
      const current = onboardingState.answers[question.id];
      if (question.type === "multi") {
        const selected = Array.isArray(current) ? current.slice() : [];
        const index = selected.indexOf(choice.dataset.onboardingChoice);
        if (index >= 0) selected.splice(index, 1);
        else if (question.limit && selected.length >= question.limit) {
          onboardingState.error = "onboarding.limitReached";
          renderOnboarding(choice.dataset.onboardingChoice);
          return;
        } else selected.push(choice.dataset.onboardingChoice);
        onboardingState.answers[question.id] = selected;
      } else {
        onboardingState.answers[question.id] = choice.dataset.onboardingChoice;
      }
      onboardingState.error = "";
      renderOnboarding(choice.dataset.onboardingChoice);
    }
  });
  onboardingOverlay.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      const live = onboardingOverlay.querySelector("#onboarding-live");
      if (live) live.textContent = t("onboarding.escapeHint");
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...onboardingOverlay.querySelectorAll(
      'button:not(:disabled),[href],input:not(:disabled),[tabindex]:not([tabindex="-1"])',
    )];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  document.body.appendChild(onboardingOverlay);
  renderOnboarding();
}

function maybeBeginOnboarding() {
  const pathname = location.pathname.replace(/\/+$/, "") || "/";
  if (
    page === 0 &&
    pathname === "/dashboard" &&
    localStorage.getItem(onboardingDoneKey) === null &&
    !onboardingState
  ) beginOnboarding();
}

function closeOnboarding() {
  onboardingOverlay?.remove();
  onboardingOverlay = null;
  onboardingState = null;
}

function skipOnboarding() {
  try {
    localStorage.setItem(onboardingDoneKey, "1");
  } catch {
    console.error("Could not save the onboarding completion status.");
    onboardingState.error = "onboarding.saveError";
    renderOnboarding();
    return;
  }
  closeOnboarding();
  render();
}

function createSuggestedBudgets(answers) {
  const incomeByRange = {
    under_25000: 12500,
    range_25_50: 37500,
    range_50_100: 75000,
    over_100000: 125000,
  };
  const income = incomeByRange[answers.q3];
  if (!income) return null;
  const groups = new Map();
  const add = (category, group) => {
    if (!groups.has(category)) groups.set(category, group);
  };
  for (const choice of answers.q4 || []) {
    if (choice === "food") add("Food", "needs");
    if (choice === "shopping") add("Shopping", "wants");
    if (choice === "rent_bills") {
      add("Housing", "needs");
      add("Bills", "needs");
    }
    if (choice === "transport") add("Transport", "needs");
    if (choice === "entertainment" || choice === "subscriptions")
      add("Entertainment", "wants");
  }
  const counts = {
    needs: [...groups.values()].filter((group) => group === "needs").length,
    wants: [...groups.values()].filter((group) => group === "wants").length,
  };
  return [...groups].filter(([category]) =>
    !db.budget.some((budget) => budget.category === category),
  ).map(([category, group]) => ({
    category,
    amount: Math.round(income * (group === "needs" ? 0.5 : 0.3) / counts[group]),
  }));
}

function finishOnboarding() {
  const answers = cleanOnboardingAnswers(onboardingState.answers);
  const alerts = new Set(answers.q5 || []);
  const notificationPreferences = {
    budgetAlerts: alerts.has("budget_90"),
    scamAlerts: alerts.has("scam_alerts"),
    billReminders: alerts.has("bill_reminders"),
    weeklySummary: alerts.has("weekly_summary"),
  };
  try {
    saveNotificationPreferences(notificationPreferences);
    localStorage.setItem(onboardingAnswersKey, JSON.stringify(answers));
    localStorage.setItem(onboardingDoneKey, "1");
  } catch {
    console.error("Could not save the onboarding survey on this device.");
    onboardingState.error = "onboarding.saveError";
    renderOnboarding();
    return;
  }
  onboardingState.answers = answers;
  if (answers.q4?.length) {
    onboardingState.review = false;
    onboardingState.budgetPrompt = true;
    onboardingState.error = "";
    renderOnboarding();
    return;
  }
  closeOnboarding();
  render();
}

function retakeOnboarding() {
  try {
    localStorage.removeItem(onboardingDoneKey);
    beginOnboarding(true);
  } catch {
    console.error("Could not start the onboarding survey.");
    toast(t("onboarding.saveError"));
  }
}

function finishBudgetPrompt(accept) {
  const answers = onboardingState.answers;
  if (!accept) {
    closeOnboarding();
    render();
    return;
  }
  const budgets = createSuggestedBudgets(answers);
  closeOnboarding();
  if (budgets === null) {
    navigateToPage(2);
    setTimeout(() => edit("budget"), 0);
    return;
  }
  if (!budgets.length) {
    navigateToPage(2);
    toast(t("onboarding.budgetsExisting"));
    return;
  }
  change((data) => data.budget.push(...budgets),
    t("onboarding.budgetsCreated", { count: budgets.length }));
  navigateToPage(2);
}

function moveOnboarding(direction) {
  if (!onboardingState) return;
  onboardingState.error = "";
  if (direction < 0) {
    if (onboardingState.review) onboardingState.review = false;
    else if (onboardingState.step > 0) onboardingState.step--;
  } else if (onboardingState.step < onboardingQuestions.length - 1) {
    onboardingState.step++;
  } else {
    onboardingState.review = true;
  }
  renderOnboarding();
}

function toast(t) {
  $("#toast").textContent = t;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").textContent = ""), 3200);
}
function render() {
  plots.forEach((p) => p.destroy());
  plots = [];
  shell();
  let kind = page === forecastPage
    ? "plan"
    : ["tx", "tx", "budget", null, null, "goal", "asset"][page];
  const pageAction = page !== 0 && kind && (kind !== "budget" || db.budget.length < cats.length)
    ? '<div class="page-toolbar">' +
      btn(icon(14) + "Add " + names[kind], kind, "primary") +
      "</div>"
    : "";
  $("#view").innerHTML =
    pageAction +
    [
      dashboard,
      transactions,
      budgetCard,
      analytics,
      copilot,
      goals,
      investments,
      alertCard,
      settings,
      profile,
      forecastView,
      scamRadarPage,
    ][page]();
  draw();
  if (page === 0 && typeof mountDashboardStockCard === "function") {
    mountDashboardStockCard();
  }
  if (page === 11 && typeof mountScamRadar === "function") {
    mountScamRadar();
  }
  if (page === 6 && typeof initStockGraph === "function") {
    initStockGraph();
  }
  if (page === 4 && pendingQuestion) {
    const question = pendingQuestion;
    pendingQuestion = "";
    setTimeout(() => ask(question, true), 0);
  }
  maybeBeginOnboarding();
}
function settings() {
  const savedAnswers = getOnboardingAnswers();
  const answers = cleanOnboardingAnswers(savedAnswers);
  const notificationPreferences = getNotificationPreferences();
  const notificationOptions = [
    ["budgetAlerts", "onboarding.q5.budget90"],
    ["scamAlerts", "onboarding.q5.scamAlerts"],
    ["billReminders", "onboarding.q5.billReminders"],
    ["weeklySummary", "onboarding.q5.weeklySummary"],
  ];
  return (
    card(
      t("settings.preferences"),
      line(t("settings.theme") + " · " + t("settings.theme." + db.theme.toLowerCase()), btn(t("settings.change"), "theme")) +
        line(t("settings.currency") + " · " + db.currency, btn(t("settings.change"), "settings")) +
        "<p>" + t("settings.currencyNote") + "</p>",
    ) +
    card(
        t("onboarding.preferences"),
        savedAnswers
          ? '<div class="onboarding-summary">' + onboardingAnswerRows(answers) + "</div>"
          : "<p>" + t("onboarding.noSavedAnswers") + "</p>",
        btn(t("onboarding.retake"), "onboarding-retake", "link"),
    ) +
    card(
        t("onboarding.notifications"),
        '<div class="onboarding-notification-settings">' +
          notificationOptions.map(([name, label]) =>
            '<label class="onboarding-toggle"><span>' + t(label) + "</span>" +
            '<input type="checkbox" data-notification-pref="' + name + '"' +
            (notificationPreferences[name] ? " checked" : "") + "></label>",
          ).join("") + "</div>",
    ) +
    card(
      t("settings.browserStorage"),
      "<p>" + t("settings.storageNote") + '</p><br><div class="actions">' +
        btn(t("settings.export"), "backup") +
        btn(t("settings.import"), "restore") +
        btn(t("settings.resetDemo"), "reset") +
        btn(t("settings.startEmpty"), "empty", "bad") +
        "</div>",
    ) +
    card(
      t("settings.install"),
      "<p>" + t("settings.installHelp") + '</p>' +
        '<p id="finovix-offline-ready">' + t("settings.offlineReady") + "</p>" +
        '<button type="button" class="primary" id="install-finovix">' + t("settings.installButton") + "</button>",
    )
  );
}
function profile() {
  return card(
    '<span class="user-content">' + esc(db.name) + "</span>",
    "<p>" + t("profile.tagline") + "</p><br>" +
      btn(t("profile.edit"), "profile", "primary"),
  );
}
function change(fn, successMessage = "Changes saved") {
  let d = structuredClone(db);
  fn(d);
  save(d);
  modal.close();
  messages = [];
  copilotHistory = [];
  netflixBilling = null;
  spendingFollowUp = null;
  scenario = null;
  render();
  toast(successMessage);
}
function transactionSources(data) {
  if (!Array.isArray(data.txSources)) data.txSources = [];
  data.txSources.length = Math.min(data.txSources.length, data.tx.length);
  while (data.txSources.length < data.tx.length) data.txSources.push(null);
  return data.txSources;
}
function isImportedTransaction(index) {
  return ["csv", "pdf"].includes(db.txSources?.[index]);
}
function confirmAction(title, fn, afterConfirm = () => {}) {
  popup(
    title,
    "<p>This will replace or remove stored records.</p><br>" +
      btn("Confirm", "confirm", "primary"),
  );
  $("[data-act=confirm]").onclick = () => {
    change(fn);
    afterConfirm();
  };
}
function edit(k, i) {
  let d = db[k]?.[i] || {},
    existing = i !== undefined && k !== "add",
    fields = "";
  function field(key, label, value = "", type = "text", min = 0.01) {
    fields +=
      "<label>" +
      label +
      (Array.isArray(type)
        ? '<select name="' + key + '">' + options(type, value) + "</select>"
        : '<input required name="' +
          key +
          '" type="' +
          type +
          '" value="' +
          esc(value) +
          '" ' +
          (type === "number"
            ? 'step=".01" min="' + min + '" max="1000000000000"'
            : type === "date"
              ? (k === "plan" ? 'min="' : 'max="') + today + '"'
              : 'maxlength="90" pattern=".*\\S.*"') +
          ">") +
      "</label>";
  }
  if (k === "profile") field("name", "Full name", db.name);
  else if (k === "settings")
    field("currency", "Display currency", db.currency, currencies);
  else {
    if (!["budget", "add"].includes(k)) field("title", "Name", d.title);
    field(
      "amount",
      k === "goal" ? "Target" : k === "asset" ? "Invested" : "Amount",
      d.amount,
      "number",
    );
    if (k === "tx") field("type", "Type", d.type, ["Expense", "Income"]);
    if (k === "plan") {
      field("type", "Type", d.type, ["Expense", "Income"]);
      field("date", "Expected date", d.date || today, "date");
    }
    if (k === "budget")
      field(
        "category",
        "Category",
        d.category,
        cats.filter(
          (c) => !db.budget.some((x, j) => j !== i && x.category === c),
        ),
      );
    if (k === "tx" || k === "asset") {
      field(
        "category",
        "Category",
        d.category,
        k === "asset"
          ? "text"
          : [
              ...new Set(
                [...cats, "Salary", "Freelance", "Interest", d.category].filter(
                  Boolean,
                ),
              ),
            ],
      );
      field("date", "Date", d.date || today, "date");
    }
    if (k === "tx")
      fields +=
        '<label>Monthly payment reminder<input name="repeat" type="checkbox" ' +
        (d.repeat ? "checked" : "") +
        "></label>";
    if (k === "asset") field("value", "Estimated value", d.value, "number", 0);
    if (k === "goal") {
      field("saved", "Saved", d.saved || 0, "number", 0);
      field("pace", "Planned monthly contribution", d.pace, "number");
    }
  }
  popup(
    (existing || ["profile", "settings"].includes(k) ? "Edit " : "Add ") +
      names[k],
    '<form id="editor">' +
      fields +
      '<p class="bad" role="alert"></p><div class="row"><button class="primary">Save</button>' +
      (existing ? btn("Delete", "remove", "bad") : "") +
      "</div></form>",
  );
  let form = $("#editor");
  if (k === "tx") {
    let update = () => {
      let income = form.elements.type.value === "Income",
        cat = form.elements.category;
      cat.innerHTML = options(
        income
          ? [
              ...new Set(
                [
                  "Salary",
                  "Freelance",
                  "Interest",
                  "Others",
                  d.category,
                ].filter(Boolean),
              ),
            ]
          : cats,
        d.category,
      );
      form.elements.repeat.disabled = income;
    };
    form.elements.type.onchange = update;
    update();
  }
  if (existing)
    $("[data-act=remove]").onclick = () =>
      confirmAction("Delete " + names[k] + "?", (data) => {
        data[k].splice(i, 1);
        if (k === "tx" && Array.isArray(data.txSources))
          data.txSources.splice(i, 1);
      });
  form.onsubmit = (e) => {
    e.preventDefault();
    let obj = Object.fromEntries(
      [...form.elements]
        .filter((x) => x.name)
        .map((x) => [
          x.name,
          x.type === "number"
            ? x.valueAsNumber
            : x.type === "checkbox"
              ? x.checked && !x.disabled
              : x.value.trim(),
        ]),
    );
    try {
      change((data) => {
        if (k === "add") {
          let g = data.goal[i];
          g.saved = +(g.saved + obj.amount).toFixed(2);
        } else if (["profile", "settings"].includes(k))
          Object.assign(data, obj);
        else if (k === "tx") {
          const sources = transactionSources(data);
          data.tx[i ?? data.tx.length] = obj;
          if (i === undefined) sources.push(null);
        } else {
          if (k === "goal") obj.prior = d.prior ?? obj.saved;
          data[k][i ?? data[k].length] = obj;
        }
      });
    } catch (err) {
      form.querySelector("p").textContent = err.message;
    }
  };
}
function upload(csv) {
  popup(
    csv ? "Append CSV" : "Replace with JSON backup",
    "<p>" +
      (csv
        ? "Columns in order · " + columns.join(",")
        : "Existing data will be replaced.") +
      '</p><label>Choose file<input id="file" type="file" accept="' +
      (csv ? ".csv" : ".json") +
      '"></label><p id="error" role="alert"></p>',
  );
  $("#file").onchange = async (e) => {
    try {
      let raw = await e.target.files[0].text();
      const importedRows = csv ? parseCSV(raw) : [];
      const currentSources = Array.isArray(db.txSources)
        ? [...db.txSources]
        : [];
      currentSources.length = Math.min(currentSources.length, db.tx.length);
      while (currentSources.length < db.tx.length) currentSources.push(null);
      let next = csv
        ? {
            ...db,
            tx: db.tx.concat(importedRows),
            txSources: currentSources.concat(importedRows.map(() => "csv")),
          }
        : JSON.parse(raw);
      if (!valid(next)) throw Error("Invalid records");
      confirmAction(
        "Import " + next.tx.length + " total transactions?",
        (data) => {
          Object.assign(data, { plan: [] }, next);
          if (!csv && !Array.isArray(next.txSources)) delete data.txSources;
        },
      );
    } catch (err) {
      $("#error").textContent = err.message || "Could not read this CSV file.";
    }
  };
}

modal.addEventListener("cancel", (event) => {
  if (!modal.classList.contains("statement-dialog")) return;
  event.preventDefault();
  cancelStatementImport();
});
modal.addEventListener("close", () =>
  modal.classList.remove("statement-dialog", "global-search-dialog"),
);

function statementPopup(title, body) {
  modal.classList.add("statement-dialog");
  popup(title, body);
}

function clearStatementImport() {
  const task = statementImportSession?.loadingTask;
  if (statementImportSession) {
    statementImportSession.extractedText = "";
    statementImportSession.maskedText = "";
    statementImportSession.transactions.length = 0;
  }
  statementImportSession = null;
  statementFlowToken++;
  if (task) void task.destroy().catch(() => {});
}

function cancelStatementImport() {
  clearStatementImport();
  if (modal.open) modal.close();
}

function openStatementImport() {
  const token = ++statementFlowToken;
  statementImportSession = {
    token,
    extractedText: "",
    maskedText: "",
    transactions: [],
    result: null,
    openingBalance: 0,
    format: "Generic",
    aiMessage: "",
    aiParsed: false,
    loadingTask: null,
  };
  statementPopup(
    t("pdf.upload"),
    "<p>" + t("pdf.uploadHelp") + "</p>" +
      '<label>' + t("pdf.choose") + '<input id="statement-file" type="file" accept=".pdf,application/pdf"></label>' +
      '<p id="statement-upload-error" class="statement-error" role="alert"></p>' +
      '<div class="row"><button type="button" class="plain" data-act="pdf-cancel">' + t("common.cancel") + "</button></div>",
  );
  $("#statement-file").onchange = (event) => {
    const file = event.target.files?.[0];
    if (file) void parsePdfStatement(file, token);
  };
}

function statementStatus(title, message, token, withCancel = true) {
  if (token !== statementFlowToken) return;
  statementPopup(
    title,
    '<p id="statement-loading-status" role="status">' + esc(message) + "</p>" +
      (withCancel
        ? '<div class="row"><button type="button" class="plain" data-act="pdf-cancel">' + t("common.cancel") + "</button></div>"
        : ""),
  );
}

function requestStatementPassword(reason, token) {
  return new Promise((resolve, reject) => {
    statementPopup(
      t("pdf.passwordTitle"),
      "<p>" + t("pdf.passwordHelp") + "</p>" +
        '<form id="statement-password-form">' +
        '<label>' + t("pdf.password") + '<input id="statement-password" type="password" autocomplete="off"></label>' +
        '<p id="statement-password-error" class="statement-error" role="alert">' +
        (reason === 2 ? t("pdf.wrongPassword") : "") +
        '</p><div class="row"><button type="submit" class="primary">' + t("pdf.unlock") + "</button>" +
        '<button type="button" class="plain" data-act="pdf-cancel">' + t("common.cancel") + "</button></div></form>",
    );
    const form = $("#statement-password-form");
    const input = $("#statement-password");
    let settled = false;
    const onClose = () => {
      input.value = "";
      if (!settled) reject(new DOMException("Import canceled", "AbortError"));
    };
    modal.addEventListener("close", onClose, { once: true });
    form.onsubmit = (event) => {
      event.preventDefault();
      let password = input.value;
      input.value = "";
      settled = true;
      modal.removeEventListener("close", onClose);
      modal.close();
      if (token !== statementFlowToken) {
        password = "";
        reject(new DOMException("Import canceled", "AbortError"));
        return;
      }
      resolve(password);
      password = "";
    };
  });
}

async function extractStatementPdf(file, token) {
  const pdfjs = await import("/dashboard/vendor/pdfjs/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/dashboard/vendor/pdfjs/pdf.worker.mjs";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({
    data: bytes.slice(),
    isEvalSupported: false,
    useSystemFonts: true,
    cMapUrl: "/dashboard/vendor/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/dashboard/vendor/pdfjs/standard_fonts/",
  });
  if (statementImportSession?.token === token) statementImportSession.loadingTask = task;
  task.onPassword = (updatePassword, reason) => {
    requestStatementPassword(reason, token).then((password) => {
      if (token !== statementFlowToken) {
        password = "";
        void task.destroy().catch(() => {});
        return;
      }
      updatePassword(password);
      password = "";
    }).catch(() => task.destroy());
  };

  let documentProxy;
  const pages = [];
  const textParts = [];
  try {
    documentProxy = await task.promise;
    for (let pageNumber = 1; pageNumber <= documentProxy.numPages; pageNumber++) {
      if (token !== statementFlowToken) throw new DOMException("Import canceled", "AbortError");
      const page = await documentProxy.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items = content.items.flatMap((item) => {
        if (typeof item.str !== "string" || !item.str.trim()) return [];
        const transform = pdfjs.Util.transform(viewport.transform, item.transform);
        return [{
          str: item.str,
          x: transform[4],
          y: transform[5],
          width: Number(item.width) || 0,
        }];
      });
      const textRows = [];
      for (const item of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
        let row = textRows.at(-1);
        if (!row || Math.abs(row.y - item.y) > 3) {
          row = { y: item.y, parts: [] };
          textRows.push(row);
        }
        row.parts.push(item.str);
      }
      textParts.push(textRows.map((row) => row.parts.join(" ")).join("\n"));
      pages.push({ height: viewport.height, items });
      const progress = $("#statement-loading-status");
      if (progress && token === statementFlowToken)
        progress.textContent = `Reading page ${pageNumber} of ${documentProxy.numPages}…`;
      await page.cleanup();
    }
    return { pages, text: textParts.join("\n") };
  } finally {
    if (documentProxy) await documentProxy.cleanup();
    if (statementImportSession?.token === token)
      statementImportSession.loadingTask = null;
    await task.destroy().catch(() => {});
    if (bytes.byteLength) bytes.fill(0);
    textParts.fill("");
  }
}

async function parsePdfStatement(file, token) {
  if (!/\.pdf$/i.test(file.name)) {
    $("#statement-upload-error").textContent = t("pdf.chooseError");
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    $("#statement-upload-error").textContent = t("pdf.sizeError");
    return;
  }
  statementStatus(t("pdf.reading"), t("pdf.loading"), token);
  try {
    const parser = await import("/dashboard/parser/statementParser.js");
    const extracted = await extractStatementPdf(file, token);
    if (token !== statementFlowToken || !statementImportSession) return;
    if (!extracted.text.trim()) {
      extracted.pages.length = 0;
      statementImportSession.extractedText = "";
      showStatementMessage(t("pdf.scanned"));
      return;
    }
    const result = parser.parseStatementText(extracted.pages);
    extracted.pages.length = 0;
    statementImportSession.extractedText = extracted.text;
    statementImportSession.result = result;
    statementImportSession.openingBalance = Number.isFinite(result.openingBalance)
      ? result.openingBalance
      : 0;
    statementImportSession.transactions = result.transactions;
    statementImportSession.format = result.format;
    showStatementPreview();
  } catch (error) {
    if (token !== statementFlowToken) return;
    if (error?.name === "AbortError") return;
    showStatementMessage(t("pdf.corrupt"));
  }
}

function showStatementMessage(message) {
  if (!statementImportSession) return;
  statementPopup(
    t("pdf.title"),
    '<p class="statement-error" role="alert">' + esc(message) + "</p>" +
      '<div class="row"><button type="button" class="plain" data-act="pdf-cancel">' + t("common.close") + "</button></div>",
  );
}

function statementDuplicateFlags(rows) {
  const keyFor = (row) =>
    `${row.date}|${Number(row.amount).toFixed(2)}|${row.title.trim().toLowerCase().replace(/\s+/g, " ")}`;
  const seen = new Set(db.tx.map(keyFor));
  return rows.map((row) => {
    const key = keyFor(row);
    const duplicate = seen.has(key);
    seen.add(key);
    return duplicate;
  });
}

function statementTotals(rows, duplicateFlags) {
  const selected = [...modal.querySelectorAll("[data-statement-select]:checked")]
    .map((checkbox) => Number(checkbox.dataset.statementSelect))
    .filter((index) => !duplicateFlags[index])
    .map((index) => rows[index]);
  const debits = selected
    .filter((row) => row.type === "Expense")
    .reduce((sum, row) => sum + row.amount, 0);
  const credits = selected
    .filter((row) => row.type === "Income")
    .reduce((sum, row) => sum + row.amount, 0);
  const totals = $("#statement-totals");
  if (totals) totals.textContent = t("pdf.totals", {
    count: selected.length,
    debits: money(debits),
    credits: money(credits),
  });
}

function statementHasBalanceMismatch(session) {
  const result = session.result || {};
  const opening = $("#statement-opening-balance")?.valueAsNumber ?? session.openingBalance;
  const closing = result.closingBalance;
  const credits = session.transactions
    .filter((row) => row.type === "Income")
    .reduce((sum, row) => sum + row.amount, 0);
  const debits = session.transactions
    .filter((row) => row.type === "Expense")
    .reduce((sum, row) => sum + row.amount, 0);
  if (Number.isFinite(result.totalWithdrawals) &&
      Math.abs(result.totalWithdrawals - debits) > 0.02) return true;
  if (Number.isFinite(result.totalDeposits) &&
      Math.abs(result.totalDeposits - credits) > 0.02) return true;
  return Number.isFinite(opening) && Number.isFinite(closing) &&
    Math.abs(opening + credits - debits - closing) > 0.02;
}

function updateStatementBalanceWarning() {
  const warning = $("#statement-balance-warning");
  if (warning && statementImportSession) {
    warning.hidden = !statementHasBalanceMismatch(statementImportSession);
  }
}

function showStatementPreview() {
  const session = statementImportSession;
  if (!session) return;
  const rows = session.transactions;
  const duplicateFlags = statementDuplicateFlags(rows);
  const duplicateCount = duplicateFlags.filter(Boolean).length;
  const categories = [...new Set([...cats, "Salary", "Freelance", "Interest"])];
  const tableRows = rows.map((row, index) =>
    '<tr class="' + (duplicateFlags[index] ? "statement-duplicate" : "") + '">' +
      '<td><input type="checkbox" data-statement-select="' + index + '" ' +
      (duplicateFlags[index] ? "disabled" : "checked") + ' aria-label="' +
      t("pdf.importTransaction", { index: index + 1 }) + '"></td>' +
      "<td>" + esc(formatSearchDate(row.date)) + "</td>" +
      '<td class="statement-description">' + esc(row.title) +
      (duplicateFlags[index] ? '<small>' + t("pdf.alreadyImported") + "</small>" : "") + "</td>" +
      "<td>" + esc(money(row.amount)) + "</td>" +
      "<td>" + esc(row.type) + "</td>" +
      '<td><select data-statement-category="' + index + '" aria-label="' +
      t("transactions.categoryFor") + " " + (index + 1) + '">' +
      categories.map((category) => '<option value="' + esc(category) + '"' +
        (row.category === category ? " selected" : "") + ">" + esc(category) + "</option>").join("") +
      "</select></td></tr>",
  ).join("");
  const aiAvailable = rows.length < 3 &&
    typeof includeFinovixSummary !== "undefined" && includeFinovixSummary &&
    !session.aiParsed;
  const openingBalance = Number.isFinite(session.openingBalance)
    ? session.openingBalance
    : Number.isFinite(session.result?.openingBalance) ? session.result.openingBalance : 0;
  const empty = rows.length ? "" : '<p class="statement-empty">' + t("pdf.noTransactions") + "</p>";
  const aiError = session.aiMessage
    ? '<p class="statement-error" role="alert">' + esc(session.aiMessage) + "</p>"
    : "";
  statementPopup(
    t("pdf.preview"),
    '<p class="statement-format">' + t("pdf.detectedFormat") + ': <strong>' + esc(session.format) + "</strong></p>" +
      '<label>Opening balance<input id="statement-opening-balance" type="number" step=".01" value="' +
      esc(openingBalance) + '" required></label>' +
      '<p id="statement-totals" class="statement-totals"></p>' +
      '<p id="statement-balance-warning" class="statement-warning" role="alert" hidden>' +
      t("pdf.totalsWarning") + "</p>" +
      aiError +
      (empty ? empty : "") +
      '<div class="statement-table-wrap"><table class="statement-table"><thead><tr>' +
      '<th><span class="sr-only">' + t("pdf.import") + "</span></th><th>" + t("pdf.date") + "</th><th>" +
      t("pdf.description") + "</th><th>" + t("pdf.amount") + "</th><th>" + t("pdf.type") +
      "</th><th>" + t("pdf.category") + "</th>" +
      "</tr></thead><tbody>" + tableRows + "</tbody></table></div>" +
      (duplicateCount
        ? '<p class="statement-muted">' + t("pdf.duplicates", { count: duplicateCount }) + "</p>"
        : "") +
      (aiAvailable
        ? '<div class="statement-ai-area"><p>' + t("pdf.fewerRows") + "</p>" +
          '<button type="button" data-act="pdf-ai">' + t("pdf.tryAI") + "</button></div>"
        : "") +
      '<p id="statement-import-error" class="statement-error" role="alert"></p>' +
      '<div class="row statement-actions"><button type="button" class="primary" data-act="pdf-import" ' +
      (rows.length ? "" : "disabled") + ">" + t("pdf.import") + "</button>" +
      '<button type="button" class="plain" data-act="pdf-cancel">' + t("common.cancel") + "</button></div>",
  );
  statementTotals(rows, duplicateFlags);
  updateStatementBalanceWarning();
  $("#statement-opening-balance").addEventListener("input", updateStatementBalanceWarning);
  modal.querySelectorAll("[data-statement-select]").forEach((checkbox) => {
    checkbox.addEventListener("change", () => {
      statementTotals(rows, duplicateFlags);
      updateStatementBalanceWarning();
    });
  });
}

function collectStatementSelection() {
  const session = statementImportSession;
  if (!session) return [];
  return [...modal.querySelectorAll("[data-statement-select]:checked")]
    .map((checkbox) => {
      const index = Number(checkbox.dataset.statementSelect);
      const row = session.transactions[index];
      const category = modal.querySelector(`[data-statement-category="${index}"]`)?.value;
      return { ...row, category: category || row.category };
    });
}

function importStatementRows() {
  const session = statementImportSession;
  if (!session) return;
  const selected = collectStatementSelection();
  const skipped = statementDuplicateFlags(session.transactions).filter(Boolean).length;
  if (!selected.length) {
    $("#statement-import-error").textContent = skipped
    ? t("pdf.noNew", { count: skipped })
    : t("pdf.noSelection");
    return;
  }
  const flags = statementDuplicateFlags(selected);
  const rows = selected.filter((_, index) => !flags[index]);
  if (!rows.length) {
    $("#statement-import-error").textContent =
      t("pdf.noNew", { count: skipped });
    return;
  }
  const openingBalance = $("#statement-opening-balance")?.valueAsNumber;
  if (!Number.isFinite(openingBalance)) {
    $("#statement-import-error").textContent = "Enter a valid opening balance.";
    return;
  }
  try {
    change(
      (data) => {
        const sources = transactionSources(data);
        data.openingBalance = openingBalance;
        data.tx.push(...rows);
        sources.push(...rows.map(() => "pdf"));
      },
      t("pdf.importedCount", { count: rows.length, skipped }),
    );
    clearStatementImport();
  } catch (error) {
    $("#statement-import-error").textContent = error.message || "Could not import these transactions.";
  }
}

function maskStatementText(text) {
  return String(text)
    .replace(/\b((?:account|a\/c|acct)\s*(?:no|number|#)?\s*[:#-]?\s*)[\dXx*][\dXx* -]{5,}\b/gi, "$1__accountnumbermasked__")
    .replace(/\b(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, "__phonenumbermasked__")
    .replace(/\b(?:\d[ -]?){8,18}\b/g, "__numbermasked__")
    .replace(/\b((?:customer name|customer|account holder|holder|name)\s*[:=-]\s*)[^\n\r,|]{2,}/gi, "$1__namemasked__")
    .replace(/\b(?:Mr|Mrs|Ms|Shri|Smt)\.?\s+[\p{L}][\p{L}'-]+(?:\s+[\p{L}][\p{L}'-]+){0,2}\b/giu, "__namemasked__")
    .replace(/\b[A-Z][A-Z]{2,}\s+[A-Z][A-Z]{2,}(?:\s+[A-Z][A-Z]{2,}){0,2}\b/g, "__namemasked__")
    .replace(/\b[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})+\b/g, "__namemasked__")
    .replaceAll("__namemasked__", "[NAME MASKED]")
    .replaceAll("__accountnumbermasked__", "[ACCOUNT NUMBER MASKED]")
    .replaceAll("__phonenumbermasked__", "[PHONE NUMBER MASKED]")
    .replaceAll("__numbermasked__", "[NUMBER MASKED]");
}

function confirmStatementAi() {
  const session = statementImportSession;
  if (!session || !includeFinovixSummary) return;
  session.maskedText = maskStatementText(session.extractedText);
  statementPopup(
    t("pdf.aiNoticeTitle"),
    "<p>" + t("pdf.aiNotice") + "</p>" +
      '<div class="row"><button type="button" class="primary" data-act="pdf-ai-confirm">' + t("pdf.sendMasked") + "</button>" +
      '<button type="button" class="plain" data-act="pdf-ai-back">' + t("common.cancel") + "</button></div>",
  );
}

async function sendStatementTextToGemini() {
  const session = statementImportSession;
  if (!session || !includeFinovixSummary || !session.maskedText) return;
  let maskedText = session.maskedText;
  session.maskedText = "";
  const token = session.token;
  statementStatus(t("pdf.aiRunning"), t("pdf.aiSending"), token);
  try {
    const response = await fetch("/api/statement/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: maskedText }),
      signal: AbortSignal.timeout(25000),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || t("pdf.aiUnavailable"));
    if (token !== statementFlowToken || !statementImportSession) return;
    const rows = Array.isArray(body.transactions) ? body.transactions : [];
    const validRows = rows.flatMap((row) => {
      const title = typeof row?.description === "string" ? row.description.trim() : "";
      const category = categoriesForStatement(row?.category);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(row?.date) ||
          !Number.isFinite(row.amount) || row.amount < 0.01 ||
          !["Income", "Expense"].includes(row.type) ||
          !title || title.length > 90) return [];
      return [{
        title,
        category,
        amount: Math.round(row.amount * 100) / 100,
        date: row.date,
        type: row.type,
        repeat: false,
      }];
    });
    session.extractedText = "";
    session.aiParsed = true;
    if (validRows.length) {
      session.transactions = validRows;
      session.aiMessage = "";
    } else {
      session.aiMessage = t("pdf.aiNoRows");
    }
    showStatementPreview();
  } catch (error) {
    if (token === statementFlowToken && statementImportSession) {
      session.aiMessage = error.message || t("pdf.aiUnavailable");
      showStatementPreview();
    }
  } finally {
    maskedText = "";
  }
}

function categoriesForStatement(category) {
  const allowed = new Set([...cats, "Salary", "Freelance", "Interest"]);
  return allowed.has(category) ? category : "Others";
}
function openTransactionSearchResult(index, query) {
  pendingTransactionSearchQuery = query;
  pendingTransactionHighlight = index;
  modal.close();
  navigateToPage(1);
  const row = document.querySelector(`[data-transaction-row="${index}"]`);
  if (row) {
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: "center", behavior: "smooth" });
    setTimeout(() => row.classList.remove("search-highlight"), 2600);
  }
  pendingTransactionHighlight = null;
}
function openAllTransactionSearchResults(query) {
  pendingTransactionSearchQuery = query;
  modal.close();
  navigateToPage(1);
}
function search() {
  const pageOrder = [0, 1, 2, 3, 4, 5, 6, 11, 7, 8, 9, 10];
  modal.classList.add("global-search-dialog");
  popup(
    t("search.title"),
    '<label>' + t("search.label") + '<input id="query" type="search" autocomplete="off" autofocus></label>' +
      '<div id="results" class="global-search-results" role="listbox" aria-label="' + t("search.results") + '"></div>',
  );
  const input = $("#query");
  const results = $("#results");
  const renderResults = () => {
    const query = input.value.trim();
    const pageMatches = pageOrder.filter((index) =>
      t(pageLabelKeys[index]).toLowerCase().includes(query.toLowerCase()),
    );
    const transactionMatches = query
      ? db.tx
          .map((transaction, index) => ({ transaction, index }))
          .filter(({ transaction }) => transactionMatchesQuery(transaction, query))
          .sort((a, b) =>
            b.transaction.date.localeCompare(a.transaction.date) ||
            b.index - a.index,
          )
      : [];
    const pageResults = pageMatches.length
      ? '<section><h3>' + t("search.pages") + "</h3>" +
        pageMatches
          .map((index) =>
            '<button type="button" class="search-page-result" role="option" data-search-result data-act="go' +
            index + '">' + esc(t(pageLabelKeys[index])) + "</button>",
          )
          .join("") +
        "</section>"
      : "";
    const shownTransactions = transactionMatches.slice(0, 5);
    const transactionResults = shownTransactions.length
      ? '<section><h3>' + t("search.transactions") + "</h3>" +
        shownTransactions
          .map(({ transaction, index }) => {
            const income = transaction.type === "Income";
            return '<button type="button" class="search-transaction-result' +
              (income ? " positive" : "") +
              '" role="option" data-search-result data-act="search-tx:' +
              index + '"><span class="search-transaction-title">' +
              esc(transaction.title) + '</span><span class="search-transaction-meta">' +
              esc(transaction.category) + " · " +
              (income
                ? '<span class="search-transaction-credit">+' +
                  esc(formatSearchAmount(transaction.amount)) + "</span>"
                : esc(formatSearchAmount(transaction.amount))) + " · " +
              esc(formatSearchDate(transaction.date)) + "</span></button>";
          })
          .join("") +
        (transactionMatches.length > 5
          ? '<button type="button" class="search-all-transactions" role="option" data-search-result data-act="search-all-transactions">' + t("search.seeAll") + "</button>"
          : "") +
        "</section>"
      : "";
    results.innerHTML = query
      ? pageResults + transactionResults ||
        '<p class="search-no-results">' + t("search.noResults", { query: esc(query) }) + "</p>"
      : pageResults;
  };
  const focusResult = (direction) => {
    const items = [...results.querySelectorAll("[data-search-result]")];
    if (!items.length) return;
    const activeIndex = items.indexOf(document.activeElement);
    const nextIndex = activeIndex < 0
      ? direction > 0 ? 0 : items.length - 1
      : (activeIndex + direction + items.length) % items.length;
    items[nextIndex].focus();
  };
  input.addEventListener("input", renderResults);
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      focusResult(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter") {
      const firstResult = results.querySelector("[data-search-result]");
      if (firstResult) {
        event.preventDefault();
        firstResult.click();
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      modal.close();
    }
  });
  results.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      focusResult(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      modal.close();
    }
  });
  renderResults();
}
async function ask(question, useGemini = false) {
  const q = question.trim();
  if (!q) return;
  const history = messages;
  const turn = history.length;
  const chat = $("#chat");
  const bubble = '<div class="bubble">' + esc(q) + "</div>";
  const pending = '<p class="typing" data-turn="' + turn + '">Analysing…</p>';
  history.push(bubble + pending);
  chat.insertAdjacentHTML("beforeend", history[turn]);
  chat.lastElementChild.scrollIntoView({ block: "nearest" });

  let response;
  const conversation = copilotHistory;
  const currentTurn = { question: q };
  try {
    const localReply = personalSpendingReply(q) || (useGemini ? netflixAffordabilityReply(q) : null);
    const marketReply = useGemini && !localReply ? marketQuoteReply(q) : null;
    if (localReply) {
      response = '<p class="reply-copy">' + esc(localReply) + "</p>";
    } else if (marketReply) {
      response = marketReply;
    } else if (useGemini) {
      const priorTurns = conversation.slice();
      conversation.push(currentTurn);
      currentTurn.reply = await requestCopilotAnswer(q, priorTurns);
      response = '<p class="reply-copy">' + esc(currentTurn.reply) + "</p>";
    } else {
      response = answer(q);
    }
  } catch (error) {
    const language = detectCopilotLanguage(q);
    if (navigator.onLine === false) {
      response = language === "hi" ? "आप ऑफ़लाइन हैं। आपके FINOVIX रिकॉर्ड उपलब्ध हैं। Gemini से पूछने के लिए इंटरनेट से कनेक्ट करें।"
        : language === "hinglish" ? "Aap offline hain. FINOVIX records available hain. Gemini se poochhne ke liye connect karein."
        : "You’re offline. Your FINOVIX records are still available. Reconnect to ask Gemini.";
    } else if (error.message === "gemini_not_configured") {
      response = language === "hi" ? "Gemini अभी सेट अप नहीं है। सर्वर की .env फ़ाइल में GEMINI_API_KEY जोड़ें और सर्वर फिर से शुरू करें।"
        : language === "hinglish" ? "Gemini abhi setup nahi hai. Server ki .env file mein GEMINI_API_KEY add karo aur server restart karo."
        : "Gemini isn’t configured yet. Set GEMINI_API_KEY in the server’s .env file and restart FINOVIX.";
    } else if (language === "hi") response = "Gemini अभी उपलब्ध नहीं है। कृपया थोड़ी देर बाद फिर कोशिश करें।";
    else if (language === "hinglish") response = "Gemini abhi available nahi hai. Thodi der baad phir try karo.";
    else {
      const localForecast = forecastAnswer(q);
      response = "Gemini is unavailable. You can try an English shortcut" +
        (localForecast ? " or use this local forecast.<br>" + localForecast : ".");
    }
  }
  if (messages !== history) return;
  const reply = '<div class="reply">' + response + "</div>";
  history[turn] = bubble + reply;
  const placeholder = $('#chat [data-turn="' + turn + '"]');
  if (placeholder) placeholder.outerHTML = reply;
}
document.addEventListener("click", (e) => {
  const routeLink = e.target.closest("a[data-dashboard-page]");
  if (
    routeLink &&
    e.button === 0 &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.shiftKey &&
    !e.altKey &&
    !routeLink.target
  ) {
    e.preventDefault();
    navigateToPage(Number(routeLink.dataset.dashboardPage));
    return;
  }

  const account = $(".account");
  if (account && !account.contains(e.target)) {
    account.classList.remove("open");
    $("[data-act=user]")?.setAttribute("aria-expanded", "false");
    if (account.contains(document.activeElement)) document.activeElement.blur();
  }
  let button = e.target.closest("[data-act]");
  if (!button) return;
  let [a, n] = button.dataset.act.split(":"),
    i = n === undefined ? undefined : Number(n);
  if (a !== "user") {
    const account = $(".account");
    if (account) {
      account.classList.remove("open");
      $("[data-act=user]")?.setAttribute("aria-expanded", "false");
      if (account.contains(document.activeElement)) document.activeElement.blur();
    }
  }
  if (Object.hasOwn(names, a)) return edit(a, i);
  if (a.startsWith("go")) {
    modal.close();
    navigateToPage(Number(a.slice(2)));
    return;
  }
  switch (a) {
    case "close":
      if (modal.classList.contains("statement-dialog")) cancelStatementImport();
      else modal.close();
      break;
    case "menu":
      document.body.classList.toggle("fold");
      break;
    case "theme":
      change((d) => {
        d.theme = document.documentElement.classList.contains("light")
          ? "Dark"
          : "Light";
      });
      break;
    case "onboarding-next":
      moveOnboarding(1);
      break;
    case "onboarding-back":
      moveOnboarding(-1);
      break;
    case "onboarding-skip":
      skipOnboarding();
      break;
    case "onboarding-finish":
      finishOnboarding();
      break;
    case "onboarding-budget-yes":
      finishBudgetPrompt(true);
      break;
    case "onboarding-budget-no":
      finishBudgetPrompt(false);
      break;
    case "onboarding-retake":
      retakeOnboarding();
      break;
    case "user": {
      const account = $(".account");
      const open = account.classList.toggle("open");
      button.setAttribute("aria-expanded", String(open));
      if (!open) button.blur();
      break;
    }
    case "logout":
      sessionStorage.removeItem("finovix_auth");
      localStorage.removeItem("finovix_auth");
      window.location.replace("/");
      break;
    case "search":
      search();
      break;
    case "search-tx":
      openTransactionSearchResult(i, $("#query")?.value.trim() || "");
      break;
    case "search-all-transactions":
      openAllTransactionSearchResults($("#query")?.value.trim() || "");
      break;
    case "ask":
      ask(questions[i]);
      break;
    case "ask-gemini":
      ask(chatExamples[i], true);
      break;
    case "ask-finance":
      ask(financeExamples[i], true);
      break;
    case "forecast-example":
      scenario = forecastSuggestion();
      if (page === forecastPage) {
        render();
        $("#forecast-result").focus();
      } else navigateToPage(forecastPage);
      break;
    case "forecast-clear":
      scenario = null;
      render();
      $("#scenario-form").elements.payment.focus();
      break;
    case "forecast-suggest":
      suggestForecastPayments();
      break;
    case "forecast-add-selected":
      addForecastSuggestions();
      break;
    case "clear":
      filters = {};
      render();
      break;
    case "export":
      exportCSV();
      break;
    case "csv":
    case "restore":
      upload(a === "csv");
      break;
    case "pdf":
      openStatementImport();
      break;
    case "pdf-cancel":
      cancelStatementImport();
      break;
    case "pdf-import":
      importStatementRows();
      break;
    case "pdf-ai":
      confirmStatementAi();
      break;
    case "pdf-ai-confirm":
      void sendStatementTextToGemini();
      break;
    case "pdf-ai-back":
      if (statementImportSession) statementImportSession.maskedText = "";
      showStatementPreview();
      break;
    case "backup":
      download("finovix.json", JSON.stringify(db));
      break;
    case "reset":
    case "empty":
      confirmAction(
        a === "reset" ? "Restore demo data?" : "Clear financial records?",
        (d) => {
          if (a === "reset") {
            Object.assign(d, demo(), { theme: db.theme });
            delete d.txSources;
          } else {
            for (let k of ["tx", "asset", "goal", "budget", "plan"]) d[k] = [];
            d.openingBalance = 0;
            d.txSources = [];
          }
        },
        () => {
          clearOnboardingStorage();
          render();
        },
      );
      break;
    case "score": {
      let s = health();
      popup(
        "Financial health · " + s.total + "/100",
        line("Spending discipline", s.discipline + "/40") +
          "Net income retained this month, full points at 35%." +
          line("Savings behaviour", s.saving + "/30") +
          "Net goal contributions this month, full points at 10% of income." +
          line("Budget performance", s.budget + "/30") +
          "Share of active limits respected. Missing income or limits score zero in the corresponding components. Each component is rounded and capped.<br><br>" +
          s.tip +
          " Illustrative score only.",
      );
      break;
    }
  }
});
document.addEventListener("input", ({ target: t }) => {
  if (t.dataset.filter) {
    filters[t.dataset.filter] = t.value;
    $("#rows").innerHTML = rows(page === 0);
  }
});
document.addEventListener("change", ({ target: t }) => {
  if (t.dataset.notificationPref) {
    const preferences = getNotificationPreferences();
    if (!Object.hasOwn(defaultNotificationPreferences, t.dataset.notificationPref)) return;
    preferences[t.dataset.notificationPref] = t.checked;
    try {
      saveNotificationPreferences(preferences);
      render();
    } catch {
      console.error("Could not save notification preferences on this device.");
      t.checked = !t.checked;
      toast(window.t("onboarding.saveError"));
    }
    return;
  }
  if (t.dataset.importedCategory !== undefined) {
    const index = Number(t.dataset.importedCategory);
    if (isImportedTransaction(index)) {
      change((data) => {
        data.tx[index].category = t.value;
      }, "Category updated");
    }
  }
  if (t.id === "copilot-summary") {
    includeFinovixSummary = t.checked;
    copilotHistory = [];
  }
  if (t.id === "scenario-payment") syncScenarioForm(t.form);
  if (t.id === "range") {
    span = +t.value;
    render();
  }
  if (t.id === "period" && t.value) {
    filterMonth = t.value;
    render();
  }
});
document.addEventListener("submit", (e) => {
  if (e.target.id === "quick-ask") {
    e.preventDefault();
    const question = e.target.elements.question.value.trim();
    if (question) {
      pendingQuestion = question;
      navigateToPage(4);
    }
  }
  if (e.target.id === "scenario-form") {
    e.preventDefault();
    applyScenario(e.target);
  }
  if (e.target.id === "ask") {
    e.preventDefault();
    ask(e.target.elements[0].value, true);
    e.target.reset();
  }
});
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "k") {
    e.preventDefault();
    if (!modal.open) search();
  }
});
function route() {
  const oldHashPage = /^#(\d+)$/.exec(location.hash);
  const legacyPage = oldHashPage ? Number(oldHashPage[1]) : -1;
  const pathname = location.pathname.replace(/\/+$/, "") || "/";
  const pathPage = pagePaths.indexOf(pathname);

  if (oldHashPage) {
    page = pages[legacyPage] ? legacyPage : 0;
    history.replaceState(null, "", routeForPage(page));
  } else if (pathPage >= 0) {
    page = pathPage;
  } else {
    page = 0;
    if (pathname.startsWith("/dashboard/")) {
      history.replaceState(null, "", routeForPage(0));
    }
  }

  filters = {};
  if (page === 1 && pendingTransactionSearchQuery !== null) {
    filters.q = pendingTransactionSearchQuery;
    pendingTransactionSearchQuery = null;
  }
  if (innerWidth <= 1000) document.body.classList.remove("fold");
  render();
  scrollTo(0, 0);
}
function navigateToPage(index) {
  const target = routeForPage(index);
  if (location.pathname !== target || location.hash || location.search) {
    history.pushState(null, "", target);
  }
  route();
}
window.addEventListener("popstate", route);
window.addEventListener("hashchange", route);
systemTheme.onchange = () => {
  if (db.theme === "System") render();
};
window.i18nReady.then(() => {
  route();
  if (loadError)
    popup(
      "Storage unavailable or invalid",
      "Demo data loaded in memory. Saving changes may overwrite unreadable records.",
    );
});
document.addEventListener("languagechange", route);
