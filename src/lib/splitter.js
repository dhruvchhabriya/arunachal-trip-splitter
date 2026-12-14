/**
 * Core integer-paisa splitting and trip balance calculation helpers.
 * All monetary amounts are stored and calculated in integer paise (1 INR = 100 paise)
 * to eliminate IEEE-754 floating-point rounding drift.
 */

const MAX_SAFE_PAISE = 1_000_000_000; // ₹1,00,00,000 upper sanity bound
const INDIAN_COMMA_GROUPED_RE = /^[1-9]\d?(?:,\d{2})*,\d{3}(?:\.\d*)?$/;
const PLAIN_RUPEE_RE = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

/**
 * Adds two integer paisa values and enforces Number.isSafeInteger on the result.
 *
 * @param {number} a
 * @param {number} b
 * @param {string} context
 * @returns {number}
 */
function safeAddPaise(a, b, context) {
  const sum = a + b;
  if (!Number.isSafeInteger(sum)) {
    throw new Error(`${context} exceeds JavaScript safe integer limit`);
  }
  return sum;
}

/**
 * Parses a rupee value (string or finite number) into exact integer paise
 * without using floating-point multiplication.
 *
 * When commas are present in string inputs, valid Indian comma grouping
 * (e.g. "1,000", "1,00,000", "12,34,567.89") is enforced before stripping commas.
 *
 * @param {string | number} input
 * @returns {number} Non-negative integer paise
 */
export function parseRupeesToPaise(input) {
  if (typeof input === "number") {
    if (!Number.isFinite(input)) {
      throw new Error("Rupee amount must be a finite number");
    }
    if (input < 0) {
      throw new Error("Rupee amount cannot be negative");
    }
    if (input > MAX_SAFE_PAISE / 100) {
      throw new Error("Rupee amount exceeds supported integer limit");
    }
    return parseRupeesToPaise(input.toString());
  }

  if (typeof input !== "string") {
    throw new Error("Rupee amount must be a string or number");
  }

  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error("Rupee amount is required");
  }
  if (trimmed.startsWith("-") || /^₹\s*-/.test(trimmed)) {
    throw new Error("Rupee amount cannot be negative");
  }

  const withoutSymbol = trimmed.replace(/^₹\s*/, "");
  if (!withoutSymbol) {
    throw new Error("Rupee amount is required");
  }

  // Validate Indian comma grouping before removing commas so malformed placements fail.
  if (withoutSymbol.includes(",")) {
    if (!/^[\d,]+(?:\.\d*)?$/.test(withoutSymbol)) {
      throw new Error(`Invalid rupee amount format: "${input}"`);
    }
    if (!INDIAN_COMMA_GROUPED_RE.test(withoutSymbol)) {
      throw new Error(`Invalid Indian comma grouping in rupee amount: "${input}"`);
    }
  } else if (!PLAIN_RUPEE_RE.test(withoutSymbol)) {
    throw new Error(`Invalid rupee amount format: "${input}"`);
  }

  const cleaned = withoutSymbol.replace(/,/g, "");
  const [wholePartRaw = "0", fracPartRaw = ""] = cleaned.split(".");
  if (fracPartRaw.length > 2) {
    throw new Error("Rupee amount cannot have more than 2 decimal places");
  }

  const wholePart = wholePartRaw === "" ? "0" : wholePartRaw;
  const fracPart = fracPartRaw.padEnd(2, "0");

  const paise = Number(wholePart) * 100 + Number(fracPart);
  if (!Number.isSafeInteger(paise) || paise > MAX_SAFE_PAISE) {
    throw new Error("Rupee amount exceeds supported integer limit");
  }

  return paise;
}

/**
 * Formats integer paise as an INR string (e.g. 40000 -> "₹400", 3334 -> "₹33.34").
 *
 * @param {number} paise
 * @param {{ alwaysShowDecimals?: boolean }} [options]
 * @returns {string}
 */
export function formatPaiseToRupees(paise, { alwaysShowDecimals = false } = {}) {
  if (!Number.isSafeInteger(paise)) {
    throw new Error("Paise amount must be a safe integer");
  }

  const sign = paise < 0 ? "-" : "";
  const absPaise = Math.abs(paise);
  const rupees = Math.trunc(absPaise / 100);
  const remPaise = absPaise % 100;

  const formattedRupees = rupees.toLocaleString("en-IN");
  if (remPaise === 0 && !alwaysShowDecimals) {
    return `${sign}₹${formattedRupees}`;
  }

  return `${sign}₹${formattedRupees}.${String(remPaise).padStart(2, "0")}`;
}

/**
 * Validates that a list contains unique, non-empty string participant IDs.
 *
 * @param {unknown} participantIds
 * @param {string} label
 * @returns {string[]}
 */
function assertUniqueParticipantIds(participantIds, label) {
  if (!Array.isArray(participantIds) || participantIds.length === 0) {
    throw new Error(`${label} must be a non-empty array of participant IDs`);
  }

  const seen = new Set();
  const normalized = [];
  for (const id of participantIds) {
    if (typeof id !== "string" || id.trim() === "") {
      throw new Error(`${label} contains an invalid participant ID`);
    }
    if (seen.has(id)) {
      throw new Error(`${label} contains duplicate participant ID "${id}"`);
    }
    seen.add(id);
    normalized.push(id);
  }

  return normalized;
}

/**
 * Splits totalPaise across participantIds using exact integer division.
 * Returns a null-prototype dictionary so keys like "__proto__" and "constructor"
 * are stored safely as own data properties without prototype collisions.
 *
 * Any remainder (totalPaise % count) is allocated +1 paisa each to the first
 * `remainder` participants in the given order so shares always sum to totalPaise.
 *
 * @param {number} totalPaise
 * @param {string[]} participantIds
 * @returns {Record<string, number>}
 */
export function splitEquallyInPaise(totalPaise, participantIds) {
  if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0) {
    throw new Error("Total paise must be a positive safe integer");
  }

  const orderedIds = assertUniqueParticipantIds(participantIds, "participantIds");
  const count = orderedIds.length;
  const baseShare = Math.floor(totalPaise / count);
  const remainder = totalPaise % count;

  const shares = Object.create(null);
  orderedIds.forEach((id, index) => {
    shares[id] = baseShare + (index < remainder ? 1 : 0);
  });

  return shares;
}

/**
 * Splits totalPaise equally among a selected subset of trip participants.
 * Selected participants are ordered by tripParticipantIds so remainder paise
 * are assigned deterministically regardless of selection order.
 *
 * @param {number} totalPaise
 * @param {string[]} tripParticipantIds
 * @param {string[]} selectedParticipantIds
 * @returns {Record<string, number>}
 */
export function splitSubsetInPaise(
  totalPaise,
  tripParticipantIds,
  selectedParticipantIds
) {
  const orderedTripIds = assertUniqueParticipantIds(
    tripParticipantIds,
    "tripParticipantIds"
  );
  const selectedIds = assertUniqueParticipantIds(
    selectedParticipantIds,
    "selectedParticipantIds"
  );

  const tripSet = new Set(orderedTripIds);
  for (const id of selectedIds) {
    if (!tripSet.has(id)) {
      throw new Error(`Participant "${id}" does not belong to this trip`);
    }
  }

  const selectedSet = new Set(selectedIds);
  const deterministicSubset = orderedTripIds.filter((id) =>
    selectedSet.has(id)
  );

  return splitEquallyInPaise(totalPaise, deterministicSubset);
}

/**
 * Computes per-participant totals and net balances for a trip.
 * Uses each expense's `shares` map as the single authoritative source of truth.
 *
 * @param {Array<{ id: string, name: string }>} participants
 * @param {Array<{ id?: string, paidById: string, totalPaise: number, shares: Record<string, number> }>} expenses
 * @param {Array<{ fromParticipantId: string, toParticipantId: string, amountPaise: number }>} [settlements]
 * @returns {{ totalTripPaise: number, balances: Array<{ participantId: string, name: string, paidPaise: number, sharePaise: number, rawNetPaise: number, settlementSentPaise: number, settlementReceivedPaise: number, netPaise: number, status: "GETS_BACK" | "OWES" | "SETTLED" }> }}
 */
export function computeTripBalances(participants, expenses, settlements = []) {
  if (!Array.isArray(participants)) {
    throw new Error("participants must be an array");
  }
  if (!Array.isArray(expenses)) {
    throw new Error("expenses must be an array");
  }
  if (!Array.isArray(settlements)) {
    throw new Error("settlements must be an array");
  }

  const ledger = new Map();
  for (const participant of participants) {
    if (
      !participant ||
      typeof participant.id !== "string" ||
      participant.id.trim() === "" ||
      typeof participant.name !== "string" ||
      participant.name.trim() === ""
    ) {
      throw new Error("Each participant must have a valid id and name");
    }
    if (ledger.has(participant.id)) {
      throw new Error(`Duplicate participant ID "${participant.id}"`);
    }

    ledger.set(participant.id, {
      participantId: participant.id,
      name: participant.name,
      paidPaise: 0,
      sharePaise: 0,
      settlementSentPaise: 0,
      settlementReceivedPaise: 0,
    });
  }

  let totalTripPaise = 0;

  for (const expense of expenses) {
    if (!expense || typeof expense !== "object") {
      throw new Error("Each expense must be an object");
    }
    if (typeof expense.paidById !== "string" || !ledger.has(expense.paidById)) {
      const label = typeof expense.paidById === "string" ? expense.paidById : "";
      throw new Error(`Expense payer "${label}" is not in this trip`);
    }
    if (!Number.isSafeInteger(expense.totalPaise) || expense.totalPaise <= 0) {
      throw new Error("Expense totalPaise must be a positive safe integer");
    }
    if (
      !expense.shares ||
      typeof expense.shares !== "object" ||
      Array.isArray(expense.shares)
    ) {
      throw new Error("Expense shares must be a participant-to-paise map");
    }
    const sharesProto = Object.getPrototypeOf(expense.shares);
    if (sharesProto !== Object.prototype && sharesProto !== null) {
      throw new Error("Expense shares must be a participant-to-paise map");
    }

    totalTripPaise = safeAddPaise(
      totalTripPaise,
      expense.totalPaise,
      "totalTripPaise"
    );
    const payerEntry = ledger.get(expense.paidById);
    payerEntry.paidPaise = safeAddPaise(
      payerEntry.paidPaise,
      expense.totalPaise,
      "Participant paidPaise"
    );

    let shareSum = 0;
    for (const [participantId, sharePaise] of Object.entries(expense.shares)) {
      if (!ledger.has(participantId)) {
        throw new Error(
          `Expense share participant "${participantId}" is not in this trip`
        );
      }
      if (!Number.isSafeInteger(sharePaise) || sharePaise < 0) {
        throw new Error(
          `Share for participant "${participantId}" must be a non-negative safe integer`
        );
      }
      const shareEntry = ledger.get(participantId);
      shareEntry.sharePaise = safeAddPaise(
        shareEntry.sharePaise,
        sharePaise,
        "Participant sharePaise"
      );
      shareSum = safeAddPaise(shareSum, sharePaise, "Expense share sum");
    }

    if (shareSum !== expense.totalPaise) {
      throw new Error(
        `Expense shares sum (${shareSum}) does not match totalPaise (${expense.totalPaise})`
      );
    }
  }

  for (const settlement of settlements) {
    if (!settlement || typeof settlement !== "object") {
      throw new Error("Each settlement must be an object");
    }
    if (
      typeof settlement.fromParticipantId !== "string" ||
      !ledger.has(settlement.fromParticipantId)
    ) {
      const label =
        typeof settlement.fromParticipantId === "string"
          ? settlement.fromParticipantId
          : "";
      throw new Error(`Settlement sender "${label}" is not in this trip`);
    }
    if (
      typeof settlement.toParticipantId !== "string" ||
      !ledger.has(settlement.toParticipantId)
    ) {
      const label =
        typeof settlement.toParticipantId === "string"
          ? settlement.toParticipantId
          : "";
      throw new Error(`Settlement receiver "${label}" is not in this trip`);
    }
    if (settlement.fromParticipantId === settlement.toParticipantId) {
      throw new Error("Settlement sender and receiver cannot be the same participant");
    }
    if (!Number.isSafeInteger(settlement.amountPaise) || settlement.amountPaise <= 0) {
      throw new Error("Settlement amountPaise must be a positive safe integer");
    }

    const senderEntry = ledger.get(settlement.fromParticipantId);
    senderEntry.settlementSentPaise = safeAddPaise(
      senderEntry.settlementSentPaise,
      settlement.amountPaise,
      "Participant settlementSentPaise"
    );

    const receiverEntry = ledger.get(settlement.toParticipantId);
    receiverEntry.settlementReceivedPaise = safeAddPaise(
      receiverEntry.settlementReceivedPaise,
      settlement.amountPaise,
      "Participant settlementReceivedPaise"
    );
  }

  let netSum = 0;
  const balances = [];

  for (const entry of ledger.values()) {
    const rawNetPaise = entry.paidPaise - entry.sharePaise;
    if (!Number.isSafeInteger(rawNetPaise)) {
      throw new Error(
        "Participant rawNetPaise exceeds JavaScript safe integer limit"
      );
    }
    const settlementAdjustment =
      entry.settlementSentPaise - entry.settlementReceivedPaise;
    if (!Number.isSafeInteger(settlementAdjustment)) {
      throw new Error(
        "Participant settlementAdjustment exceeds JavaScript safe integer limit"
      );
    }
    const netPaise = safeAddPaise(
      rawNetPaise,
      settlementAdjustment,
      "Participant netPaise"
    );

    netSum = safeAddPaise(netSum, netPaise, "Trip net balance sum");

    let status = "SETTLED";
    if (netPaise > 0) status = "GETS_BACK";
    else if (netPaise < 0) status = "OWES";

    balances.push({
      participantId: entry.participantId,
      name: entry.name,
      paidPaise: entry.paidPaise,
      sharePaise: entry.sharePaise,
      rawNetPaise,
      settlementSentPaise: entry.settlementSentPaise,
      settlementReceivedPaise: entry.settlementReceivedPaise,
      netPaise,
      status,
    });
  }

  if (netSum !== 0) {
    throw new Error(`Invariant violation: trip net balances sum to ${netSum}, expected 0`);
  }

  return {
    totalTripPaise,
    balances,
  };
}
