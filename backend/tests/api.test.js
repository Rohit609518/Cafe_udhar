const assert = require("assert");
const {
  roundCurrency,
  calculateEntryTotals,
  calculatePendingBalance,
  parseRecordDate,
  getDateRangeFromFilter,
  escapeCsvCell,
} = require("../utils/calculations");

console.log("Running My Cafe Ledger Backend Unit Tests...\n");

// 1. Entry Calculation Tests
{
  const result = calculateEntryTotals({
    teaCups: 12,
    coffeeCups: 5,
    teaPrice: 10,
    coffeePrice: 20,
  });
  assert.strictEqual(result.teaAmount, 120, "Tea amount should be 120");
  assert.strictEqual(result.coffeeAmount, 100, "Coffee amount should be 100");
  assert.strictEqual(result.totalAmount, 220, "Total amount should be 220");
  console.log("✓ Basic tea & coffee cup calculations passed");
}

// 2. Floating-point decimal precision Tests
{
  const result = calculateEntryTotals({
    teaCups: 3,
    coffeeCups: 7,
    teaPrice: 10.1,
    coffeePrice: 15.25,
  });
  assert.strictEqual(result.teaAmount, 30.3);
  assert.strictEqual(result.coffeeAmount, 106.75);
  assert.strictEqual(result.totalAmount, 137.05);
  console.log("✓ Decimal currency rounding calculations passed");
}

// 3. Pending Balance Tests
{
  assert.strictEqual(calculatePendingBalance(5000, 3200), 1800);
  assert.strictEqual(calculatePendingBalance(1500.5, 500.25), 1000.25);
  assert.strictEqual(calculatePendingBalance(1000, 1000), 0);
  assert.strictEqual(calculatePendingBalance(1000, 1200), -200);
  assert.strictEqual(roundCurrency(0.1 + 0.2), 0.3);
  console.log("✓ Pending balance and overpayment math passed");
}

// 4. Date parsing & UTC-noon stability Tests
{
  const parsed = parseRecordDate("2026-12-28");
  assert.strictEqual(parsed.toISOString(), "2026-12-28T12:00:00.000Z");
  assert.strictEqual(parseRecordDate("invalid-date"), null);
  console.log("✓ Timezone-safe date parsing passed");
}

// 5. Date filter range Tests
{
  const today = getDateRangeFromFilter({ filter: "today" });
  assert.strictEqual(today.filter, "today");
  assert.strictEqual(today.startDate, today.endDate);
  assert.ok(today.start < today.end);

  const thisMonth = getDateRangeFromFilter({ filter: "this_month" });
  assert.strictEqual(thisMonth.filter, "this_month");
  assert.ok(thisMonth.startDate.endsWith("-01"));

  const prevMonth = getDateRangeFromFilter({ filter: "previous_month" });
  assert.strictEqual(prevMonth.filter, "previous_month");
  assert.ok(prevMonth.end < thisMonth.start);

  const custom = getDateRangeFromFilter({
    filter: "custom",
    startDate: "2026-01-10",
    endDate: "2026-01-20",
  });
  assert.strictEqual(custom.startDate, "2026-01-10");
  assert.strictEqual(custom.endDate, "2026-01-20");

  assert.throws(() => {
    getDateRangeFromFilter({
      filter: "custom",
      startDate: "2026-02-10",
      endDate: "2026-01-10",
    });
  }, /Start date cannot be after end date/);

  const month = getDateRangeFromFilter({ month: "2026-02" });
  assert.strictEqual(month.startDate, "2026-02-01");
  assert.strictEqual(month.endDate, "2026-02-28");
  console.log("✓ Date filter ranges (today/this_month/previous_month/custom/month) passed");
}

// 6. CSV Escaping & Formula Injection Protection
{
  assert.strictEqual(escapeCsvCell("Acme Corp"), "Acme Corp");
  assert.strictEqual(escapeCsvCell('Coffee, "Hot"'), '"Coffee, ""Hot"""');
  assert.strictEqual(escapeCsvCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.strictEqual(escapeCsvCell("+123"), "'+123");
  assert.strictEqual(escapeCsvCell(null), "");
  console.log("✓ CSV escaping and formula-injection guard passed");
}

// 7. Express App & Route Protection Smoke Tests (without touching real DB)
async function testAppRoutes() {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = "test_secret_key_for_verification_123456";
  process.env.ALLOWED_ORIGINS = "http://localhost:5173";

  const { app } = require("../server");
  const http = require("http");

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Health endpoint
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.strictEqual(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.strictEqual(healthJson.status, "ok");
    console.log("✓ GET /api/health returns 200 ok");

    // Protected routes must reject unauthenticated requests with 401
    const protectedEndpoints = [
      "/api/auth/me",
      "/api/companies",
      "/api/entries",
      "/api/payments",
      "/api/reports/dashboard",
      "/api/reports/monthly",
      "/api/reports/export/csv",
    ];

    for (const endpoint of protectedEndpoints) {
      const res = await fetch(`${baseUrl}${endpoint}`);
      assert.strictEqual(res.status, 401, `${endpoint} should require JWT auth (401)`);
    }
    console.log("✓ All private API endpoints reject unauthenticated requests with 401");

    // Invalid token must return 401
    const badTokenRes = await fetch(`${baseUrl}/api/companies`, {
      headers: { Authorization: "Bearer invalid.jwt.token" },
    });
    assert.strictEqual(badTokenRes.status, 401);
    console.log("✓ Invalid JWT token rejected with 401");

    // Unauthorized CORS origin must return 403
    const corsRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: "https://evil-attacker.example.com" },
    });
    assert.strictEqual(corsRes.status, 403);
    console.log("✓ Unauthorized CORS origin blocked with 403");

    // Authorized CORS origin must succeed
    const okCorsRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: "http://localhost:5173" },
    });
    assert.strictEqual(okCorsRes.status, 200);
    assert.strictEqual(
      okCorsRes.headers.get("access-control-allow-origin"),
      "http://localhost:5173"
    );
    console.log("✓ Authorized CORS origin permitted");

    // Unknown route returns 404 JSON
    const notFoundRes = await fetch(`${baseUrl}/api/nonexistent-endpoint`);
    assert.strictEqual(notFoundRes.status, 404);
    const notFoundJson = await notFoundRes.json();
    assert.strictEqual(notFoundJson.success, false);
    console.log("✓ Unknown route returns structured 404 JSON");

    // Security headers present via helmet
    assert.ok(healthRes.headers.get("x-content-type-options") === "nosniff");
    console.log("✓ Helmet security headers present");

    // Mongoose model validation tests (offline, no DB write)
    const Entry = require("../models/Entry");
    const Payment = require("../models/Payment");
    const Company = require("../models/Company");
    const mongoose = require("mongoose");

    const fakeCompanyId = new mongoose.Types.ObjectId();

    const validEntry = new Entry({
      company: fakeCompanyId,
      date: parseRecordDate("2026-12-28"),
      teaCups: 8,
      coffeeCups: 4,
      teaPrice: 12,
      coffeePrice: 25,
    });
    await validEntry.validate();
    assert.strictEqual(validEntry.teaAmount, 96);
    assert.strictEqual(validEntry.coffeeAmount, 100);
    assert.strictEqual(validEntry.totalAmount, 196);
    console.log("✓ Entry model pre-validate hook calculates & snapshots prices accurately");

    // Zero cups should fail validation
    const zeroCupsEntry = new Entry({
      company: fakeCompanyId,
      teaCups: 0,
      coffeeCups: 0,
      teaPrice: 10,
      coffeePrice: 20,
    });
    await assert.rejects(() => zeroCupsEntry.validate(), /At least one tea cup or coffee cup/);
    console.log("✓ Entry model rejects zero-cup entries");

    // Invalid payment method should fail validation
    const badPayment = new Payment({
      company: fakeCompanyId,
      amount: 100,
      method: "Bitcoin",
    });
    await assert.rejects(() => badPayment.validate(), /Cash, UPI, or Bank/);
    console.log("✓ Payment model rejects invalid payment methods");

    // Valid company phone check
    const badCompany = new Company({
      name: "Test Co",
      phone: "abc-not-a-phone",
    });
    await assert.rejects(() => badCompany.validate(), /valid mobile number/);
    console.log("✓ Company model validates mobile number format");

    console.log("\nAll backend unit, security, model, and route tests PASSED! ✅");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

testAppRoutes().catch((err) => {
  console.error("\nTEST FAILED:", err);
  process.exit(1);
});
