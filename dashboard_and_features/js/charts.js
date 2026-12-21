let span = 6,
  filterMonth = current,
  plots = [];
function draw() {
  const css = (k) =>
      getComputedStyle(document.documentElement)
        .getPropertyValue("--" + k)
        .trim(),
    months = Array.from({ length: span }, (_, i) => month(i - span + 1)),
    series = months.map((m) => stats(m)),
    transactionMonths = [...new Set(db.tx.map((transaction) => transaction.date.slice(0, 7)))],
    singleMonth = transactionMonths.length === 1 ? transactionMonths[0] : null,
    lastDay = singleMonth
      ? singleMonth === current
        ? now.getDate()
        : new Date(Number(singleMonth.slice(0, 4)), Number(singleMonth.slice(5, 7)), 0).getDate()
      : 0,
    dailySeries = singleMonth
      ? Array.from({ length: lastDay }, (_, index) => {
          const date = singleMonth + "-" + String(index + 1).padStart(2, "0");
          const transactions = db.tx.filter((transaction) => transaction.date === date);
          return {
            date,
            income: sum(transactions.filter((transaction) => transaction.type === "Income")),
            expense: sum(transactions.filter((transaction) => transaction.type === "Expense")),
          };
        })
      : null;
  function plot(id, labels, sets, ring = false, tickLabels = labels) {
    let el = $("#" + id);
    if (!el) return;
    let tiny = id.startsWith("s"),
      projection = id === "forecast",
      light = document.documentElement.classList.contains("light");
    let datasets = sets.map(([data, color]) => {
      let stroke = css(color),
        fill = el
          .getContext("2d")
          .createLinearGradient(0, 0, 0, tiny ? 43 : 235);
      fill.addColorStop(0, stroke + "65");
      fill.addColorStop(1, stroke + "00");
      return {
        data,
        borderColor: ring ? css("card") : stroke,
        backgroundColor: ring
          ? categoryColors.map((color) =>
              color.startsWith("--") ? css(color.slice(2)) : color,
            )
          : fill,
        fill: !light && !projection,
        tension: projection ? 0 : light ? 0.1 : 0.38,
        stepped: projection ? "before" : false,
        borderDash: projection && color === "blue" ? [6, 4] : [],
        borderWidth: tiny ? 1.7 : 2.7,
        pointRadius: 0,
        pointHoverRadius: 4,
      };
    });
    plots.push(
      new Chart(el, {
        type: ring ? "doughnut" : "line",
        data: { labels, datasets },
        options: {
          animation: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? false
            : { duration: 550 },
          maintainAspectRatio: false,
          interaction: { mode: ring ? "nearest" : "index", intersect: ring },
          plugins: {
            legend: { display: false },
            tooltip: {
              enabled: !tiny,
              callbacks: {
                label: (c) =>
                  (id === "cash"
                    ? ["Income ", "Expenses "][c.datasetIndex]
                    : projection ? ["Current plan ", "What-if "][c.datasetIndex] : "") + money(c.raw),
              },
            },
          },
          scales: ring
            ? {}
            : {
                x: {
                  display: !tiny,
                  grid: { display: false },
                  ticks: {
                    color: css("mut"),
                    ...(projection || dailySeries ? { maxTicksLimit: 8 } : {}),
                    ...(dailySeries && (id === "cash" || id === "trend")
                      ? { callback: (_value, index) => tickLabels[index] ?? "" }
                      : {}),
                  },
                },
                y: {
                  display: !tiny,
                  beginAtZero: true,
                  border: { display: false, dash: [4, 5] },
                  grid: { color: projection
                    ? ({ tick }) => tick.value === 0 ? css("mut") : css("line")
                    : css("line") },
                  ticks: {
                    maxTicksLimit: 6,
                    color: css("mut"),
                    callback: (n) => (Math.abs(n) >= 1000 ? n / 1000 + "k" : n),
                  },
                },
              },
        },
      }),
    );
  }
  let labels = months.map((m) =>
      new Date(m + "-01T12:00").toLocaleString(getLocale(), { month: "short", numberingSystem: "latn" }),
    ),
    income = series.map((x) => x.income),
    expense = series.map((x) => x.spent),
    by = stats(filterMonth).by.filter((item) => item.amount > 0),
    chartLabels = dailySeries
      ? dailySeries.map((item) => formatSearchDate(item.date))
      : labels,
    chartTicks = dailySeries
      ? dailySeries.map((item) => formatSearchDate(item.date))
      : labels,
    chartIncome = dailySeries ? dailySeries.map((item) => item.income) : income,
    chartExpenses = dailySeries ? dailySeries.map((item) => item.expense) : expense;
  plot("cash", chartLabels, [
    [chartIncome, "p"],
    [chartExpenses, "o"],
  ], false, chartTicks);
  plot("trend", chartLabels, [[chartExpenses, "p"]], false, chartTicks);
  if ($("#forecast")) {
    const { baseline, simulated } = forecastComparison();
    const sets = [[baseline.days.map((day) => day.balance), "p"]];
    if (simulated) sets.push([simulated.days.map((day) => day.balance), "blue"]);
    plot("forecast", baseline.days.map((day) => forecastLabel(day.date)), sets);
  }
  plot(
    "donut",
    by.map((x) => x.name),
    [[by.map((x) => x.amount), "p"]],
    true,
  );
  let list = [...db.tx].sort((a, b) => a.date.localeCompare(b.date)),
    flow = 0;
  [
    list
      .map((x) => (flow += x.amount * (x.type === "Income" ? 1 : -1)))
      .slice(-22),
    income,
    expense,
    db.goal.map((x) => x.saved).concat(db.asset.map((x) => x.value)),
  ].forEach((d, i) =>
    plot(
      "s" + i,
      d.map((_, j) => j),
      [[d, ["p", "g", "o", "blue"][i]]],
    ),
  );
}
