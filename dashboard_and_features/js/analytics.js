const now = new Date(),
  iso = (d) =>
    [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-"),
  today = iso(now),
  month = (n = 0) =>
    iso(new Date(now.getFullYear(), now.getMonth() + n, 1)).slice(0, 7),
  current = month(),
  cats = [
    "Food",
    "Housing",
    "Shopping",
    "Transport",
    "Entertainment",
    "Education",
    "Healthcare",
    "Bills",
    "Investments",
    "Cash",
    "Others",
  ],
  categoryColors = [
    "--p", "--o", "--blue", "--g", "--r", "#d8ab63",
    "#739691", "#94629e", "#4f7a9e", "#ab6b52", "#7c8f49",
  ],
  sum = (a, k = "amount") =>
    Math.round(a.reduce((s, x) => s + x[k], 0) * 100) / 100,
  money = (n) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: db.currency,
      maximumFractionDigits: Number.isInteger(n) ? 0 : 2,
    }).format(n);
function stats(m = "", through = today) {
  let rows = db.tx.filter((x) => x.date.startsWith(m) && x.date <= through),
    out = rows.filter((x) => x.type === "Expense"),
    income = sum(rows.filter((x) => x.type === "Income")),
    spent = sum(out);
  return {
    income,
    spent,
    net: income - spent,
    out,
    by: cats
      .map((name) => ({
        name,
        amount: sum(out.filter((x) => x.category === name)),
      }))
      .sort((a, b) => b.amount - a.amount),
  };
}
function currentBalance() {
  return Math.round((Number(db.openingBalance || 0) + stats().net) * 100) / 100;
}
function card(title, content, action = "") {
  return (
    '<article><div class="row"><h2>' +
    translateUiText(title) +
    "</h2>" +
    action +
    "</div>" +
    content +
    "</article>"
  );
}
function canvas(id) {
  return '<div class="plot"><canvas id="' + id + '"></canvas></div>';
}
function cashChart() {
  return card(
    "Cash flow",
    '<div class="legend"><i></i> ' + t("dashboard.income") +
      ' &nbsp; <i></i> ' + t("dashboard.expenses") + "</div>" +
      canvas("cash"),
    '<select aria-label="Chart range" id="range">' +
      [3, 6, 12]
        .map(
          (n) =>
            '<option value="' +
            n +
            '" ' +
            (span === n ? "selected" : "") +
            ">" +
            t("dashboard.lastMonths", { count: n }) +
            "</option>",
        )
        .join("") +
      "</select>",
  );
}
function scoreCard() {
  let s = health();
  return card(
    "Financial health",
    '<div class="gauge"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="51"/><circle pathLength="100" stroke-dasharray="' +
      s.total +
      ' 100" cx="60" cy="60" r="51"/></svg><div><strong>' +
      s.total +
      "</strong><small>out of 100</small></div></div><center><b>" +
      s.rating +
      "</b><p>" +
      s.tip +
      "</p></center>",
    btn("ⓘ", "score", "plain", "Explain score"),
  );
}
function dashboard() {
  let a = stats(current),
    b = stats(month(-1)),
    balance = currentBalance(),
    saved = sum(db.goal, "saved") + sum(db.asset, "value"),
    hasPreviousMonthData = db.tx.some((transaction) =>
      transaction.date.startsWith(month(-1)),
    ),
    forecast = forecastComparison(null).baseline;
  return (
    '<section class="metrics">' +
    ["Total balance", "Monthly income", "Monthly expenses", "Total savings"]
      .map((title, i) => {
        let n = [balance, a.income, a.spent, saved][i],
          old = [
            balance - a.net,
            b.income,
            b.spent,
            sum(db.goal, "prior") + sum(db.asset, "value"),
          ][i],
          delta = old ? ((n - old) * 100) / Math.abs(old) : null,
          changeLabel = hasPreviousMonthData && delta !== null
            ? '<small><em class="' +
              (n < old !== (i === 2) ? "bad" : "") +
              '">' +
              (delta >= 0 ? "↗ " : "↘ ") + Math.abs(delta).toFixed(1) +
              '%</em> vs last month</small>'
            : '<small style="color:var(--mut)">' + t("dashboard.noEarlierData") + "</small>";
        return (
          '<article style="--c:var(--' +
          ["p", "g", "o", "blue"][i] +
          ')"><div class="actions"><span class="tile">' +
          icon([2, 15, 16, 5][i]) +
          "</span>" +
          title +
          "</div><strong>" +
          money(n) +
          "</strong>" +
          changeLabel +
          (i === 3 && saved > balance
            ? '<small class="bad">Savings exceed your total balance.</small>'
            : "") +
          '<div class="spark"><canvas id="s' +
          i +
          '"></canvas></div></article>'
        );
      })
      .join("") +
    '</section><section class="split"><div>' +
    cashChart() +
    card(
      "Recent transactions",
      ledger(true),
      btn("View all →", "go1", "link"),
    ) +
    "</div><div>" +
    card(
      "30-day cash flow forecast",
      "<p>" + forecastSummary(forecast) + "</p>" +
        '<p class="statement-muted">' +
        t("dashboard.lowestBalanceOn", {
          amount: money(forecast.lowest.balance),
          date: forecastLabel(forecast.lowest.date),
        }) + "</p>",
      btn("Open forecast", "go" + forecastPage, "link"),
    ) +
    copilotCard() +
    "</div></section>"
  );
}
function analytics() {
  const categories = stats(filterMonth).by.filter((item) => item.amount > 0);
  const categoryTotal = sum(categories);
  const categoryRows = categories.map((item, index) => {
    const color = categoryColors[index] || "#7c8f49";
    const swatch = color.startsWith("--") ? "var(" + color + ")" : color;
    const share = (item.amount / categoryTotal * 100).toFixed(1);
    return '<div class="row item"><div><i aria-hidden="true" style="background-color:' +
      swatch + '"></i>' + esc(translateUiText(item.name)) + "</div><div>" +
      money(item.amount) + " · " + share + "%</div></div>";
  }).join("");
  return (
    cashChart() +
    '<section class="pair">' +
    card(
      "Spending by category",
      canvas("donut") +
        (categoryRows ||
          '<p class="statement-muted">No spending recorded for this month.</p>'),
      '<input aria-label="Analysis month" id="period" type="month" value="' +
        filterMonth +
        '">',
    ) +
    card("Monthly spending", canvas("trend") + comparison()) +
    "</section>"
  );
}
function line(a, b) {
  return '<div class="row item"><div>' + translateUiText(a) + "</div><div>" +
    translateUiText(b) + "</div></div>";
}
