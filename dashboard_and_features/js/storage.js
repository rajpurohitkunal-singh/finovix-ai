const key = "finovix.v2",
  onboardingDoneKey = "finovix_onboarding_done",
  onboardingAnswersKey = "finovix_onboarding",
  notificationPreferencesKey = "finovix_notification_preferences",
  defaultNotificationPreferences = {
    budgetAlerts: true,
    scamAlerts: true,
    billReminders: true,
    weeklySummary: false,
  },
  types = ["Income", "Expense"],
  currencies = ["INR", "USD", "EUR", "GBP"],
  themes = ["Dark", "Light", "System"];
function demo() {
  let tx = [];
  for (let i = -11; i <= 0; i++) {
    let factor = [
      0.78, 0.91, 0.8, 0.99, 0.88, 1.03, 0.82, 1.06, 0.93, 1.15, 0.94, 1,
    ][i + 11];
    function add(
      title,
      category,
      amount,
      day,
      type = "Expense",
      repeat = false,
    ) {
      tx.push({
        title,
        category,
        amount,
        date:
          month(i) +
          "-" +
          String(Math.min(day, i ? 28 : now.getDate())).padStart(2, "0"),
        type,
        repeat,
      });
    }
    add("Studio salary", "Salary", Math.round(78000 * factor), 1, "Income");
    add(
      "Freelance design",
      "Freelance",
      Math.round(14500 * factor),
      10,
      "Income",
    );
    [
      "Apartment rent",
      "Metro pass",
      "Coursera",
      "Netflix",
      "Apollo Pharmacy",
      "Amazon",
      "Electricity",
      "Uber",
      "Zomato",
      "Weekend brunch",
      "Myntra",
      "Spotify",
      "Swiggy",
    ].forEach((t, j) =>
      add(
        t,
        [
          "Housing", "Transport", "Education", "Entertainment", "Healthcare",
          "Shopping", "Bills", "Transport", "Food", "Food", "Shopping",
          "Entertainment", "Food",
        ][j],
        Math.round(
          [
            18000, 1400, 2400, 649, 960, 4360, 2350, 480, 850, 1920, 3290, 119,
            620,
          ][j] * (i ? 2 - factor + 0.08 * Math.sin(j + i) : 1),
        ),
        j + 2,
        "Expense",
        [0, 3, 11].includes(j),
      ),
    );
  }
  tx.push({
    title: "Transfer to separate savings account",
    category: "Others",
    amount: sum(tx.filter((x) => x.type === "Income")) -
      sum(tx.filter((x) => x.type === "Expense")) - 12000,
    date: today,
    type: "Expense",
    repeat: false,
  });
  return {
    theme: "Dark",
    currency: "INR",
    name: "Arjun Mehta",
    tx,
    openingBalance: 0,
    plan: [
      { title: "Laptop deposit", amount: 5000, type: "Expense", date: forecastDate(2) },
      { title: "Rent payment", amount: 9000, type: "Expense", date: forecastDate(4) },
      { title: "Payday", amount: 78000, type: "Income", date: forecastDate(8) },
    ],
    budget: cats.map((category, i) => ({
      category,
      amount: [4000, 10000, 8500, 4000, 2100, 5000, 3000, 26000, 5000, 3000, 2000][i],
    })),
    goal: [],
    asset: [],
    period: current,
  };
}
const validText = (x) => typeof x === "string" && x.trim() && x.length <= 90,
  positive = (x) =>
    Number.isFinite(x) &&
    x >= 0.01 &&
    x <= 1e12 &&
    Math.abs(x * 100 - Math.round(x * 100)) < 0.02,
  calendarDate = (x) =>
    typeof x === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(x) &&
    iso(new Date(x + "T12:00")) === x,
  dateOK = (x) => calendarDate(x) && x <= today;
function getOnboardingAnswers() {
  const raw = localStorage.getItem(onboardingAnswersKey);
  if (!raw) return null;
  try {
    const answers = JSON.parse(raw);
    return answers && typeof answers === "object" && !Array.isArray(answers)
      ? answers
      : null;
  } catch {
    console.error("Saved onboarding answers are invalid JSON.");
    return null;
  }
}
function getNotificationPreferences() {
  const raw = localStorage.getItem(notificationPreferencesKey);
  if (!raw) return { ...defaultNotificationPreferences };
  let saved;
  try {
    saved = JSON.parse(raw);
  } catch {
    console.error("Saved notification preferences are invalid JSON.");
    return { ...defaultNotificationPreferences };
  }
  return Object.fromEntries(
    Object.entries(defaultNotificationPreferences).map(([name, fallback]) => [
      name,
      typeof saved?.[name] === "boolean" ? saved[name] : fallback,
    ]),
  );
}
function saveNotificationPreferences(preferences) {
  const keys = Object.keys(defaultNotificationPreferences);
  if (!preferences || keys.some((name) => typeof preferences[name] !== "boolean"))
    throw new Error("Notification preferences must be boolean values.");
  localStorage.setItem(
    notificationPreferencesKey,
    JSON.stringify(Object.fromEntries(keys.map((name) => [name, preferences[name]]))),
  );
}
function clearOnboardingStorage() {
  localStorage.removeItem(onboardingDoneKey);
  localStorage.removeItem(onboardingAnswersKey);
  localStorage.removeItem(notificationPreferencesKey);
}
function valid(d) {
  return (
    d &&
    (d.openingBalance === undefined || validBalance(d.openingBalance)) &&
    themes.includes(d.theme) &&
    currencies.includes(d.currency) &&
    validText(d.name) &&
    /^\d{4}-\d\d$/.test(d.period) &&
    ["tx", "goal", "asset", "budget"].every(
      (k) =>
        Array.isArray(d[k]) &&
        d[k].every(
          (x) =>
            positive(x.amount) &&
            (k === "budget"
              ? cats.includes(x.category)
              : validText(x.title) &&
                (k === "goal"
                  ? (positive(x.saved) || x.saved === 0) &&
                    x.saved <= x.amount &&
                    positive(x.pace) &&
                    (positive(x.prior) || x.prior === 0)
                  : dateOK(x.date) &&
                    validText(x.category) &&
                    (k === "asset"
                      ? positive(x.value) || x.value === 0
                      : types.includes(x.type) &&
                      validText(x.category) &&
                        typeof x.repeat === "boolean"))),
        ),
    ) &&
    new Set(d.budget.map((x) => x.category)).size === d.budget.length &&
    (!Object.hasOwn(d, "plan") ||
      (Array.isArray(d.plan) && d.plan.every((x) =>
        x && validText(x.title) && positive(x.amount) &&
        types.includes(x.type) && calendarDate(x.date),
      )))
  );
}
function validBalance(value) {
  return Number.isFinite(value) &&
    Math.abs(value) <= 1e12 &&
    Math.abs(value * 100 - Math.round(value * 100)) < 0.02;
}
function save(next) {
  next.openingBalance ??= 0;
  if (!valid(next))
    throw Error(
      "Check names, categories, dates and amounts. Savings cannot exceed the target.",
    );
  next.plan ??= [];
  localStorage.setItem(key, JSON.stringify(next));
  db = next;
}
let db = demo(),
  loadError = false;
try {
  let raw = localStorage.getItem(key),
    d = raw ? JSON.parse(raw) : db;
  if (!valid(d)) throw Error();
  if (d.period !== current) {
    d.goal.forEach((g) => (g.prior = g.saved));
    d.period = current;
  }
  save(d);
} catch {
  loadError = true;
}
function download(name, data) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([data], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
