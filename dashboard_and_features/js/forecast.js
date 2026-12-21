const forecastPage = 10;
const forecastDays = 30;
let scenario = null;
let forecastSuggestions = null;

function forecastDate(offset) {
  return iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset));
}

function forecastLabel(date) {
  return formatSearchDate(date);
}

function statementForecastSuggestions() {
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const latest = new Map();
  for (let index = 0; index < db.tx.length; index++) {
    if (!isImportedTransaction(index)) continue;
    const transaction = db.tx[index];
    if (!calendarDate(transaction.date) || !positive(transaction.amount)) continue;
    const description = transaction.title.toUpperCase();
    let kind = null;
    if (transaction.type === "Income" && /\bSALARY\b/.test(description)) kind = "salary";
    else if (transaction.type === "Expense" && /\bRENT\b/.test(description)) kind = "rent";
    else if (transaction.type === "Expense" && /\bNETFLIX\b|\bSPOTIFY\b/.test(description))
      kind = /\bNETFLIX\b/.test(description) ? "netflix" : "spotify";
    else if (transaction.type === "Expense" && /\bELECTRICITY\b/.test(description))
      kind = "electricity";
    else if (transaction.type === "Expense" && /\bMOBILE\b|\bRECHARGE\b|\bAIRTEL\b|\bJIO\b|\bVODAFONE\b/.test(description))
      kind = "mobile";
    else if (transaction.type === "Expense" && /\bSIP\b|\bMUTUAL FUND\b/.test(description))
      kind = "sip";
    if (!kind) continue;

    const current = latest.get(kind);
    if (!current || transaction.date > current.sourceDate) {
      const sourceDay = Number(transaction.date.slice(8, 10));
      const lastDay = new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0).getDate();
      latest.set(kind, {
        title: transaction.title,
        date: iso(new Date(nextMonth.getFullYear(), nextMonth.getMonth(), Math.min(sourceDay, lastDay))),
        amount: transaction.amount,
        type: transaction.type,
        sourceDate: transaction.date,
      });
    }
  }
  return [...latest.values()]
    .filter((suggestion) => !db.plan.some((payment) =>
      payment.title === suggestion.title &&
      payment.amount === suggestion.amount &&
      payment.date === suggestion.date &&
      payment.type === suggestion.type,
    ))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function suggestForecastPayments() {
  forecastSuggestions = statementForecastSuggestions();
  render();
}

function addForecastSuggestions() {
  const selected = [...document.querySelectorAll("[data-forecast-suggestion]:checked")]
    .map((checkbox) => forecastSuggestions?.[Number(checkbox.dataset.forecastSuggestion)])
    .filter(Boolean);
  if (!selected.length) {
    toast(t("forecast.selectSuggestion"));
    return;
  }
  forecastSuggestions = null;
  change((data) => data.plan.push(...selected.map(({ sourceDate, ...payment }) => payment)),
    t("forecast.suggestionsAdded"));
}

function inForecast(date) {
  return calendarDate(date) && date >= today && date <= forecastDate(forecastDays - 1);
}

function cashForecast(start, payments, alternative = null) {
  const byDate = new Map();
  const scheduled = payments.map((payment, index) =>
    alternative?.index === index ? { ...payment, date: alternative.date } : payment,
  );
  if (alternative && alternative.index === undefined) {
    scheduled.push({
      title: "What-if purchase",
      date: alternative.date,
      amount: alternative.amount,
      type: "Expense",
    });
  }
  for (const payment of scheduled) {
    if (!inForecast(payment.date)) continue;
    if (!byDate.has(payment.date)) byDate.set(payment.date, []);
    byDate.get(payment.date).push(payment);
  }
  let cents = Math.round(start * 100);
  const days = Array.from({ length: forecastDays }, (_, offset) => {
    const date = forecastDate(offset);
    const items = byDate.get(date) || [];
    for (const item of items) {
      cents += Math.round(item.amount * 100) * (item.type === "Income" ? 1 : -1);
    }
    return { date, items, balance: cents / 100 };
  });
  return {
    days,
    firstShortfall: days.find((day) => day.balance < 0),
    lowest: days.reduce((low, day) => day.balance < low.balance ? day : low),
    ending: days.at(-1),
  };
}

function forecastComparison(alternative = scenario) {
  const opening = currentBalance();
  return {
    opening,
    baseline: cashForecast(opening, db.plan),
    simulated: alternative ? cashForecast(opening, db.plan, alternative) : null,
  };
}

function forecastSuggestion() {
  const { baseline, opening } = forecastComparison(null);
  const shortfall = baseline.firstShortfall;
  if (!shortfall) return null;
  const payday = baseline.days.find((day) =>
    day.date > shortfall.date && day.items.some((item) => item.type === "Income"),
  );
  if (!payday) return null;
  for (const [index, payment] of db.plan.entries()) {
    if (payment.type !== "Expense" || !inForecast(payment.date) ||
        payment.date > shortfall.date) continue;
    const alternative = { index, date: payday.date };
    if (!cashForecast(opening, db.plan, alternative).firstShortfall) return alternative;
  }
  return null;
}

function forecastSummary(result) {
  return result.firstShortfall
    ? t("forecast.shortfall", {
      amount: money(-result.firstShortfall.balance),
      date: forecastLabel(result.firstShortfall.date),
    })
    : t("forecast.noShortfall");
}

function forecastDateField(date) {
  return '<input type="date" name="date" required min="' + today + '" max="' +
    forecastDate(forecastDays - 1) + '" value="' + date + '">';
}

function forecastView() {
  const { opening, baseline, simulated } = forecastComparison();
  const upcoming = db.plan.map((payment, index) => ({ ...payment, index }))
    .filter((payment) => payment.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const movable = upcoming.filter((payment) =>
    payment.type === "Expense" && inForecast(payment.date),
  );
  const suggestion = forecastSuggestion();
  const selected = scenario?.index;
  const scenarioDescription = selected === undefined ? t("forecast.extraPurchase") :
    t("forecast.movePayment", { title: '<span class="user-content">' + esc(db.plan[selected].title) + "</span>" });
  const lowestChange = simulated
    ? simulated.lowest.balance - baseline.lowest.balance
    : 0;
  const result = simulated
    ? '<div class="forecast-result" id="forecast-result" tabindex="-1" aria-live="polite">' +
      "<h3>" + scenarioDescription + " · " + forecastLabel(scenario.date) + "</h3>" +
      "<p>" + forecastSummary(simulated) + "</p>" +
      line("Lowest end-of-day balance", money(simulated.lowest.balance)) +
      line("Change in lowest balance", (lowestChange > 0 ? "+" : "") + money(lowestChange)) +
      line("Ending balance", money(simulated.ending.balance)) +
      btn("Clear scenario", "forecast-clear", "link") + "</div>"
    : "";
  const form = '<form id="scenario-form" class="forecast-form">' +
    '<label>Test a change<select id="scenario-payment" name="payment">' +
    '<option value="">Add an extra purchase</option>' +
    movable.map((payment) => '<option value="' + payment.index + '"' +
      (selected === payment.index ? " selected" : "") + ">Move " +
      esc(payment.title) + " · " + money(payment.amount) + " · " +
      forecastLabel(payment.date) + "</option>").join("") + "</select></label>" +
    '<label' + (selected === undefined ? "" : " hidden") +
    '>Purchase amount<input name="amount" type="number" min=".01" max="1000000000000" step=".01" value="' +
    (scenario?.amount ?? "") + '"' + (selected === undefined ? " required" : " disabled") +
    "></label><label>Scenario date" + forecastDateField(scenario?.date ?? today) +
    '</label><p class="bad" role="alert"></p><button class="primary">Run scenario</button></form>';
  const days = baseline.days.map((day, index) => {
    const alternate = simulated?.days[index];
    const describe = (items) => items.map((item) => '<span class="user-content">' + esc(item.title) + "</span> " +
      (item.type === "Income" ? "+" : "-") + money(item.amount)).join(" · ") || "No payments";
    return '<li class="item"><div class="row"><b>' + forecastLabel(day.date) + "</b>" +
      '<span' + (day.balance < 0 ? ' class="bad"' : "") + ">" +
      money(day.balance) + "</span></div><small>" + describe(day.items) + "</small>" +
      (alternate
        ? "<small>What-if " + money(alternate.balance) + " · " + describe(alternate.items) + "</small>"
        : "") + "</li>";
  }).join("");
  const suggestions = forecastSuggestions === null
    ? ""
    : '<div class="forecast-suggestions"><p>' + t("forecast.suggestionsNotice") + "</p>" +
      (forecastSuggestions.map((payment, index) =>
        '<label class="item"><input type="checkbox" data-forecast-suggestion="' + index + '" checked> ' +
        '<span class="user-content">' + esc(payment.title) + '</span><small> · ' +
        forecastLabel(payment.date) + ' · ' + payment.type + ' · ' +
        money(payment.amount) + "</small></label>",
      ).join("") || '<p class="statement-empty">' + t("forecast.noRecurringItems") + "</p>") +
      '<button type="button" class="primary" data-act="forecast-add-selected"' +
      (forecastSuggestions.length ? "" : " disabled") + ">" +
      t("forecast.addSelected") + "</button></div>";

  return card(
    "Projected cash balance",
    '<p>Estimates use your recorded cash balance and the expected payments below. Balances are calculated at the end of each day.</p>' +
    '<div class="forecast-metrics">' +
    line("Starting cash", money(opening)) +
    line("Lowest balance", money(baseline.lowest.balance)) +
    line("Day 30 balance", money(baseline.ending.balance)) + "</div>" +
    '<p class="forecast-status' + (baseline.firstShortfall ? " bad" : "") + '">' +
    forecastSummary(baseline) + "</p>" +
    '<div class="legend forecast-legend"><span>Current plan</span>' +
    (simulated ? '<span class="forecast-legend-alt">What-if</span>' : "") +
    "</div>" + canvas("forecast") +
    '<details class="forecast-details"><summary>View daily balances and payments</summary><ol>' +
    days + "</ol></details>",
  ) + '<section class="pair">' + card(
    "What-if simulator",
    "<p>Try an extra purchase or move a planned expense to another day. Your saved records stay the same.</p>" +
    form + result,
    suggestion ? btn("Try moving " + esc(db.plan[suggestion.index].title), "forecast-example", "link") : "",
  ) + card(
    "Expected payments",
    "<p>Add expected income and bills here. These entries are separate from your transaction ledger.</p>" +
    suggestions +
    (upcoming.map((payment) => line(
      '<span class="user-content">' + esc(payment.title) + "</span><small>" + forecastLabel(payment.date) + " · " + payment.type + "</small>",
      '<div class="actions">' + (payment.type === "Income" ? "+" : "-") +
      money(payment.amount) + btn("Edit", "plan:" + payment.index, "link", "Edit expected payment") + "</div>",
    )).join("") || '<p class="item">No upcoming payments yet.</p>'),
    btn(t("forecast.suggestFromStatement"), "forecast-suggest", "link"),
  ) + "</section>";
}

function syncScenarioForm(form) {
  const purchase = form.elements.payment.value === "";
  const amount = form.elements.amount;
  amount.closest("label").hidden = !purchase;
  amount.disabled = !purchase;
  amount.required = purchase;
}

function applyScenario(form) {
  const { payment, amount, date } = form.elements;
  if (!inForecast(date.value)) return;
  if (payment.value === "") {
    if (!positive(amount.valueAsNumber)) {
      form.querySelector('[role="alert"]').textContent = "Enter a positive amount with up to two decimal places.";
      return;
    }
    scenario = { amount: amount.valueAsNumber, date: date.value };
  } else {
    scenario = { index: Number(payment.value), date: date.value };
  }
  render();
  $("#forecast-result").focus();
}

function forecastOverviewReply() {
  const { baseline } = forecastComparison(null);
  return forecastSummary(baseline) + " The lowest end-of-day balance is " +
    money(baseline.lowest.balance) + ". " +
    btn("Open cash flow forecast", "go" + forecastPage, "link");
}

function dateAfterPayday() {
  const { baseline } = forecastComparison(null);
  const payday = baseline.days.findIndex((day) => day.items.some((item) => item.type === "Income"));
  return payday >= 0 ? forecastDate(payday + 1) : "";
}

function purchaseDateIn(question) {
  const q = question.toLowerCase();
  const exactDate = q.match(/\b\d{4}-\d{2}-\d{2}\b/);
  if (exactDate) return exactDate[0];
  if (/\bafter payday\b/.test(q)) return dateAfterPayday();
  const daysAway = q.match(/\bin (\d+) days?\b/);
  if (daysAway) return forecastDate(Number(daysAway[1]));
  if (/\btomorrow\b/.test(q)) return forecastDate(1);
  if (/\btoday\b/.test(q)) return today;
  const monthFirst = q.match(/\b([a-z]+) (\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4})\b)?/g) || [];
  const dayFirst = q.match(/\b\d{1,2}(?:st|nd|rd|th)? [a-z]+\b(?:,?\s+\d{4}\b)?/g) || [];
  const monthNames = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  for (const dateText of [...monthFirst, ...dayFirst]) {
    const [, monthWord] = dateText.match(/\b([a-z]{3,})\b/) || [];
    const monthIndex = monthNames.findIndex((name) => monthWord === name || monthWord === name.slice(0, 3));
    if (monthIndex < 0) continue;
    const [day, year] = dateText.match(/\d+/g);
    const suffix = "-" + String(monthIndex + 1).padStart(2, "0") + "-" + day.padStart(2, "0");
    const currentYear = now.getFullYear();
    return (year || (currentYear + suffix < today ? currentYear + 1 : currentYear)) + suffix;
  }
  const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const weekday = weekdays.findIndex((day) => new RegExp("\\b" + day + "\\b").test(q));
  return weekday < 0 ? null : forecastDate((weekday - now.getDay() + 7) % 7);
}

function purchaseReply(amount, date) {
  const { simulated } = forecastComparison({ amount, date });
  return "For a " + money(amount) + " purchase on " + forecastLabel(date) + ", " +
    "the lowest end-of-day balance would be " + money(simulated.lowest.balance) + ". " +
    forecastSummary(simulated);
}

function forecastAnswer(question) {
  const q = question.toLowerCase();
  if (!/\b(afford|what if|cash[ -]flow forecast|shortfall|before payday|next 30 days)\b/.test(q))
    return null;

  const link = btn("Open cash flow forecast", "go" + forecastPage, "link");
  const priced = q.match(/(?:(₹|\$|€|£|\b(?:inr|usd|eur|gbp)\b)\s*|\b(?:spend|buy|afford|costs?|purchase(?:\s+of)?)\s+)(\d+(?:,\d+)*(?:\.\d+)?)(k)?(?![\w,-]|\.\d)/);
  const unpriced = q.match(/\b(\d+(?:,\d+)*(?:\.\d+)?)(k)?\s+(?:extra\s+)?purchase\b/);
  if (!priced && !unpriced) return forecastOverviewReply();

  const [, currency, digits, scale] = priced ?? [null, null, unpriced[1], unpriced[2]];
  const namedCurrency = { "₹": "INR", "$": "USD", "€": "EUR", "£": "GBP" };
  if (currency && (namedCurrency[currency] || currency.toUpperCase()) !== db.currency)
    return "The forecast uses " + db.currency + ". Enter your purchase amount in that currency. " + link;
  const amount = Number(digits.replaceAll(",", "")) * (scale ? 1000 : 1);
  const date = purchaseDateIn(q);
  if (date === null)
    return "When would you make the purchase? Include today, tomorrow, a weekday, or a date in YYYY-MM-DD format. " + link;
  if (!positive(amount) || !inForecast(date))
    return "Use a positive purchase amount and a date within the next 30 days. " + link;

  return purchaseReply(amount, date);
}
