import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import PDFDocument from "pdfkit";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { parseStatementText } from "./statementParser.js";

function createDummyStatement(options = {}) {
  return new Promise((resolve, reject) => {
    const document = new PDFDocument({
      size: "A4",
      margin: 0,
      ...options,
    });
    const chunks = [];
    document.on("data", (chunk) => chunks.push(chunk));
    document.on("error", reject);
    document.on("end", () => resolve(Buffer.concat(chunks)));
    const text = (x, y, value) =>
      document.font("Courier").fontSize(9).text(value, x, y, { lineBreak: false });
    const header = (y) => {
      text(40, y, "Date");
      text(130, y, "Narration");
      text(300, y, "Withdrawal Amt");
      text(420, y, "Deposit Amt");
      text(520, y, "Balance");
    };

    text(40, 28, "HDFC BANK");
    text(40, 45, "MAYA SHAH");
    header(88);
    text(40, 118, "Opening Balance");
    text(520, 118, "1,00,000.00");
    text(40, 148, "12/03/2026");
    text(130, 148, "Coffee shop");
    text(300, 148, "1,200.00");
    text(520, 148, "98,800.00");
    text(130, 163, "Central branch");
    text(40, 190, "13-Mar-26");
    text(130, 190, "Salary");
    text(420, 190, "5,000.00");
    text(520, 190, "1,03,800.00");

    document.addPage();
    text(40, 28, "HDFC BANK");
    header(88);
    text(40, 145, "14 Mar 2026");
    text(130, 145, "Taxi ride Total Withdrawals: 2,000.00 Total Deposits: 5,000.00");
    text(300, 145, "800.00");
    text(520, 145, "1,03,000.00");
    text(40, 220, "Closing Balance");
    text(520, 220, "1,03,000.00");
    text(500, 780, "Page 2 of 2");
    document.end();
  });
}

async function parsePdf(buffer, password) {
  const task = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    ...(password ? { password } : {}),
    standardFontDataUrl:
      fileURLToPath(new URL("../node_modules/pdfjs-dist/standard_fonts/", import.meta.url)) + "/",
    isEvalSupported: false,
  });
  const document = await task.promise;
  const pages = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const page = await document.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    pages.push({
      height: viewport.height,
      items: content.items.map((item) => {
        const transform = pdfjs.Util.transform(viewport.transform, item.transform);
        return {
          str: item.str,
          x: transform[4],
          y: transform[5],
          width: item.width,
        };
      }),
    });
  }
  await document.destroy();
  return parseStatementText(pages);
}

test("parses a generated two-page HDFC statement and skips its repeated headings", async () => {
  const parsed = await parsePdf(await createDummyStatement());
  assert.equal(parsed.format, "HDFC");
  assert.equal(parsed.transactions.length, 3);
  assert.equal(parsed.transactions[0].title, "Coffee shop Central branch");
  assert.equal(parsed.transactions[0].date, "2026-03-12");
  assert.equal(parsed.transactions[0].amount, 1200);
  assert.equal(parsed.transactions[0].type, "Expense");
  assert.equal(parsed.transactions[1].date, "2026-03-13");
  assert.equal(parsed.transactions[1].type, "Income");
  assert.equal(parsed.transactions[2].title, "Taxi ride");
  assert.equal(parsed.totalDebits, 2000);
  assert.equal(parsed.totalCredits, 5000);
  assert.equal(parsed.totalWithdrawals, 2000);
  assert.equal(parsed.totalDeposits, 5000);
  assert.equal(parsed.totalsMatch, true);
});

test("unlocks a generated password-protected statement and rejects a wrong password", async () => {
  const protectedPdf = await createDummyStatement({
    userPassword: "fake-statement-pass",
    ownerPassword: "fake-owner-pass",
  });
  await assert.rejects(
    pdfjs.getDocument({ data: new Uint8Array(protectedPdf) }).promise,
    (error) => error.name === "PasswordException" && error.code === 1,
  );
  await assert.rejects(
    pdfjs.getDocument({
      data: new Uint8Array(protectedPdf),
      password: "wrong-password",
    }).promise,
    (error) => error.name === "PasswordException" && error.code === 2,
  );
  const parsed = await parsePdf(protectedPdf, "fake-statement-pass");
  assert.equal(parsed.transactions.length, 3);
  assert.equal(parsed.totalsMatch, true);
});

test("detects SBI, ICICI, and generic column layouts", () => {
  const cases = [
    ["STATE BANK OF INDIA", "SBI"],
    ["ICICI Bank", "ICICI"],
    ["Retail Bank", "Generic"],
  ];
  for (const [bank, expectedFormat] of cases) {
    const row = (y, cells) => cells.map(([x, str]) => ({
      x,
      y,
      width: str.length * 5,
      str,
    }));
    const parsed = parseStatementText([{
      height: 800,
      items: [
        ...row(30, [[10, bank]]),
        ...row(100, [
          [10, "Date"], [100, "Details"], [300, "Debit"],
          [410, "Credit"], [510, "Balance"],
        ]),
        ...row(150, [
          [10, "12 Mar 2026"], [100, "Bus ticket"],
          [300, "45.00"], [510, "955.00"],
        ]),
      ],
    }]);
    assert.equal(parsed.format, expectedFormat);
    assert.equal(parsed.transactions.length, 1);
    assert.equal(parsed.transactions[0].amount, 45);
    assert.equal(parsed.transactions[0].type, "Expense");
    assert.equal(parsed.transactions[0].date, "2026-03-12");
  }
});

test("categorizes common Indian transaction descriptions case-insensitively", () => {
  const cases = [
    ["monthly RENT payment", "Expense", "Housing"],
    ["ZERODHA SIP", "Expense", "Investments"],
    ["ATM CASH WITHDRAWAL", "Expense", "Cash"],
    ["BigBasket order", "Expense", "Food"],
    ["Airtel recharge", "Expense", "Bills"],
    ["Prime Video", "Expense", "Entertainment"],
    ["Rapido ride", "Expense", "Transport"],
    ["Apollo Pharmacy", "Expense", "Healthcare"],
    ["AJIO order", "Expense", "Shopping"],
    ["SALARY credit", "Income", "Salary"],
    ["INTEREST CREDIT", "Income", "Interest"],
  ];
  for (const [description, type, category] of cases) {
    const row = (y, cells) => cells.map(([x, str, width = 12]) => ({
      x,
      y,
      width,
      str,
    }));
    const parsed = parseStatementText([{
      height: 800,
      items: [
        ...row(100, [
          [10, "Date"], [100, "Description"], [300, "Debit"],
          [410, "Credit"], [510, "Balance"],
        ]),
        ...row(150, [
          [10, "12 Mar 2026", 50],
          [100, description, 100],
          [300, type === "Expense" ? "25.00" : ""],
          [410, type === "Income" ? "25.00" : ""],
          [510, "975.00"],
        ]),
      ],
    }]);
    assert.equal(parsed.transactions[0]?.category, category, description);
  }
});

test("validates the statement opening, transaction totals, and closing balance", () => {
  const row = (y, cells) => cells.map(([x, str, width = str.length * 5]) => ({
    x,
    y,
    width,
    str,
  }));
  const parsed = parseStatementText([{
    height: 800,
    items: [
      ...row(30, [[10, "HDFC BANK"]]),
      ...row(100, [
        [10, "Date"], [100, "Narration"], [300, "Withdrawal Amt"],
        [420, "Deposit Amt"], [520, "Balance"],
      ]),
      ...row(120, [[10, "Opening Balance"], [520, "1,00,000.00"]]),
      ...row(150, [
        [10, "12 Mar 2026"], [100, "Monthly rent"],
        [300, "10,000.00"], [520, "90,000.00"],
      ]),
      ...row(180, [
        [10, "13 Mar 2026"], [100, "Salary"],
        [420, "6,218.15"], [520, "96,218.15"],
      ]),
      ...row(220, [[10, "Total Withdrawals: 10,000.00 Total Deposits: 6,218.15"]]),
      ...row(240, [[10, "Closing Balance"], [520, "96,218.15"]]),
    ],
  }]);

  assert.equal(parsed.openingBalance, 100000);
  assert.equal(parsed.totalDebits, 10000);
  assert.equal(parsed.totalCredits, 6218.15);
  assert.equal(parsed.closingBalance, 96218.15);
  assert.equal(parsed.openingBalance + parsed.totalCredits - parsed.totalDebits, 96218.15);
  assert.equal(parsed.totalsMatch, true);
  assert.equal(parsed.transactions.length, 2);
});
