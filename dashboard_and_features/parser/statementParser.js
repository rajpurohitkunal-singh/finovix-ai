const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};
const DATE_SOURCE =
  "(?:\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}|\\d{1,2}[ -][A-Za-z]{3,9}[ -]\\d{2,4})";
const DATE_AT_START = new RegExp("^\\s*(" + DATE_SOURCE + ")", "i");
const AMOUNT_TOKEN =
  /(?:₹|INR\s*)?[-+]?\(?\d[\d,]*(?:\.\d{1,2})?\)?\s*(?:DR|CR)?/gi;
const STATEMENT_MARKER =
  /\b(?:total\b|grand\s+total\b|opening\s+balance\b|closing\s+balance\b|available\s+balance\b|summary\b|page\s+\d+\b|end\s+of\s+statement\b)/i;
const STATEMENT_END_MARKER =
  /\b(?:total\b|grand\s+total\b|closing\s+balance\b|available\s+balance\b|summary\b|page\s+\d+\b|end\s+of\s+statement\b)/i;

function normalizedText(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}

function dateToIso(value) {
  const text = value.trim().replace(/\s+/g, " ");
  let day, month, year;
  const numeric = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(text);
  if (numeric) {
    [, day, month, year] = numeric;
  } else {
    const named = /^(\d{1,2})[ -]([A-Za-z]{3,9})[ -](\d{2,4})$/.exec(text);
    if (!named) return null;
    day = named[1];
    month = MONTHS[named[2].slice(0, 3).toLowerCase()];
    year = named[3];
    if (!month) return null;
  }
  day = Number(day);
  month = Number(month);
  year = Number(year);
  if (year < 100) year += year < 70 ? 2000 : 1900;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function amountValue(raw) {
  let text = String(raw || "").replace(/(?:₹|INR)/gi, "").trim();
  const isNegative = /^\s*\(/.test(text) || /^\s*-/.test(text);
  text = text.replace(/[(),\s]/g, "").replace(/^[+-]/, "").replace(/(?:DR|CR)$/i, "");
  const amount = Number(text);
  return Number.isFinite(amount) ? (isNegative ? -amount : amount) : null;
}

function itemsToRows(items, pageHeight) {
  const positioned = items
    .filter((item) => typeof item?.str === "string" && item.str.trim())
    .map((item) => ({
      text: normalizedText(item.str),
      x: Number(item.x) || 0,
      y: Number(item.y) || 0,
      width: Number(item.width) || 0,
    }))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const rows = [];
  for (const item of positioned) {
    let row = rows.at(-1);
    if (!row || Math.abs(row.y - item.y) > 3) {
      row = { y: item.y, items: [] };
      rows.push(row);
    }
    row.items.push(item);
  }
  return rows.map((row) => ({
    ...row,
    pageHeight,
    text: normalizedText(row.items.map((item) => item.text).join(" ")),
  }));
}

function isHeaderOrFooter(row) {
  const text = normalizedText(row.text).toLowerCase();
  return /^(?:page\s+\d+(?:\s+of\s+\d+)?|continued|statement of account|account statement|generated (?:on|at)|this is a computer generated|date\b.*(?:narration|description|particulars)|(?:transaction )?date\b.*(?:debit|withdrawal|credit|deposit|balance))/.test(text) ||
    /(?:customer care|registered office|computer generated statement|page\s+\d+\s+of\s+\d+)$/.test(text);
}

function inPageMargin(row) {
  return row.pageHeight > 0 &&
    (row.y < row.pageHeight * 0.055 || row.y > row.pageHeight * 0.94);
}

function chooseHeaderPosition(items, patterns) {
  const matches = [];
  for (const item of items) {
    for (let priority = 0; priority < patterns.length; priority++) {
      if (patterns[priority].test(item.text)) {
        matches.push({ x: item.x, priority });
        break;
      }
    }
  }
  matches.sort((a, b) => b.priority - a.priority);
  return matches[0]?.x;
}

function detectColumns(rows) {
  const header = rows.find((row) => {
    const text = row.text.toLowerCase();
    return /(?:date|value dt)/.test(text) &&
      /(?:narration|description|particulars|details|remarks)/.test(text);
  });
  if (!header) return {};
  const items = header.items;
  return {
    date: chooseHeaderPosition(items, [
      /(?:transaction|posting|txn)\s*date/i,
      /^date\b/i,
      /value\s*dt|value\s*date/i,
    ]),
    description: chooseHeaderPosition(items, [
      /narration|description|particulars|details|remarks/i,
    ]),
    debit: chooseHeaderPosition(items, [
      /withdrawal|debit|paid|dr\.?\b/i,
    ]),
    credit: chooseHeaderPosition(items, [
      /deposit|credit|received|cr\.?\b/i,
    ]),
    balance: chooseHeaderPosition(items, [/balance/i]),
    amount: chooseHeaderPosition(items, [/transaction amount|amount/i]),
  };
}

function columnsForRow(row, columns) {
  const starts = Object.entries(columns)
    .filter(([, x]) => Number.isFinite(x))
    .sort((a, b) => a[1] - b[1]);
  if (!starts.length) return {};
  const values = Object.fromEntries(starts.map(([name]) => [name, []]));
  for (const item of row.items) {
    const center = item.x + item.width / 2;
    let field = starts[0][0];
    for (const [name, x] of starts) {
      if (center >= x - 2) field = name;
      else break;
    }
    values[field].push(item.text);
  }
  return Object.fromEntries(
    Object.entries(values).map(([field, parts]) => [field, normalizedText(parts.join(" "))]),
  );
}

function amountTokens(text) {
  const matches = [...String(text || "").matchAll(AMOUNT_TOKEN)];
  return matches
    .map((match) => ({
      index: match.index,
      raw: match[0].trim(),
      value: amountValue(match[0]),
      marker: /\bDR\b/i.test(match[0]) ? "debit" : /\bCR\b/i.test(match[0]) ? "credit" : "",
    }))
    .filter((item) => item.value !== null);
}

function statementRowForTransactions(row) {
  const marker = STATEMENT_MARKER.exec(row.text);
  if (!marker) return row;
  let remaining = marker.index;
  let markerX = null;
  const items = [];
  for (const item of row.items) {
    if (markerX !== null) {
      if (Math.abs(item.x - markerX) > 2) items.push(item);
      continue;
    }
    if (remaining <= item.text.length) {
      markerX = item.x;
      const text = item.text.slice(0, remaining).trimEnd();
      if (text) {
        items.push({
          ...item,
          text,
          width: item.text.length ? item.width * text.length / item.text.length : 0,
        });
      }
    } else {
      items.push(item);
      remaining -= item.text.length + 1;
    }
  }
  return {
    ...row,
    items,
    text: normalizedText(items.map((item) => item.text).join(" ")),
  };
}

function inferredCategory(description, type) {
  const text = String(description || "").toLowerCase();
  if (type === "Income") {
    if (/salary|payroll|wage/.test(text)) return "Salary";
    if (/freelance|consult(?:ing)?/.test(text)) return "Freelance";
    if (/interest/.test(text)) return "Interest";
  }
  if (["rent", "maintenance", "society"].some((word) => text.includes(word))) return "Housing";
  if (["sip", "mutual fund", "zerodha", "groww", "nps", "ppf"].some((word) => text.includes(word))) return "Investments";
  if (["atm", "cash withdrawal"].some((word) => text.includes(word))) return "Cash";
  if ([
    "food", "swiggy", "zomato", "bigbasket", "blinkit", "zepto", "dmart",
    "reliance fresh", "grocery", "grocer", "restaurant", "cafe", "coffee", "dining",
  ].some((word) => text.includes(word))) return "Food";
  if ([
    "netflix", "spotify", "hotstar", "prime video", "bookmyshow",
    "movie", "entertainment", "subscription",
  ].some((word) => text.includes(word))) return "Entertainment";
  if ([
    "uber", "ola", "rapido", "metro", "irctc", "fuel", "petrol",
    "cab", "transport", "railway",
  ].some((word) => text.includes(word))) return "Transport";
  if (/school|college|education|course|tuition/.test(text)) return "Education";
  if ([
    "pharmacy", "apollo", "hospital", "clinic", "medical", "healthcare",
  ].some((word) => text.includes(word))) return "Healthcare";
  if ([
    "amazon", "myntra", "flipkart", "ajio", "shopping", "retail", "store",
  ].some((word) => text.includes(word))) return "Shopping";
  if ([
    "electricity", "gas", "water", "broadband", "recharge", "airtel",
    "vodafone", "bill", "utility", "internet", "mobile bill",
  ].some((word) => text.includes(word)) || /\bjio\b/i.test(text)) return "Bills";
  return "Others";
}

function transactionFromFields(row, date, layout, format) {
  const fields = columnsForRow(row, layout);
  const parsedDate = dateToIso(date);
  if (!parsedDate) return null;
  let description = fields.description || "";
  let amount = null;
  let type = "";

  const debit = amountValue(fields.debit);
  const credit = amountValue(fields.credit);
  if (debit !== null && Math.abs(debit) > 0) {
    amount = Math.abs(debit);
    type = "Expense";
  } else if (credit !== null && Math.abs(credit) > 0) {
    amount = Math.abs(credit);
    type = "Income";
  } else {
    const single = amountTokens(fields.amount || row.text.slice(row.text.indexOf(date) + date.length));
    const marked = single.find((item) => item.marker);
    const chosen = marked || single.at(-2) || single.at(-1);
    if (chosen) {
      amount = Math.abs(chosen.value);
      type = chosen.marker === "credit" || chosen.value < 0 ? "Income" : "Expense";
      if (!description) {
        const tail = row.text.slice(row.text.indexOf(date) + date.length).trim();
        description = tail.slice(0, Math.max(0, chosen.index)).trim();
      }
    }
  }

  if ((!description || !amount || !type) && format === "generic") {
    const generic = genericTransaction(row, date);
    if (generic) return generic;
  }
  if (!description || !amount || !type || !Number.isFinite(amount)) return null;
  description = normalizedText(description)
    .replace(/(?:₹|INR)?\s*[-+]?\(?\d[\d,]*(?:\.\d{1,2})?\)?\s*(?:DR|CR)?\s*$/i, "")
    .trim();
  if (!description) return null;
  const transactionType = type;
  return {
    title: description.slice(0, 90),
    category: inferredCategory(description, transactionType),
    amount: Math.round(amount * 100) / 100,
    date: parsedDate,
    type: transactionType,
    repeat: false,
  };
}

function genericTransaction(row, date) {
  const parsedDate = dateToIso(date);
  const dateMatch = DATE_AT_START.exec(row.text);
  if (!parsedDate || !dateMatch) return null;
  const tail = row.text.slice(dateMatch[0].length).trim();
  const tokens = amountTokens(tail);
  if (!tokens.length) return null;
  const marked = tokens.filter((token) => token.marker);
  let selected, type, descriptionEnd;
  if (marked.length) {
    selected = marked.at(-1);
    type = selected.marker === "credit" ? "Income" : "Expense";
    descriptionEnd = selected.index;
  } else if (tokens.length >= 3) {
    const [debit, credit] = tokens.slice(-3, -1);
    if (debit.value > 0) {
      selected = debit;
      type = "Expense";
    } else if (credit.value > 0) {
      selected = credit;
      type = "Income";
    }
    descriptionEnd = tokens.at(-3).index;
  } else {
    selected = tokens[tokens.length - 2] || tokens[0];
    type = selected.value < 0 ? "Income" : "Expense";
    descriptionEnd = selected.index;
  }
  const amount = Math.abs(selected?.value ?? 0);
  const description = normalizedText(tail.slice(0, descriptionEnd))
    .replace(/(?:₹|INR)\s*$/i, "")
    .trim();
  if (!description || !amount) return null;
  return {
    title: description.slice(0, 90),
    category: inferredCategory(description, type),
    amount: Math.round(amount * 100) / 100,
    date: parsedDate,
    type,
    repeat: false,
  };
}

function parseHdfcRow(row, date, columns) {
  return transactionFromFields(row, date, columns, "hdfc") || genericTransaction(row, date);
}

function parseSbiRow(row, date, columns) {
  return transactionFromFields(row, date, columns, "sbi") || genericTransaction(row, date);
}

function parseIciciRow(row, date, columns) {
  return transactionFromFields(row, date, columns, "icici") || genericTransaction(row, date);
}

function parseGenericRow(row, date, columns) {
  return transactionFromFields(row, date, columns, "generic");
}

function detectFormat(text) {
  if (/\bhdfc(?: bank)?\b/i.test(text)) return "HDFC";
  if (/\bstate bank of india\b|\bsbi\b/i.test(text)) return "SBI";
  if (/\bicici(?: bank)?\b/i.test(text)) return "ICICI";
  return "Generic";
}

function findStatementBalance(rows, label) {
  return findStatementAmount(rows, label, false);
}

function findStatementAmount(rows, label, absolute = true) {
  for (const row of rows) {
    const match = label.exec(row.text);
    if (!match) continue;
    const next = amountTokens(row.text.slice(match.index + match[0].length))[0]?.value;
    if (Number.isFinite(next)) return absolute ? Math.abs(next) : next;
  }
  return null;
}

export function parseStatementText(pages) {
  const pageRows = pages.map((page) => itemsToRows(page.items || [], Number(page.height) || 0));
  const fullText = pageRows.flat().map((row) => row.text).join("\n");
  const format = detectFormat(fullText);
  const parseRow = format === "HDFC" ? parseHdfcRow
    : format === "SBI" ? parseSbiRow
      : format === "ICICI" ? parseIciciRow
        : parseGenericRow;
  const transactions = [];
  const statementRows = [];
  for (const currentPageRows of pageRows) {
    const columns = detectColumns(currentPageRows);
    let active = null;
    let stopped = false;
    let seenTransaction = false;
    for (const sourceRow of currentPageRows) {
      const text = normalizedText(sourceRow.text);
      const opening = /\bopening balance\b/i.test(text);
      const closing = /\b(?:closing|available) balance\b/i.test(text);
      const total = /\b(?:total\b|grand\s+total\b)/i.test(text);
      const summary = /\b(?:summary\b|end of statement|page\s+\d+\b)\b/i.test(text);
      if (opening || closing || total) statementRows.push(sourceRow);

      if (stopped) continue;
      if (opening && seenTransaction) {
        active = null;
        stopped = true;
        continue;
      }
      const dateAtStart = DATE_AT_START.test(text);
      if (summary || ((closing || total) && !dateAtStart)) {
        active = null;
        stopped = true;
        continue;
      }
      if (opening || isHeaderOrFooter(sourceRow) ||
          inPageMargin(sourceRow) && !DATE_AT_START.test(text)) {
        active = null;
        continue;
      }

      const row = { ...statementRowForTransactions(sourceRow), columns };
      const dateMatch = DATE_AT_START.exec(row.text);
      if (dateMatch) {
        seenTransaction = true;
        const transaction = parseRow(row, dateMatch[1], columns);
        if (transaction) {
          active = { transaction, y: sourceRow.y };
          transactions.push(transaction);
        } else {
          active = null;
        }
        if (STATEMENT_END_MARKER.test(sourceRow.text)) {
          active = null;
          stopped = true;
        }
      } else if (
        active &&
        !STATEMENT_MARKER.test(text) &&
        !amountTokens(text).length &&
        sourceRow.y >= active.y &&
        sourceRow.y - active.y <= 20
      ) {
        const continuation = normalizedText(text);
        if (continuation) {
          active.transaction.title = normalizedText(
            active.transaction.title + " " + continuation,
          ).slice(0, 90);
          active.y = sourceRow.y;
        }
      } else {
        active = null;
      }
    }
  }

  const openingBalance = findStatementBalance(statementRows, /\bopening balance\b/i);
  const closingBalance = findStatementBalance(statementRows, /\b(?:closing|available) balance\b/i);
  const totalWithdrawals = findStatementAmount(statementRows, /\btotal\s+withdrawals?\b/i);
  const totalDeposits = findStatementAmount(statementRows, /\btotal\s+deposits?\b/i);
  const totalDebits = transactions
    .filter((transaction) => transaction.type === "Expense")
    .reduce((sum, transaction) => sum + transaction.amount, 0);
  const totalCredits = transactions
    .filter((transaction) => transaction.type === "Income")
    .reduce((sum, transaction) => sum + transaction.amount, 0);
  const checks = [];
  if (totalWithdrawals !== null) checks.push(Math.abs(totalWithdrawals - totalDebits) <= 0.02);
  if (totalDeposits !== null) checks.push(Math.abs(totalDeposits - totalCredits) <= 0.02);
  if (openingBalance !== null && closingBalance !== null) {
    checks.push(Math.abs(openingBalance + totalCredits - totalDebits - closingBalance) <= 0.02);
  }
  const totalsMatch = checks.length ? checks.every(Boolean) : null;
  return {
    transactions,
    format,
    openingBalance,
    closingBalance,
    totalWithdrawals,
    totalDeposits,
    totalDebits: Math.round(totalDebits * 100) / 100,
    totalCredits: Math.round(totalCredits * 100) / 100,
    totalsMatch,
    hasReadableText: fullText.trim().length > 0,
  };
}
