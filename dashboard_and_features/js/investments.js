let stockChartInstance = null;
let activeStockSymbol = "RELIANCE.NS";
let activeStockExchange = "NSE";
let activeStockRange = "1M";
let stockLoadSequence = 0;
let stockSearchSequence = 0;
let stockSearchTimer = null;
let stockSearchResults = [];
let stockSearchQuery = "";

const POPULAR_STOCKS = [
  { label: "Reliance", symbol: "RELIANCE.NS", exchange: "NSE" },
  { label: "TCS", symbol: "TCS.NS", exchange: "NSE" },
  { label: "HDFC", symbol: "HDFCBANK.NS", exchange: "NSE" },
  { label: "Infosys", symbol: "INFY.NS", exchange: "NSE" },
  { label: "Nifty 50", symbol: "^NSEI", exchange: "INDEX" },
];

const STOCK_RANGES = ["1D", "1W", "1M", "3M", "6M", "1Y"];

function buildStockCardInnerHtml() {
  return (
    '<div class="stock-widget-header">' +
      '<div class="stock-widget-quote">' +
        '<div class="stock-widget-symbol-row">' +
          '<strong id="stock-symbol-title">' + esc(activeStockSymbol.replace(/\.(NS|BO)$/i, "")) + '</strong>' +
          '<small id="stock-exchange-badge">NSE</small>' +
        '</div>' +
        '<div class="stock-widget-price-row">' +
          '<strong id="stock-live-price" class="stock-live-price">' + t("common.loading") + "</strong>" +
          '<span id="stock-live-change"></span>' +
        '</div>' +
      '</div>' +
      '<form id="stock-search-form" class="stock-search-form" autocomplete="off">' +
        '<div class="stock-search-control">' +
          '<input id="stock-search-input" class="stock-search-input" type="text" placeholder="' + t("market.search") + '" aria-label="' + t("market.search") + '" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="stock-search-suggestions" />' +
          '<div id="stock-search-suggestions" class="stock-search-suggestions" role="listbox" hidden></div>' +
        '</div>' +
        '<button type="submit" class="primary stock-search-submit">' + t("common.go") + "</button>" +
      '</form>' +
    '</div>' +
    '<p id="stock-search-message" class="stock-search-message" role="status" hidden></p>' +
    '<div id="stock-chips" class="stock-chips">' +
      POPULAR_STOCKS.map(
        (s) =>
          '<button type="button" data-symbol="' + esc(s.symbol) + '" class="' +
          (s.symbol === activeStockSymbol ? "primary" : "") +
          '" data-exchange="' + esc(s.exchange) + '">' + esc(s.label) + '</button>'
      ).join("") +
    '</div>' +
    '<div id="stock-chart-wrap" class="stock-chart-wrap">' +
      '<canvas id="stock-chart-canvas"></canvas>' +
    '</div>' +
    '<div id="stock-ranges" class="stock-ranges">' +
      STOCK_RANGES.map(
        (tf) =>
          '<button type="button" data-range="' + tf + '" class="' +
          (tf === activeStockRange ? "primary" : "") +
          '">' + tf + '</button>'
      ).join("") +
    '</div>'
  );
}

function syncDashboardColumnHeights() {
  const stockCard = document.getElementById("dashboard-stock-card");
  const rowsEl = document.getElementById("rows");
  const leftCard = rowsEl?.closest(".card, article, section");
  if (!stockCard || !leftCard) return;

  if (window.innerWidth <= 900) {
    leftCard.style.minHeight = "";
    leftCard.style.display = "";
    leftCard.style.flexDirection = "";
    rowsEl.style.flex = "";
    rowsEl.style.display = "";
    rowsEl.style.flexDirection = "";
    rowsEl.style.justifyContent = "";
    return;
  }

  const leftTop = leftCard.getBoundingClientRect().top;
  const rightBottom = stockCard.getBoundingClientRect().bottom;
  const targetHeight = Math.round(rightBottom - leftTop);

  if (targetHeight > 200) {
    leftCard.style.display = "flex";
    leftCard.style.flexDirection = "column";
    leftCard.style.minHeight = targetHeight + "px";

    rowsEl.style.flex = "1";
    rowsEl.style.display = "flex";
    rowsEl.style.flexDirection = "column";
    rowsEl.style.justifyContent = "space-between";
  }
}

function mountDashboardStockCard() {
  if (document.getElementById("dashboard-stock-card")) {
    initStockGraph().then(syncDashboardColumnHeights);
    return;
  }

  const quickAskForm = document.getElementById("quick-ask");
  const anchorCard =
    quickAskForm?.closest(".card, article, section") || quickAskForm?.parentElement;
  const targetParent = anchorCard ? null : document.getElementById("view");

  if (!anchorCard && !targetParent) return;

  const wrapper = document.createElement("div");
  wrapper.innerHTML = card("Market candles", buildStockCardInnerHtml());
  const stockCard = wrapper.firstElementChild;
  stockCard.id = "dashboard-stock-card";
  stockCard.style.marginTop = "16px";

  if (anchorCard) {
    anchorCard.insertAdjacentElement("afterend", stockCard);
  } else {
    targetParent.appendChild(stockCard);
  }

  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(() => syncDashboardColumnHeights());
    observer.observe(stockCard);
  }
  window.addEventListener("resize", syncDashboardColumnHeights);

  initStockGraph().then(syncDashboardColumnHeights);
}

function investments() {
  let cost = sum(db.asset),
    value = sum(db.asset, "value"),
    groups = [...new Set(db.asset.map((x) => x.category))];

  return (
    card("Market candles", buildStockCardInnerHtml()) +
    card(
      "Manual portfolio",
      "<strong>" +
        money(value) +
        "</strong><p>Invested " +
        money(cost) +
        " · Gain / loss " +
        money(value - cost) +
        " · Return " +
        (cost ? (((value - cost) / cost) * 100).toFixed(2) + "%" : "—") +
        "</p>" +
        groups
          .map((k) => {
            let n = sum(
              db.asset.filter((x) => x.category === k),
              "value",
            );
            return (
              line(esc(k), (value ? (n / value) * 100 : 0).toFixed(1) + "%") +
              progress(n, value)
            );
          })
          .join(""),
    ) +
    card(
      "Holdings",
      db.asset
        .map((x, i) =>
          line(
            esc(x.title) +
              "<small>" +
              esc(x.category) +
              " · " +
              formatSearchDate(x.date) +
              "</small>",
            '<div class="actions">' +
              money(x.amount) +
              " → " +
              money(x.value) +
              btn("Edit", "asset:" + i, "link") +
              "</div>",
          ),
        )
        .join("") +
        "<p>Values are entered manually and tracked separately from cash.</p>",
    )
  );
}

async function initStockGraph() {
  const canvas = document.getElementById("stock-chart-canvas");
  if (!canvas) return;

  const titleEl = document.getElementById("stock-symbol-title");
  const badgeEl = document.getElementById("stock-exchange-badge");
  const priceEl = document.getElementById("stock-live-price");
  const changeEl = document.getElementById("stock-live-change");
  const formEl = document.getElementById("stock-search-form");
  const inputEl = document.getElementById("stock-search-input");
  const suggestionsEl = document.getElementById("stock-search-suggestions");
  const messageEl = document.getElementById("stock-search-message");
  const chartWrapEl = document.getElementById("stock-chart-wrap");

  function setMessage(message) {
    if (!messageEl) return;
    messageEl.textContent = message;
    messageEl.hidden = !message;
  }

  function hideSuggestions() {
    stockSearchResults = [];
    if (suggestionsEl) {
      suggestionsEl.hidden = true;
      suggestionsEl.replaceChildren();
    }
    if (inputEl) inputEl.setAttribute("aria-expanded", "false");
  }

  function clearChart() {
    if (stockChartInstance) {
      stockChartInstance.destroy();
      stockChartInstance = null;
    }
    const context = canvas.getContext("2d");
    context?.clearRect(0, 0, canvas.width, canvas.height);
  }

  function symbolCurrency(ticker, currency) {
    return currency === "INR" || /\.NS$|\.BO$/i.test(ticker) || ticker === "^NSEI" ? "₹" : "$";
  }

  function formatMarketValue(value, currency) {
    const number = Number(value);
    return `${number < 0 ? "-" : ""}${currency}${Math.abs(number).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  function renderSuggestions(results, query) {
    if (!suggestionsEl || !inputEl) return;
    stockSearchResults = results;
    stockSearchQuery = query;
    suggestionsEl.innerHTML = results.map((stock, index) =>
      `<button type="button" class="stock-search-suggestion" role="option" aria-selected="false" data-index="${index}">` +
        `<span class="stock-search-suggestion-name">${esc(stock.name)}</span>` +
        `<span class="stock-search-suggestion-detail">${esc(stock.symbol)} - ${esc(stock.exchange || "Market")}</span>` +
      `</button>`
    ).join("");
    suggestionsEl.hidden = results.length === 0;
    inputEl.setAttribute("aria-expanded", String(results.length > 0));
    suggestionsEl.querySelectorAll(".stock-search-suggestion").forEach((button) => {
      button.onclick = () => selectStock(stockSearchResults[Number(button.dataset.index)]);
    });
  }

  async function searchMarket(query) {
    const sequence = ++stockSearchSequence;
    const response = await fetch(`/api/market-search?q=${encodeURIComponent(query)}`);
    if (!response.ok) throw new Error("Search is temporarily unavailable");
    const results = await response.json();
    if (sequence !== stockSearchSequence || query !== inputEl?.value.trim()) return [];
    return Array.isArray(results) ? results : [];
  }

  function noStockMessage(query) {
    setMessage(t("market.noStock", { query }));
  }

  async function selectStock(stock) {
    if (!stock?.symbol) return;
    if (!/^[A-Z0-9.^&=-]{1,32}$/i.test(stock.symbol)) {
      noStockMessage(inputEl?.value.trim() || stock.symbol);
      return;
    }
    clearTimeout(stockSearchTimer);
    hideSuggestions();
    setMessage("");
    activeStockSymbol = stock.symbol.toUpperCase();
    activeStockExchange = stock.exchange || "";
    if (inputEl) inputEl.value = activeStockSymbol;
    syncButtons();
    await loadChart();
  }

  function syncButtons() {
    document.querySelectorAll("#stock-chips button").forEach((b) => {
      b.classList.toggle("primary", b.dataset.symbol === activeStockSymbol);
    });
    document.querySelectorAll("#stock-ranges button").forEach((b) => {
      b.classList.toggle("primary", b.dataset.range === activeStockRange);
    });
  }

  async function loadChart() {
    const loadId = ++stockLoadSequence;
    clearChart();
    setMessage("");
    if (chartWrapEl) chartWrapEl.classList.add("is-loading");
    if (priceEl) priceEl.textContent = t("common.loading");
    if (changeEl) {
      changeEl.textContent = t("common.updating");
      changeEl.style.color = "";
    }
    try {
      const res = await fetch(
        `/api/stocks/candles?symbol=${encodeURIComponent(activeStockSymbol)}&range=${encodeURIComponent(activeStockRange)}&exchange=${encodeURIComponent(activeStockExchange)}`
      );
      const data = await res.json();
      if (loadId !== stockLoadSequence) return;
      if (!res.ok) throw new Error("Stock data is temporarily unavailable");

      const candles = data.candles || [];
      const isUp = data.change >= 0;
      const headerColor = isUp ? "#1E8E5A" : "#E05252";
      const sign = isUp ? "+" : "";
      const ticker = data.ticker || activeStockSymbol;
      const currency = symbolCurrency(ticker, data.currency);

      if (titleEl) titleEl.textContent = data.symbol;
      if (badgeEl) badgeEl.textContent = ticker.startsWith("^") ? "INDEX" : (data.exchange || activeStockExchange || "MARKET");
      if (priceEl) priceEl.textContent = formatMarketValue(data.currentPrice, currency);
      if (changeEl) {
        changeEl.textContent = `${sign}${formatMarketValue(data.change, currency)} (${sign}${data.changePercent}%)`;
        changeEl.style.color = headerColor;
      }

      const labels = candles.map((c) => {
        const d = new Date(c.time);
        return activeStockRange === "1D"
          ? d.toLocaleTimeString(getLocale(), { hour: "2-digit", minute: "2-digit", numberingSystem: "latn" })
          : formatSearchDate(iso(d));
      });

      // Floating bar [lowBody, highBody] for each candle
      const bodyRanges = candles.map((c) => {
        const lowBody = Math.min(c.open, c.close);
        const highBody = Math.max(c.open, c.close);
        // Ensure flat (doji) candles still render a visible horizontal tick
        return highBody === lowBody ? [lowBody, lowBody + 0.05] : [lowBody, highBody];
      });

      const candleColors = candles.map((c) =>
        c.close >= c.open ? "#1E8E5A" : "#E05252"
      );

      // Custom plugin to draw high-to-low wicks behind/through each candle body
      const wickPlugin = {
        id: "candlestickWicks",
        afterDatasetsDraw(chart) {
          const { ctx, scales } = chart;
          const meta = chart.getDatasetMeta(0);
          const yScale = scales.y;
          if (!meta || !yScale) return;

          ctx.save();
          ctx.lineWidth = 1.4;
          candles.forEach((c, idx) => {
            const bar = meta.data[idx];
            if (!bar) return;
            const yHigh = yScale.getPixelForValue(c.high);
            const yLow = yScale.getPixelForValue(c.low);
            ctx.strokeStyle = c.close >= c.open ? "#1E8E5A" : "#E05252";
            ctx.beginPath();
            ctx.moveTo(bar.x, yHigh);
            ctx.lineTo(bar.x, yLow);
            ctx.stroke();
          });
          ctx.restore();
        },
      };

      if (stockChartInstance) {
        stockChartInstance.destroy();
      }

      stockChartInstance = new Chart(canvas.getContext("2d"), {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              label: `${data.symbol} OHLC`,
              data: bodyRanges,
              backgroundColor: candleColors,
              borderColor: candleColors,
              borderWidth: 1,
              borderSkipped: false,
              barPercentage: 0.65,
              categoryPercentage: 0.85,
            },
          ],
        },
        plugins: [wickPlugin],
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const c = candles[ctx.dataIndex];
                  if (!c) return "";
                  return [
                    ` Open:  ${formatMarketValue(c.open, currency)}`,
                    ` High:  ${formatMarketValue(c.high, currency)}`,
                    ` Low:   ${formatMarketValue(c.low, currency)}`,
                    ` Close: ${formatMarketValue(c.close, currency)}`,
                  ];
                },
              },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { maxTicksLimit: 5, font: { size: 10 } },
            },
            y: {
              position: "right",
              beginAtZero: false,
              grid: { color: "rgba(128, 128, 128, 0.14)" },
              ticks: {
                font: { size: 10 },
                callback: (val) => formatMarketValue(val, currency),
              },
            },
          },
        },
      });

      if (chartWrapEl) chartWrapEl.classList.remove("is-loading");
      if (Array.isArray(plots)) {
        plots.push(stockChartInstance);
      }
    } catch (err) {
      if (loadId !== stockLoadSequence) return;
      clearChart();
      if (chartWrapEl) chartWrapEl.classList.remove("is-loading");
      if (priceEl) priceEl.textContent = t("common.unavailable");
      if (changeEl) {
        changeEl.textContent = t("market.unavailable");
        changeEl.style.color = "#E05252";
      }
    }
  }

  if (formEl) {
    formEl.onsubmit = async (e) => {
      e.preventDefault();
      const query = inputEl?.value.trim().replace(/\s+/g, " ") || "";
      if (!query) return;
      clearTimeout(stockSearchTimer);
      const currentResults = stockSearchQuery === query ? stockSearchResults : [];
      hideSuggestions();
      try {
        const suggestions = currentResults.length ? currentResults : await searchMarket(query);
        if (suggestions.length) {
          await selectStock(suggestions[0]);
        } else {
          noStockMessage(query);
        }
      } catch {
        noStockMessage(query);
      }
    };
  }

  if (inputEl) {
    inputEl.oninput = () => {
      const query = inputEl.value.trim().replace(/\s+/g, " ");
      clearTimeout(stockSearchTimer);
      setMessage("");
      stockSearchResults = [];
      stockSearchQuery = "";
      if (query.length < 1) {
        hideSuggestions();
        return;
      }
      stockSearchTimer = setTimeout(async () => {
        try {
          const results = await searchMarket(query);
          if (query === inputEl.value.trim().replace(/\s+/g, " ")) {
            renderSuggestions(results, query);
            if (!results.length) noStockMessage(query);
          }
        } catch {
          if (query === inputEl.value.trim().replace(/\s+/g, " ")) {
            hideSuggestions();
            setMessage("Stock search is temporarily unavailable. Try again.");
          }
        }
      }, 300);
    };
    inputEl.onkeydown = async (event) => {
      if (event.key === "Escape") hideSuggestions();
    };
  }

  document.querySelectorAll("#stock-chips button").forEach((btn) => {
    btn.onclick = () => {
      activeStockSymbol = btn.dataset.symbol;
      activeStockExchange = btn.dataset.exchange || "";
      if (inputEl) inputEl.value = "";
      hideSuggestions();
      setMessage("");
      syncButtons();
      loadChart();
    };
  });

  document.querySelectorAll("#stock-ranges button").forEach((btn) => {
    btn.onclick = () => {
      activeStockRange = btn.dataset.range;
      syncButtons();
      loadChart();
    };
  });

  if (formEl) {
    formEl.onfocusout = () => {
      setTimeout(() => {
        if (!formEl.contains(document.activeElement)) hideSuggestions();
      }, 0);
    };
  }

  syncButtons();
  await loadChart();
}