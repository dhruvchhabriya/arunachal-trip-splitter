import test from "node:test";
import assert from "node:assert/strict";
import {
  parseRupeesToPaise,
  formatPaiseToRupees,
  splitEquallyInPaise,
  splitSubsetInPaise,
  computeTripBalances,
} from "../src/lib/splitter.js";

function nullProtoShares(entries) {
  const map = Object.create(null);
  for (const [id, paise] of entries) {
    map[id] = paise;
  }
  return map;
}

test("parseRupeesToPaise avoids floating-point drift on decimal strings and numbers", () => {
  // Classic IEEE-754 float trap: 19.99 * 100 === 1998.9999999999998
  assert.equal(parseRupeesToPaise("19.99"), 1999);
  assert.equal(parseRupeesToPaise(19.99), 1999);
  assert.equal(parseRupeesToPaise("100.1"), 10010);
  assert.equal(parseRupeesToPaise(".5"), 50);
  assert.equal(parseRupeesToPaise("  ₹1,110.25 "), 111025);
  assert.equal(parseRupeesToPaise("0"), 0);
  assert.equal(parseRupeesToPaise("0.00"), 0);
});

test("parseRupeesToPaise validates Indian comma grouping before removing commas", () => {
  assert.equal(parseRupeesToPaise("1,000"), 100000);
  assert.equal(parseRupeesToPaise("10,000"), 1000000);
  assert.equal(parseRupeesToPaise("1,00,000"), 10000000);
  assert.equal(parseRupeesToPaise("₹ 12,34,567.80"), 123456780);
  assert.equal(parseRupeesToPaise("1,00,00,000"), 1000000000);
  assert.equal(parseRupeesToPaise("100000"), 10000000);

  // International grouping and malformed comma placement must be rejected
  assert.throws(() => parseRupeesToPaise("1,2"), /Invalid Indian comma grouping/);
  assert.throws(() => parseRupeesToPaise("100,000"), /Invalid Indian comma grouping/);
  assert.throws(() => parseRupeesToPaise("1,234,567"), /Invalid Indian comma grouping/);
  assert.throws(() => parseRupeesToPaise("123,456.78"), /Invalid Indian comma grouping/);
  assert.throws(() => parseRupeesToPaise("1234,567"), /Invalid Indian comma grouping/);
  assert.throws(() => parseRupeesToPaise("1,00"), /Invalid Indian comma grouping/);
  assert.throws(() => parseRupeesToPaise("10,00"), /Invalid Indian comma grouping/);
  assert.throws(() => parseRupeesToPaise("1,2,3"), /Invalid Indian comma grouping/);
  assert.throws(() => parseRupeesToPaise("1,00,00"), /Invalid Indian comma grouping/);
  assert.throws(() => parseRupeesToPaise(",500"), /Invalid Indian comma grouping/);
  assert.throws(() => parseRupeesToPaise("500,"), /Invalid Indian comma grouping/);
  assert.throws(() => parseRupeesToPaise("1,,000"), /Invalid Indian comma grouping/);
  assert.throws(() => parseRupeesToPaise("0,500"), /Invalid Indian comma grouping/);
  assert.throws(() => parseRupeesToPaise("01,000"), /Invalid Indian comma grouping/);
  assert.throws(() => parseRupeesToPaise("10.5,0"), /Invalid rupee/);
  assert.throws(() => parseRupeesToPaise("1, 000"), /Invalid rupee/);
  assert.throws(() => parseRupeesToPaise(",.50"), /Invalid Indian comma grouping/);
});

test("parseRupeesToPaise rejects invalid, negative, and >2-decimal inputs", () => {
  assert.throws(() => parseRupeesToPaise(""), /required/);
  assert.throws(() => parseRupeesToPaise("   "), /required/);
  assert.throws(() => parseRupeesToPaise("₹"), /required/);
  assert.throws(() => parseRupeesToPaise("-10"), /negative/);
  assert.throws(() => parseRupeesToPaise("-₹1,000"), /negative/);
  assert.throws(() => parseRupeesToPaise("₹-10"), /negative/);
  assert.throws(() => parseRupeesToPaise(-1), /negative/);
  assert.throws(() => parseRupeesToPaise("10.125"), /more than 2 decimal/);
  assert.throws(() => parseRupeesToPaise("1,000.125"), /more than 2 decimal/);
  assert.throws(() => parseRupeesToPaise("abc"), /Invalid rupee/);
  assert.throws(() => parseRupeesToPaise("10..5"), /Invalid rupee/);
  assert.throws(() => parseRupeesToPaise(NaN), /finite number/);
  assert.throws(() => parseRupeesToPaise(Infinity), /finite number/);
  assert.throws(() => parseRupeesToPaise(1e21), /supported integer limit/);
  assert.throws(() => parseRupeesToPaise(null), /string or number/);
});

test("formatPaiseToRupees formats positive, negative, whole, and fractional paise", () => {
  assert.equal(formatPaiseToRupees(40000), "₹400");
  assert.equal(formatPaiseToRupees(40000, { alwaysShowDecimals: true }), "₹400.00");
  assert.equal(formatPaiseToRupees(111000), "₹1,110");
  assert.equal(formatPaiseToRupees(3334), "₹33.34");
  assert.equal(formatPaiseToRupees(-87400), "-₹874");
  assert.equal(formatPaiseToRupees(5), "₹0.05");
  assert.throws(() => formatPaiseToRupees(12.5), /safe integer/);
});

test("splitEquallyInPaise handles Stop 1 (₹400 among 4) and ₹100 among 3 without losing ₹0.01", () => {
  const stop1 = splitEquallyInPaise(40000, ["aarav", "bhavya", "charan", "diya"]);
  assert.deepEqual(
    stop1,
    nullProtoShares([
      ["aarav", 10000],
      ["bhavya", 10000],
      ["charan", 10000],
      ["diya", 10000],
    ])
  );

  // ₹100.00 (10000 paise) / 3 -> 3334, 3333, 3333 (exact sum = 10000)
  const oddSplit = splitEquallyInPaise(10000, ["p1", "p2", "p3"]);
  assert.deepEqual(
    oddSplit,
    nullProtoShares([
      ["p1", 3334],
      ["p2", 3333],
      ["p3", 3333],
    ])
  );
  assert.equal(
    Object.values(oddSplit).reduce((acc, v) => acc + v, 0),
    10000
  );

  // ₹0.05 (5 paise) / 7 -> 1, 1, 1, 1, 1, 0, 0
  const tinySplit = splitEquallyInPaise(5, ["a", "b", "c", "d", "e", "f", "g"]);
  assert.deepEqual(
    tinySplit,
    nullProtoShares([
      ["a", 1],
      ["b", 1],
      ["c", 1],
      ["d", 1],
      ["e", 1],
      ["f", 0],
      ["g", 0],
    ])
  );
});

test("splitSubsetInPaise handles Stop 2 (₹900 among 3 of 4) and deterministic remainder order", () => {
  const tripOrder = ["aarav", "bhavya", "charan", "diya"];

  const stop2 = splitSubsetInPaise(90000, tripOrder, ["diya", "bhavya", "charan"]);
  assert.deepEqual(
    stop2,
    nullProtoShares([
      ["bhavya", 30000],
      ["charan", 30000],
      ["diya", 30000],
    ])
  );

  // Regardless of selection order ["diya", "aarav", "charan"], Aarav comes first in tripOrder.
  const oddSubset = splitSubsetInPaise(10000, tripOrder, ["diya", "aarav", "charan"]);
  assert.deepEqual(
    oddSubset,
    nullProtoShares([
      ["aarav", 3334],
      ["charan", 3333],
      ["diya", 3333],
    ])
  );

  assert.throws(
    () => splitSubsetInPaise(10000, tripOrder, ["unknown"]),
    /does not belong/
  );
  assert.throws(
    () => splitEquallyInPaise(10000, ["aarav", "aarav"]),
    /duplicate/
  );
  assert.throws(() => splitEquallyInPaise(0, ["aarav"]), /positive safe integer/);
  assert.throws(() => splitEquallyInPaise(10000, []), /non-empty array/);
});

test("special participant IDs like __proto__ and constructor are handled safely without prototype issues", () => {
  const specialIds = ["__proto__", "constructor", "toString", "hasOwnProperty"];
  const originalToString = Object.prototype.toString;

  const equalShares = splitEquallyInPaise(10001, specialIds);
  assert.equal(Object.getPrototypeOf(equalShares), null);
  assert.equal(Object.hasOwn(equalShares, "__proto__"), true);
  assert.equal(Object.hasOwn(equalShares, "constructor"), true);
  assert.equal(equalShares["__proto__"], 2501);
  assert.equal(equalShares["constructor"], 2500);
  assert.equal(equalShares["toString"], 2500);
  assert.equal(equalShares["hasOwnProperty"], 2500);
  assert.equal(Object.prototype.toString, originalToString);
  assert.equal(Object.prototype.constructor, Object);
  assert.equal(({}).polluted, undefined);

  // Subset excluding special IDs must return undefined (never Object.prototype properties)
  const excludedSubset = splitSubsetInPaise(
    5000,
    ["__proto__", "constructor", "aarav"],
    ["aarav"]
  );
  assert.equal(excludedSubset["__proto__"], undefined);
  assert.equal(excludedSubset["constructor"], undefined);
  assert.equal(excludedSubset["aarav"], 5000);

  // Subset ordering works deterministically with special IDs
  const orderedSubset = splitSubsetInPaise(
    10001,
    ["__proto__", "constructor", "aarav"],
    ["constructor", "__proto__"]
  );
  assert.equal(orderedSubset["__proto__"], 5001);
  assert.equal(orderedSubset["constructor"], 5000);

  // computeTripBalances works with special IDs from split helpers and JSON.parse
  const participants = [
    { id: "__proto__", name: "Proto" },
    { id: "constructor", name: "Constructor" },
    { id: "toString", name: "ToString" },
  ];
  const parsedShares = JSON.parse('{"__proto__": 3000, "constructor": 7000}');

  const result = computeTripBalances(
    participants,
    [
      {
        paidById: "__proto__",
        totalPaise: 9000,
        shares: splitEquallyInPaise(9000, ["__proto__", "constructor", "toString"]),
      },
      {
        paidById: "constructor",
        totalPaise: 10000,
        shares: parsedShares,
      },
    ],
    [{ fromParticipantId: "toString", toParticipantId: "__proto__", amountPaise: 1000 }]
  );

  assert.equal(result.totalTripPaise, 19000);
  const byId = new Map(result.balances.map((b) => [b.participantId, b]));
  assert.equal(byId.get("__proto__").paidPaise, 9000);
  assert.equal(byId.get("__proto__").sharePaise, 6000);
  assert.equal(byId.get("__proto__").netPaise, 2000);
  assert.equal(byId.get("constructor").paidPaise, 10000);
  assert.equal(byId.get("constructor").sharePaise, 10000);
  assert.equal(byId.get("constructor").netPaise, 0);
  assert.equal(byId.get("toString").sharePaise, 3000);
  assert.equal(byId.get("toString").netPaise, -2000);

  // Modified prototype on expense.shares must be rejected by prototype validation
  assert.throws(
    () =>
      computeTripBalances(
        [{ id: "a", name: "A" }],
        [{ paidById: "a", totalPaise: 5000, shares: { __proto__: { a: 5000 } } }]
      ),
    /participant-to-paise map/
  );
  assert.throws(
    () =>
      computeTripBalances(
        [{ id: "a", name: "A" }],
        [{ paidById: "a", totalPaise: 5000, shares: new Map([["a", 5000]]) }]
      ),
    /participant-to-paise map/
  );
});

test("computeTripBalances verifies core Arunachal Stops 1 & 2 and zero-sum invariant", () => {
  const participants = [
    { id: "aarav", name: "Aarav" },
    { id: "bhavya", name: "Bhavya" },
    { id: "charan", name: "Charan" },
    { id: "diya", name: "Diya" },
  ];
  const tripIds = participants.map((p) => p.id);

  const expenses = [
    {
      id: "exp-1",
      paidById: "aarav",
      totalPaise: 40000,
      shares: splitEquallyInPaise(40000, tripIds),
    },
    {
      id: "exp-2",
      paidById: "bhavya",
      totalPaise: 90000,
      shares: splitSubsetInPaise(90000, tripIds, ["bhavya", "charan", "diya"]),
    },
  ];

  const result = computeTripBalances(participants, expenses);
  assert.equal(result.totalTripPaise, 130000);

  const byId = new Map(result.balances.map((b) => [b.participantId, b]));
  assert.equal(byId.get("aarav").paidPaise, 40000);
  assert.equal(byId.get("aarav").sharePaise, 10000);
  assert.equal(byId.get("aarav").netPaise, 30000);
  assert.equal(byId.get("aarav").status, "GETS_BACK");

  assert.equal(byId.get("bhavya").paidPaise, 90000);
  assert.equal(byId.get("bhavya").sharePaise, 40000);
  assert.equal(byId.get("bhavya").netPaise, 50000);
  assert.equal(byId.get("bhavya").status, "GETS_BACK");

  assert.equal(byId.get("charan").paidPaise, 0);
  assert.equal(byId.get("charan").sharePaise, 40000);
  assert.equal(byId.get("charan").netPaise, -40000);
  assert.equal(byId.get("charan").status, "OWES");

  assert.equal(byId.get("diya").paidPaise, 0);
  assert.equal(byId.get("diya").sharePaise, 40000);
  assert.equal(byId.get("diya").netPaise, -40000);
  assert.equal(byId.get("diya").status, "OWES");

  const netSum = result.balances.reduce((acc, b) => acc + b.netPaise, 0);
  assert.equal(netSum, 0);
});

test("computeTripBalances enforces Number.isSafeInteger after aggregate additions", () => {
  const participants = [
    { id: "a", name: "A" },
    { id: "b", name: "B" },
    { id: "c", name: "C" },
    { id: "d", name: "D" },
  ];

  // 1. Valid multi-expense cumulative paidPaise, sharePaise & totalTripPaise right at MAX_SAFE_INTEGER
  const firstHalf = 5_000_000_000_000_000;
  const secondHalf = Number.MAX_SAFE_INTEGER - firstHalf;
  const maxSafeResult = computeTripBalances(participants, [
    { paidById: "a", totalPaise: firstHalf, shares: { b: firstHalf } },
    { paidById: "a", totalPaise: secondHalf, shares: { b: secondHalf } },
  ]);
  assert.equal(maxSafeResult.totalTripPaise, Number.MAX_SAFE_INTEGER);
  const maxById = new Map(maxSafeResult.balances.map((entry) => [entry.participantId, entry]));
  assert.equal(maxById.get("a").paidPaise, Number.MAX_SAFE_INTEGER);
  assert.equal(maxById.get("b").sharePaise, Number.MAX_SAFE_INTEGER);

  // Adding 1 more paisa to valid expenses overflows totalTripPaise
  assert.throws(
    () =>
      computeTripBalances(participants, [
        { paidById: "a", totalPaise: firstHalf, shares: { b: firstHalf } },
        { paidById: "a", totalPaise: secondHalf, shares: { b: secondHalf } },
        { paidById: "c", totalPaise: 1, shares: { b: 1 } },
      ]),
    /totalTripPaise exceeds JavaScript safe integer limit/
  );

  // 2. totalTripPaise overflow across two valid expenses paid by different participants
  assert.throws(
    () =>
      computeTripBalances(participants, [
        { paidById: "a", totalPaise: 5_000_000_000_000_000, shares: { b: 5_000_000_000_000_000 } },
        { paidById: "b", totalPaise: 5_000_000_000_000_000, shares: { a: 5_000_000_000_000_000 } },
      ]),
    /totalTripPaise exceeds JavaScript safe integer limit/
  );

  // 3. shareSum overflow inside one expense
  assert.throws(
    () =>
      computeTripBalances(participants, [
        { paidById: "a", totalPaise: 100, shares: { a: Number.MAX_SAFE_INTEGER, b: 1 } },
      ]),
    /Expense share sum exceeds JavaScript safe integer limit/
  );

  // 4. settlementSentPaise overflow across settlements
  assert.throws(
    () =>
      computeTripBalances(participants, [], [
        { fromParticipantId: "a", toParticipantId: "b", amountPaise: 5_000_000_000_000_000 },
        { fromParticipantId: "a", toParticipantId: "b", amountPaise: 5_000_000_000_000_000 },
      ]),
    /Participant settlementSentPaise exceeds JavaScript safe integer limit/
  );

  // 5. settlementReceivedPaise overflow across settlements from different senders
  assert.throws(
    () =>
      computeTripBalances(participants, [], [
        { fromParticipantId: "a", toParticipantId: "c", amountPaise: 5_000_000_000_000_000 },
        { fromParticipantId: "b", toParticipantId: "c", amountPaise: 5_000_000_000_000_000 },
      ]),
    /Participant settlementReceivedPaise exceeds JavaScript safe integer limit/
  );

  // 6. netPaise overflow when rawNetPaise + settlementAdjustment exceeds safe integer
  assert.throws(
    () =>
      computeTripBalances(
        participants,
        [{ paidById: "a", totalPaise: Number.MAX_SAFE_INTEGER, shares: { b: Number.MAX_SAFE_INTEGER } }],
        [{ fromParticipantId: "a", toParticipantId: "b", amountPaise: 10 }]
      ),
    /Participant netPaise exceeds JavaScript safe integer limit/
  );

  // 7. Intermediate netSum overflow while all individual netPaise values stay safe
  assert.throws(
    () =>
      computeTripBalances(participants, [], [
        { fromParticipantId: "a", toParticipantId: "c", amountPaise: 6_000_000_000_000_000 },
        { fromParticipantId: "b", toParticipantId: "d", amountPaise: 6_000_000_000_000_000 },
      ]),
    /Trip net balance sum exceeds JavaScript safe integer limit/
  );
});

test("computeTripBalances uses expense.shares authoritatively and rejects invalid expenses/settlements", () => {
  const participants = [
    { id: "a", name: "A" },
    { id: "b", name: "B" },
  ];

  // Even if items/mode metadata were attached, only expense.shares is read (never double-counted).
  const authoritativeCheck = computeTripBalances(participants, [
    {
      paidById: "a",
      totalPaise: 5000,
      mode: "ITEMIZED",
      items: [{ totalPaise: 5000 }],
      shares: { a: 2000, b: 3000 },
    },
  ]);
  assert.equal(authoritativeCheck.balances[0].sharePaise, 2000);
  assert.equal(authoritativeCheck.balances[1].sharePaise, 3000);
  assert.equal(authoritativeCheck.balances[0].netPaise, 3000);
  assert.equal(authoritativeCheck.balances[1].netPaise, -3000);

  // Mismatched shares sum must throw
  assert.throws(
    () =>
      computeTripBalances(participants, [
        { paidById: "a", totalPaise: 5000, shares: { a: 2000, b: 2999 } },
      ]),
    /does not match totalPaise/
  );

  // Unknown payer must throw
  assert.throws(
    () =>
      computeTripBalances(participants, [
        { paidById: "z", totalPaise: 5000, shares: { a: 5000 } },
      ]),
    /not in this trip/
  );

  // Self-settlement must throw
  assert.throws(
    () =>
      computeTripBalances(
        participants,
        [],
        [{ fromParticipantId: "a", toParticipantId: "a", amountPaise: 1000 }]
      ),
    /same participant/
  );
});
