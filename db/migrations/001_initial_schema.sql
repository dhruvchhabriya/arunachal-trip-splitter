-- 001_initial_schema.sql
-- Normalized 7-table schema for The Arunachal Trip Expense Splitter.
-- All monetary amounts are stored in integer paise (BIGINT, 1 INR = 100 paise)
-- bounded by JavaScript Number.MAX_SAFE_INTEGER (9007199254740991).

CREATE TABLE trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  upi_id text CHECK (upi_id IS NULL OR char_length(trim(upi_id)) > 0),
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Case-insensitive participant name uniqueness per trip via unique expression index
CREATE UNIQUE INDEX participants_trip_lower_name_uidx
  ON participants (trip_id, lower(trim(name)));

CREATE INDEX participants_trip_sort_idx
  ON participants (trip_id, sort_order);

CREATE TABLE expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) > 0),
  mode text NOT NULL CHECK (mode IN ('EQUAL', 'SUBSET', 'ITEMIZED')),
  paid_by_id uuid NOT NULL REFERENCES participants(id) ON DELETE NO ACTION,
  total_paise bigint NOT NULL CHECK (total_paise > 0 AND total_paise <= 9007199254740991),
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX expenses_trip_date_created_idx
  ON expenses (trip_id, expense_date DESC, created_at DESC);

CREATE INDEX expenses_paid_by_idx
  ON expenses (paid_by_id);

CREATE TABLE expense_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id uuid NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  base_paise bigint NOT NULL CHECK (base_paise > 0 AND base_paise <= 9007199254740991),
  gst_bps integer NOT NULL DEFAULT 0 CHECK (gst_bps >= 0 AND gst_bps <= 10000),
  tax_paise bigint NOT NULL DEFAULT 0 CHECK (tax_paise >= 0 AND tax_paise <= 9007199254740991),
  total_paise bigint NOT NULL CHECK (
    total_paise > 0
    AND total_paise <= 9007199254740991
    AND total_paise = base_paise + tax_paise
  ),
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0)
);

CREATE INDEX expense_items_expense_sort_idx
  ON expense_items (expense_id, sort_order);

CREATE TABLE expense_item_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_item_id uuid NOT NULL REFERENCES expense_items(id) ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES participants(id) ON DELETE NO ACTION,
  share_paise bigint NOT NULL CHECK (share_paise >= 0 AND share_paise <= 9007199254740991),
  CONSTRAINT expense_item_shares_item_participant_uidx UNIQUE (expense_item_id, participant_id)
);

CREATE INDEX expense_item_shares_item_idx
  ON expense_item_shares (expense_item_id);

CREATE INDEX expense_item_shares_participant_idx
  ON expense_item_shares (participant_id);

CREATE TABLE expense_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id uuid NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES participants(id) ON DELETE NO ACTION,
  share_paise bigint NOT NULL CHECK (share_paise >= 0 AND share_paise <= 9007199254740991),
  CONSTRAINT expense_shares_expense_participant_uidx UNIQUE (expense_id, participant_id)
);

CREATE INDEX expense_shares_expense_idx
  ON expense_shares (expense_id);

CREATE INDEX expense_shares_participant_idx
  ON expense_shares (participant_id);

CREATE TABLE settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  from_participant_id uuid NOT NULL REFERENCES participants(id) ON DELETE NO ACTION,
  to_participant_id uuid NOT NULL REFERENCES participants(id) ON DELETE NO ACTION,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0 AND amount_paise <= 9007199254740991),
  method text NOT NULL DEFAULT 'MANUAL' CHECK (method IN ('MANUAL', 'UPI_CONFIRMED')),
  note text NOT NULL DEFAULT '',
  paid_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT settlements_distinct_participants_chk CHECK (from_participant_id <> to_participant_id)
);

CREATE INDEX settlements_trip_paid_at_idx
  ON settlements (trip_id, paid_at DESC);

CREATE INDEX settlements_from_participant_idx
  ON settlements (from_participant_id);

CREATE INDEX settlements_to_participant_idx
  ON settlements (to_participant_id);

-- Block direct public access via Supabase Data API (anon/authenticated roles);
-- server-side API routes connect through pg as the database owner role.
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_item_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE settlements ENABLE ROW LEVEL SECURITY;
