"use client";

import { useMemo, useState } from "react";
import OdometerNumber from "@/components/OdometerNumber";
import {
  computeTripBalances,
  formatPaiseToRupees,
  parseRupeesToPaise,
  splitEquallyInPaise,
  splitSubsetInPaise,
} from "@/lib/splitter";

const SAMPLE_FRIENDS = [
  { id: "p-aarav", name: "Aarav" },
  { id: "p-bhavya", name: "Bhavya" },
  { id: "p-charan", name: "Charan" },
  { id: "p-diya", name: "Diya" },
];

const FRIEND_PALETTE = [
  { bar: "#38bdf8", pill: "bg-sky-400 text-slate-950" },
  { bar: "#818cf8", pill: "bg-indigo-400 text-slate-950" },
  { bar: "#22d3ee", pill: "bg-cyan-400 text-slate-950" },
  { bar: "#fbbf24", pill: "bg-amber-400 text-slate-950" },
  { bar: "#fb7185", pill: "bg-rose-400 text-slate-950" },
  { bar: "#a78bfa", pill: "bg-violet-400 text-slate-950" },
];

function buildSampleExpenses() {
  const allIds = SAMPLE_FRIENDS.map((f) => f.id);
  return [
    {
      id: "exp-1",
      title: "Tawang Roadside Momos",
      mode: "EQUAL",
      paidById: "p-aarav",
      totalPaise: 40000,
      shares: splitEquallyInPaise(40000, allIds),
    },
    {
      id: "exp-2",
      title: "Shared Sumo Cab",
      mode: "SUBSET",
      paidById: "p-bhavya",
      totalPaise: 90000,
      shares: splitSubsetInPaise(90000, allIds, ["p-bhavya", "p-charan", "p-diya"]),
    },
  ];
}

function createId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function getInitials(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function MomoTicketIllustration() {
  return (
    <svg
      viewBox="0 0 220 130"
      className="h-28 w-full"
      role="img"
      aria-label="Geometric illustration of trip snacks and rupee coin"
    >
      <rect
        x="8"
        y="12"
        width="134"
        height="104"
        rx="16"
        fill="#121e34"
        stroke="#243a61"
        strokeWidth="1.5"
      />
      <line
        x1="22"
        y1="56"
        x2="128"
        y2="56"
        stroke="#243a61"
        strokeWidth="1.5"
        strokeDasharray="4 4"
      />
      <rect x="24" y="26" width="54" height="10" rx="5" fill="#38bdf8" fillOpacity="0.9" />
      <rect x="24" y="40" width="84" height="6" rx="3" fill="#94a3b8" fillOpacity="0.4" />
      <rect x="24" y="68" width="44" height="7" rx="3.5" fill="#818cf8" fillOpacity="0.9" />
      <rect x="24" y="82" width="76" height="6" rx="3" fill="#94a3b8" fillOpacity="0.3" />
      <rect x="24" y="94" width="60" height="6" rx="3" fill="#94a3b8" fillOpacity="0.3" />

      {/* Warm Momo Plate & Sky Coin */}
      <circle
        cx="170"
        cy="64"
        r="36"
        fill="#0d172a"
        stroke="#38bdf8"
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />
      <ellipse cx="170" cy="78" rx="26" ry="8" fill="#1e3358" />
      <circle cx="158" cy="69" r="9" fill="#fde68a" />
      <circle cx="170" cy="65" r="9.5" fill="#fbbf24" />
      <circle cx="182" cy="69" r="9" fill="#fde68a" />
      <circle cx="192" cy="30" r="14" fill="#38bdf8" />
      <text
        x="192"
        y="35"
        textAnchor="middle"
        fill="#050b18"
        fontSize="14"
        fontWeight="800"
      >
        ₹
      </text>
    </svg>
  );
}

export default function TripSplitterApp() {
  const [friends, setFriends] = useState(SAMPLE_FRIENDS);
  const [expenses, setExpenses] = useState(() => buildSampleExpenses());
  const [filterFriendId, setFilterFriendId] = useState("ALL");

  const [friendName, setFriendName] = useState("");
  const [friendError, setFriendError] = useState("");

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [paidById, setPaidById] = useState(SAMPLE_FRIENDS[0].id);
  const [splitMode, setSplitMode] = useState("EQUAL");
  const [selectedIds, setSelectedIds] = useState(() =>
    SAMPLE_FRIENDS.map((f) => f.id)
  );
  const [expenseError, setExpenseError] = useState("");

  const friendIds = useMemo(() => friends.map((f) => f.id), [friends]);
  const friendMap = useMemo(
    () => new Map(friends.map((f, index) => [f.id, { ...f, index }])),
    [friends]
  );

  const activePaidById = friendMap.has(paidById)
    ? paidById
    : friends[0]?.id || "";

  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => friendMap.has(id)),
    [selectedIds, friendMap]
  );

  const effectiveFilterId =
    filterFriendId !== "ALL" && friendMap.has(filterFriendId)
      ? filterFriendId
      : "ALL";

  const summary = useMemo(() => {
    try {
      return computeTripBalances(friends, expenses);
    } catch {
      return { totalTripPaise: 0, balances: [] };
    }
  }, [friends, expenses]);

  const visibleExpenses = useMemo(() => {
    if (effectiveFilterId === "ALL") {
      return expenses;
    }
    return expenses.filter(
      (exp) =>
        exp.paidById === effectiveFilterId ||
        Object.hasOwn(exp.shares, effectiveFilterId)
    );
  }, [effectiveFilterId, expenses]);

  const splitPreview = useMemo(() => {
    if (friends.length === 0 || !amount.trim()) {
      return { shares: null, error: "" };
    }

    try {
      const paise = parseRupeesToPaise(amount);
      if (paise <= 0) {
        return { shares: null, error: "Amount must be greater than ₹0." };
      }

      const shares =
        splitMode === "EQUAL"
          ? splitEquallyInPaise(paise, friendIds)
          : splitSubsetInPaise(paise, friendIds, activeSelectedIds);

      return { shares, error: "" };
    } catch (err) {
      return {
        shares: null,
        error: err instanceof Error ? err.message : "Invalid amount",
      };
    }
  }, [activeSelectedIds, amount, friendIds, friends.length, splitMode]);

  function handleAddFriend(e) {
    e.preventDefault();
    const trimmed = friendName.trim();
    if (!trimmed) {
      setFriendError("Please enter a friend name.");
      return;
    }

    const exists = friends.some(
      (f) => f.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      setFriendError(`${trimmed} is already in this trip.`);
      return;
    }

    const added = { id: createId("f"), name: trimmed };
    setFriends((prev) => [...prev, added]);
    setSelectedIds((prev) => [...prev, added.id]);
    if (!activePaidById) {
      setPaidById(added.id);
    }
    setFriendName("");
    setFriendError("");
  }

  function handleRemoveFriend(id) {
    const usedInExpense = expenses.some(
      (exp) => exp.paidById === id || Object.hasOwn(exp.shares, id)
    );
    if (usedInExpense) {
      setFriendError("Delete expenses involving this friend before removing them.");
      return;
    }

    setFriends((prev) => prev.filter((f) => f.id !== id));
    setSelectedIds((prev) => prev.filter((item) => item !== id));
    if (filterFriendId === id) {
      setFilterFriendId("ALL");
    }
    setFriendError("");
  }

  function handleToggleFriend(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setExpenseError("");
  }

  function handleAddExpense(e) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setExpenseError("Please enter an expense title.");
      return;
    }
    if (friends.length === 0 || !activePaidById) {
      setExpenseError("Add at least one friend first.");
      return;
    }
    if (!amount.trim()) {
      setExpenseError("Please enter the bill amount.");
      return;
    }

    try {
      const totalPaise = parseRupeesToPaise(amount);
      if (totalPaise <= 0) {
        setExpenseError("Amount must be greater than ₹0.");
        return;
      }

      const shares =
        splitMode === "EQUAL"
          ? splitEquallyInPaise(totalPaise, friendIds)
          : splitSubsetInPaise(totalPaise, friendIds, activeSelectedIds);

      setExpenses((prev) => [
        {
          id: createId("exp"),
          title: trimmedTitle,
          mode: splitMode,
          paidById: activePaidById,
          totalPaise,
          shares,
        },
        ...prev,
      ]);

      setTitle("");
      setAmount("");
      setExpenseError("");
    } catch (err) {
      setExpenseError(err instanceof Error ? err.message : "Could not add expense.");
    }
  }

  function handleDeleteExpense(id) {
    setExpenses((prev) => prev.filter((exp) => exp.id !== id));
    setFriendError("");
  }

  function handleLoadSample() {
    setFriends(SAMPLE_FRIENDS);
    setExpenses(buildSampleExpenses());
    setPaidById(SAMPLE_FRIENDS[0].id);
    setSelectedIds(SAMPLE_FRIENDS.map((f) => f.id));
    setFilterFriendId("ALL");
    setFriendError("");
    setExpenseError("");
  }

  function handleClearExpenses() {
    setExpenses([]);
    setFilterFriendId("ALL");
    setFriendError("");
    setExpenseError("");
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Minimal Editorial Navbar */}
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-sky-400/35 bg-[#0d1526] text-sky-400 shadow-md shadow-black/30">
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 19h16" />
              <path d="m6 15 5-8 4 5 3-4 2 7" />
            </svg>
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-slate-50 sm:text-2xl">
              Arunachal Trip Splitter
            </h1>
            <p className="font-body text-xs font-normal text-slate-400">
              Shared group expenses calculated to the exact paisa
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleLoadSample}
            className="cursor-pointer rounded-full border border-sky-500/40 bg-[#0d1526] px-4 py-1.5 text-xs font-semibold text-sky-300 transition hover:border-sky-400 hover:bg-[#121e34]"
          >
            Load Sample Trip
          </button>
          <button
            type="button"
            onClick={handleClearExpenses}
            className="cursor-pointer rounded-full border border-[#1f3354] bg-[#0d1526] px-4 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-rose-400/50 hover:text-rose-300"
          >
            Clear Bills
          </button>
        </div>
      </header>

      {/* Top Bento Strip (3 Distinct Cards) */}
      <section className="mb-6 grid gap-4 lg:grid-cols-12">
        {/* Bento Card 1: Wallet Total & Proportional Spend Bar */}
        <div className="flex flex-col justify-between rounded-3xl border border-[#1b2b48] bg-[#0d1526] p-5 shadow-xl shadow-black/35 lg:col-span-5">
          <div>
            <span className="font-display inline-flex items-center rounded-full border border-sky-400/35 bg-sky-400/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
              Trip Wallet
            </span>
            <p className="font-body mt-3 text-xs font-medium text-slate-400">
              Total Group Expenditure
            </p>
            <p className="font-financial mt-1 text-4xl font-bold text-sky-400 sm:text-5xl">
              <OdometerNumber value={formatPaiseToRupees(summary.totalTripPaise)} />
            </p>
          </div>

          <div className="mt-5">
            <div className="font-body mb-1.5 flex items-center justify-between text-xs font-normal text-slate-400">
              <span>Out-of-Pocket Share by Friend</span>
              <span className="font-financial font-medium text-amber-300">
                {expenses.length} {expenses.length === 1 ? "bill" : "bills"}
              </span>
            </div>

            <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#070d19] p-0.5">
              {summary.totalTripPaise === 0 ? (
                <div className="h-full w-full rounded-full bg-[#172540]" />
              ) : (
                summary.balances.map((entry) => {
                  if (entry.paidPaise <= 0) return null;
                  const friendInfo = friendMap.get(entry.participantId);
                  const color =
                    FRIEND_PALETTE[(friendInfo?.index ?? 0) % FRIEND_PALETTE.length].bar;
                  const widthPct = (entry.paidPaise / summary.totalTripPaise) * 100;
                  return (
                    <div
                      key={entry.participantId}
                      title={`${entry.name}: paid ${formatPaiseToRupees(entry.paidPaise)}`}
                      className="h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
                      style={{ width: `${widthPct}%`, backgroundColor: color }}
                    />
                  );
                })
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1">
              {summary.balances.map((entry) => {
                const friendInfo = friendMap.get(entry.participantId);
                const dotColor =
                  FRIEND_PALETTE[(friendInfo?.index ?? 0) % FRIEND_PALETTE.length].bar;
                return (
                  <span
                    key={entry.participantId}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-300"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: dotColor }}
                    />
                    <span className="font-display font-medium">{entry.name}</span>{" "}
                    <span className="font-financial font-normal">
                      ({formatPaiseToRupees(entry.paidPaise)})
                    </span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bento Card 2: Interactive Net Pulse List */}
        <div className="rounded-3xl border border-[#1b2b48] bg-[#0d1526] p-5 shadow-xl shadow-black/35 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-50">
              Quick Balance Pulse
            </h2>
            {effectiveFilterId !== "ALL" && (
              <button
                type="button"
                onClick={() => setFilterFriendId("ALL")}
                className="cursor-pointer text-xs font-semibold text-sky-300 hover:underline"
              >
                Show all bills
              </button>
            )}
          </div>

          <div className="space-y-2">
            {summary.balances.map((entry) => {
              const friendInfo = friendMap.get(entry.participantId);
              const badgeTone =
                FRIEND_PALETTE[(friendInfo?.index ?? 0) % FRIEND_PALETTE.length].pill;
              const isSelected = effectiveFilterId === entry.participantId;
              const netLabel =
                entry.netPaise > 0
                  ? `+${formatPaiseToRupees(entry.netPaise)}`
                  : formatPaiseToRupees(entry.netPaise);
              const netColor =
                entry.status === "GETS_BACK"
                  ? "text-emerald-400"
                  : entry.status === "OWES"
                    ? "text-rose-400"
                    : "text-sky-300";

              return (
                <button
                  key={entry.participantId}
                  type="button"
                  onClick={() =>
                    setFilterFriendId((prev) =>
                      prev === entry.participantId ? "ALL" : entry.participantId
                    )
                  }
                  className={`flex w-full cursor-pointer items-center justify-between rounded-2xl border px-3 py-2 text-left transition ${
                    isSelected
                      ? "border-sky-400 bg-[#14233d]"
                      : "border-[#1b2b48] bg-[#111b2f] hover:border-[#2a4470]"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`font-display flex h-7 w-7 items-center justify-center rounded-xl text-[11px] font-bold ${badgeTone}`}
                    >
                      {getInitials(entry.name)}
                    </span>
                    <div>
                      <p className="font-display text-xs font-semibold text-slate-100">
                        {entry.name}
                      </p>
                      <p className="font-body text-[11px] font-normal text-slate-400">
                        {entry.status === "GETS_BACK"
                          ? "Gets back"
                          : entry.status === "OWES"
                            ? "Owes"
                            : "Settled"}
                      </p>
                    </div>
                  </div>

                  <span className={`font-financial text-sm font-bold ${netColor}`}>
                    <OdometerNumber value={netLabel} />
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bento Card 3: Playful Receipt & Momo Illustration + Counters */}
        <div className="flex flex-col justify-between rounded-3xl border border-[#1b2b48] bg-[#0d1526] p-5 shadow-xl shadow-black/35 lg:col-span-3">
          <div className="rounded-2xl border border-[#1b2b48] bg-[#080f1d] p-3">
            <MomoTicketIllustration />
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-[#1b2b48] bg-[#111b2f] px-3 py-2.5">
              <p className="font-display text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Friends
              </p>
              <p className="font-financial mt-0.5 text-xl font-bold text-slate-50">
                <OdometerNumber value={friends.length} />
              </p>
            </div>
            <div className="rounded-2xl border border-[#1b2b48] bg-[#111b2f] px-3 py-2.5">
              <p className="font-display text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Avg Share
              </p>
              <p className="font-financial mt-0.5 text-sm font-bold text-indigo-300 sm:text-base">
                <OdometerNumber
                  value={
                    friends.length > 0
                      ? formatPaiseToRupees(Math.round(summary.totalTripPaise / friends.length))
                      : "₹0"
                  }
                />
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Workspace: Ledger on Left, Composer on Right */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols): Receipt Feed + Detailed Balance Table */}
        <div className="space-y-6 lg:col-span-7">
          {/* Receipt-Style Expense Feed */}
          <section className="rounded-3xl border border-[#1b2b48] bg-[#0d1526] p-6 shadow-xl shadow-black/30">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-display text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                  Activity Feed
                </p>
                <h2 className="font-display mt-0.5 text-lg font-bold text-slate-50">
                  {effectiveFilterId === "ALL"
                    ? `All Expenses (${visibleExpenses.length})`
                    : `Bills with ${friendMap.get(effectiveFilterId)?.name} (${visibleExpenses.length})`}
                </h2>
              </div>

              {effectiveFilterId !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setFilterFriendId("ALL")}
                  className="cursor-pointer rounded-full border border-sky-500/40 bg-[#111b2f] px-3 py-1 text-xs font-medium text-sky-300 hover:border-sky-400"
                >
                  Clear filter
                </button>
              )}
            </div>

            {visibleExpenses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#243a61] bg-[#080f1d] p-6 text-center text-sm text-slate-400">
                No bills match this view yet. Add an expense on the right or reset the
                sample trip.
              </div>
            ) : (
              <div className="space-y-3.5">
                {visibleExpenses.map((expense) => {
                  const payer = friendMap.get(expense.paidById);
                  const payerTone =
                    FRIEND_PALETTE[(payer?.index ?? 0) % FRIEND_PALETTE.length].pill;

                  return (
                    <article
                      key={expense.id}
                      className="rounded-2xl border border-[#1b2b48] bg-[#111b2f] p-4 transition hover:border-[#2a4470]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <span
                            className={`font-display mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl text-xs font-bold ${payerTone}`}
                          >
                            {getInitials(payer?.name)}
                          </span>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-sm font-semibold text-slate-50">
                                {expense.title}
                              </h3>
                              <span
                                className={`font-display rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  expense.mode === "EQUAL"
                                    ? "bg-sky-500/15 text-sky-300"
                                    : "bg-indigo-500/15 text-indigo-300"
                                }`}
                              >
                                {expense.mode === "EQUAL" ? "Equal" : "Subset"}
                              </span>
                            </div>
                            <p className="font-body mt-0.5 text-xs font-normal text-slate-400">
                              Paid by{" "}
                              <strong className="font-display font-semibold text-slate-100">
                                {payer?.name}
                              </strong>{" "}
                              •{" "}
                              <span className="font-financial">
                                {Object.keys(expense.shares).length}
                              </span>{" "}
                              participants
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="font-financial text-lg font-bold text-sky-400">
                            {formatPaiseToRupees(expense.totalPaise)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteExpense(expense.id)}
                            className="cursor-pointer rounded-xl border border-[#243a61] bg-[#080f1d] px-2.5 py-1 text-xs font-semibold text-slate-400 transition hover:border-rose-400/50 hover:text-rose-300"
                          >
                            Delete
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-dashed border-[#243a61] pt-3">
                        {Object.entries(expense.shares).map(([id, paise]) => (
                          <span
                            key={id}
                            className="rounded-lg border border-[#1b2b48] bg-[#080f1d] px-2.5 py-1 text-xs text-slate-300"
                          >
                            <span className="font-display font-medium">
                              {friendMap.get(id)?.name}:
                            </span>{" "}
                            <strong className="font-financial font-semibold text-slate-50">
                              {formatPaiseToRupees(paise)}
                            </strong>
                          </span>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Formal Detailed Breakdown Table */}
          <section className="rounded-3xl border border-[#1b2b48] bg-[#0d1526] p-6 shadow-xl shadow-black/30">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="font-display text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
                  Summary Ledger
                </p>
                <h2 className="font-display mt-0.5 text-lg font-bold text-slate-50">
                  Paid vs. Actual Share
                </h2>
              </div>
              <span className="font-body text-xs font-normal text-slate-400">
                Exact paisa accounting
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="font-body w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#1b2b48] text-xs uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 pr-4 font-semibold">Friend</th>
                    <th className="py-2.5 pr-4 font-semibold">Paid</th>
                    <th className="py-2.5 pr-4 font-semibold">Actual Share</th>
                    <th className="py-2.5 text-right font-semibold">Net Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.balances.map((entry) => {
                    const netLabel =
                      entry.netPaise > 0
                        ? `+${formatPaiseToRupees(entry.netPaise)}`
                        : formatPaiseToRupees(entry.netPaise);
                    const netTone =
                      entry.status === "GETS_BACK"
                        ? "text-emerald-400"
                        : entry.status === "OWES"
                          ? "text-rose-400"
                          : "text-sky-300";

                    return (
                      <tr
                        key={entry.participantId}
                        className="border-b border-[#15223b] last:border-0"
                      >
                        <td className="font-display py-3 pr-4 font-semibold text-slate-100">
                          {entry.name}
                        </td>
                        <td className="font-financial py-3 pr-4 font-normal text-slate-300">
                          {formatPaiseToRupees(entry.paidPaise)}
                        </td>
                        <td className="font-financial py-3 pr-4 font-normal text-slate-300">
                          {formatPaiseToRupees(entry.sharePaise)}
                        </td>
                        <td className={`font-financial py-3 text-right font-bold ${netTone}`}>
                          {netLabel}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (5 cols): Expense Composer & Travelers Manager */}
        <aside className="space-y-6 lg:sticky lg:top-6 lg:col-span-5">
          {/* Expense Composer */}
          <section className="rounded-3xl border border-[#1b2b48] bg-[#0d1526] p-6 shadow-xl shadow-black/30">
            <p className="font-display text-[11px] font-semibold uppercase tracking-wider text-sky-400">
              Add Bill
            </p>
            <h2 className="font-display mt-0.5 text-lg font-bold text-slate-50">
              Record New Expense
            </h2>

            <form onSubmit={handleAddExpense} className="font-body mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  What was it for?
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setExpenseError("");
                  }}
                  placeholder="e.g. Homestay Dinner, Fuel, Momos"
                  maxLength={80}
                  className="w-full rounded-xl border border-[#1f3354] bg-[#080f1d] px-3.5 py-2.5 text-sm font-normal text-slate-100 placeholder-slate-500 outline-none transition focus:border-sky-400"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-300">
                    Total Amount (₹)
                  </label>
                  <div className="flex gap-1.5">
                    {["100", "400", "900"].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setAmount(preset);
                          setExpenseError("");
                        }}
                        className="font-financial cursor-pointer rounded-lg border border-[#1f3354] bg-[#111b2f] px-2 py-0.5 text-[11px] font-semibold text-slate-300 transition hover:border-sky-400/60 hover:text-sky-300"
                      >
                        ₹{preset}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setExpenseError("");
                  }}
                  placeholder="0.00"
                  className="font-financial w-full rounded-xl border border-[#1f3354] bg-[#080f1d] px-3.5 py-2.5 text-base font-semibold text-sky-300 placeholder-slate-600 outline-none transition focus:border-sky-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Who Paid?
                </label>
                <div className="flex flex-wrap gap-2">
                  {friends.map((friend) => {
                    const isPayer = activePaidById === friend.id;
                    return (
                      <button
                        key={friend.id}
                        type="button"
                        onClick={() => setPaidById(friend.id)}
                        className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                          isPayer
                            ? "border-sky-400 bg-sky-500/20 text-sky-200"
                            : "border-[#1b2b48] bg-[#111b2f] text-slate-400 hover:text-slate-100"
                        }`}
                      >
                        {friend.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  How to Split?
                </label>
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#1b2b48] bg-[#080f1d] p-1">
                  {[
                    { id: "EQUAL", label: "Split Equally" },
                    { id: "SUBSET", label: "Pick Friends" },
                  ].map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => {
                        setSplitMode(option.id);
                        setExpenseError("");
                      }}
                      className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold transition ${
                        splitMode === option.id
                          ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-sm"
                          : "text-slate-400 hover:text-slate-100"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              {splitMode === "SUBSET" && (
                <div className="rounded-2xl border border-[#1b2b48] bg-[#080f1d] p-3.5">
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                    <span>Included ({activeSelectedIds.length})</span>
                    <div className="flex gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSelectedIds(friendIds)}
                        className="cursor-pointer font-semibold text-sky-400 hover:underline"
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedIds([])}
                        className="cursor-pointer font-semibold text-slate-400 hover:underline"
                      >
                        None
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {friends.map((friend) => {
                      const checked = activeSelectedIds.includes(friend.id);
                      return (
                        <button
                          key={friend.id}
                          type="button"
                          onClick={() => handleToggleFriend(friend.id)}
                          className={`cursor-pointer rounded-xl border px-3 py-1 text-xs font-semibold transition ${
                            checked
                              ? "border-sky-400 bg-sky-500/15 text-sky-200"
                              : "border-[#1b2b48] bg-[#111b2f] text-slate-400"
                          }`}
                        >
                          {checked ? "✓ " : ""}
                          {friend.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {splitPreview.shares && (
                <div className="rounded-2xl border border-dashed border-sky-400/40 bg-[#081224] p-3.5">
                  <p className="font-display text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                    Calculated Share Preview
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {Object.entries(splitPreview.shares).map(([id, paise]) => (
                      <span
                        key={id}
                        className="rounded-lg border border-[#1b2b48] bg-[#111b2f] px-2.5 py-1 text-xs text-slate-200"
                      >
                        <span className="font-display font-medium">
                          {friendMap.get(id)?.name}:
                        </span>{" "}
                        <strong className="font-financial font-semibold text-sky-300">
                          {formatPaiseToRupees(paise)}
                        </strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(expenseError || splitPreview.error) && (
                <p className="font-body text-xs font-medium text-rose-400">
                  {expenseError || splitPreview.error}
                </p>
              )}

              <button
                type="submit"
                className="cursor-pointer w-full rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-900/40 transition hover:from-sky-400 hover:to-blue-500"
              >
                Save Expense
              </button>
            </form>
          </section>

          {/* Travelers Manager */}
          <section className="rounded-3xl border border-[#1b2b48] bg-[#0d1526] p-5 shadow-xl shadow-black/30">
            <h2 className="font-display text-base font-bold text-slate-50">
              Manage Friends ({friends.length})
            </h2>

            <form onSubmit={handleAddFriend} className="font-body mt-3 flex gap-2">
              <input
                type="text"
                value={friendName}
                onChange={(e) => {
                  setFriendName(e.target.value);
                  setFriendError("");
                }}
                placeholder="Add traveler name"
                maxLength={40}
                className="min-w-0 flex-1 rounded-xl border border-[#1f3354] bg-[#080f1d] px-3 py-2 text-sm font-normal text-slate-100 placeholder-slate-500 outline-none transition focus:border-sky-400"
              />
              <button
                type="submit"
                className="cursor-pointer shrink-0 rounded-xl border border-sky-500/40 bg-[#111b2f] px-4 py-2 text-xs font-semibold text-sky-300 transition hover:border-sky-400 hover:bg-[#172540]"
              >
                + Add
              </button>
            </form>

            {friendError && (
              <p className="font-body mt-2 text-xs font-medium text-rose-400">
                {friendError}
              </p>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              {friends.map((friend, index) => (
                <div
                  key={friend.id}
                  className="inline-flex items-center gap-2 rounded-full border border-[#1b2b48] bg-[#111b2f] py-1 pl-1.5 pr-2.5 text-xs font-medium text-slate-100"
                >
                  <span
                    className={`font-display flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                      FRIEND_PALETTE[index % FRIEND_PALETTE.length].pill
                    }`}
                  >
                    {getInitials(friend.name)}
                  </span>
                  <span className="font-display font-semibold">{friend.name}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveFriend(friend.id)}
                    aria-label={`Remove ${friend.name}`}
                    className="cursor-pointer text-slate-400 transition hover:text-rose-400"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
