import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

// Database path in workspace root
const DB_DIR = path.resolve(process.cwd(), 'database');
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

const DB_PATH = path.join(DB_DIR, 'politix.db');

export const db = new Database(DB_PATH, {
  // verbose: console.log
});

// Enable foreign keys & WAL mode for high performance concurrency
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS roles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT,
      permissions TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS organizational_units (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('Central', 'State', 'District', 'Constituency', 'Local')),
      parent_id TEXT,
      coordinator_id TEXT,
      state_name TEXT,
      district_name TEXT,
      address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (parent_id) REFERENCES organizational_units(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL,
      phone TEXT,
      unit_id TEXT,
      status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Inactive', 'Suspended')),
      avatar_url TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (unit_id) REFERENCES organizational_units(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      objectives TEXT,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      location TEXT,
      status TEXT NOT NULL DEFAULT 'Planned' CHECK(status IN ('Draft', 'Planned', 'Active', 'Paused', 'Completed', 'Archived')),
      manager_id TEXT,
      budget_allocated REAL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (manager_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS campaign_members (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role_in_campaign TEXT DEFAULT 'Member',
      joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'To Do' CHECK(status IN ('To Do', 'In Progress', 'Under Review', 'Completed')),
      priority TEXT NOT NULL DEFAULT 'Medium' CHECK(priority IN ('Low', 'Medium', 'High', 'Urgent')),
      due_date DATE,
      assigned_to_id TEXT,
      created_by_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
      FOREIGN KEY (assigned_to_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS surveys (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      category TEXT DEFAULT 'Community',
      status TEXT NOT NULL DEFAULT 'Draft' CHECK(status IN ('Draft', 'Published', 'Closed')),
      is_anonymous INTEGER NOT NULL DEFAULT 1,
      created_by_id TEXT,
      expires_at DATE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS survey_questions (
      id TEXT PRIMARY KEY,
      survey_id TEXT NOT NULL,
      question_text TEXT NOT NULL,
      question_type TEXT NOT NULL CHECK(question_type IN ('mcq', 'single', 'rating', 'text')),
      options TEXT, -- JSON array string
      order_index INTEGER DEFAULT 0,
      is_required INTEGER DEFAULT 1,
      FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS survey_responses (
      id TEXT PRIMARY KEY,
      survey_id TEXT NOT NULL,
      respondent_token TEXT,
      submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS survey_answers (
      id TEXT PRIMARY KEY,
      response_id TEXT NOT NULL,
      question_id TEXT NOT NULL,
      answer_value TEXT NOT NULL,
      FOREIGN KEY (response_id) REFERENCES survey_responses(id) ON DELETE CASCADE,
      FOREIGN KEY (question_id) REFERENCES survey_questions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      category TEXT NOT NULL CHECK(category IN ('Rally', 'Town Hall', 'Convention', 'Volunteer Training', 'Press Conference', 'Fundraiser', 'Community Outreach')),
      date_time DATETIME NOT NULL,
      venue TEXT NOT NULL,
      coordinator_id TEXT,
      expected_attendance INTEGER DEFAULT 0,
      actual_attendance INTEGER DEFAULT 0,
      budget REAL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Upcoming' CHECK(status IN ('Upcoming', 'Ongoing', 'Completed', 'Cancelled')),
      logistics_checklist TEXT, -- JSON array of { id, item, done }
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (coordinator_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS event_participants (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      status TEXT DEFAULT 'Confirmed' CHECK(status IN ('Invited', 'Confirmed', 'Attended', 'Declined')),
      role_assigned TEXT DEFAULT 'Attendee',
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id TEXT PRIMARY KEY,
      campaign_id TEXT,
      unit_id TEXT,
      title TEXT NOT NULL,
      fiscal_year TEXT NOT NULL,
      allocated_amount REAL NOT NULL,
      spent_amount REAL DEFAULT 0,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE SET NULL,
      FOREIGN KEY (unit_id) REFERENCES organizational_units(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      campaign_id TEXT,
      budget_id TEXT,
      title TEXT NOT NULL,
      description TEXT,
      category TEXT NOT NULL CHECK(category IN ('Travel', 'Media & Advertising', 'Venue & Rentals', 'Printing & Materials', 'Catering', 'Logistics', 'Miscellaneous')),
      amount REAL NOT NULL,
      transaction_date DATE NOT NULL,
      receipt_url TEXT,
      submitted_by_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Approved', 'Rejected')),
      approval_notes TEXT,
      reviewed_by_id TEXT,
      reviewed_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE SET NULL,
      FOREIGN KEY (budget_id) REFERENCES budgets(id) ON DELETE SET NULL,
      FOREIGN KEY (submitted_by_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (reviewed_by_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      target_type TEXT NOT NULL DEFAULT 'All' CHECK(target_type IN ('All', 'Department', 'Unit', 'Volunteers')),
      target_id TEXT,
      priority TEXT NOT NULL DEFAULT 'Normal' CHECK(priority IN ('Normal', 'Important', 'Urgent')),
      author_id TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('task', 'event', 'expense', 'survey', 'announcement', 'system')),
      link TEXT,
      is_read INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT,
      ip_address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    -- Election Party Management Layer: Shakti Kendra -> Polling Booth -> Panna -> Voter/Household
    CREATE TABLE IF NOT EXISTS shakti_kendras (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      sector TEXT NOT NULL CHECK(sector IN ('North', 'Central', 'South')),
      incharge_name TEXT,
      incharge_phone TEXT,
      incharge_user_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (incharge_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS polling_booths (
      id TEXT PRIMARY KEY,
      booth_number INTEGER NOT NULL UNIQUE,
      ward_number INTEGER NOT NULL,
      name TEXT NOT NULL,
      building TEXT NOT NULL,
      shakti_kendra_id TEXT NOT NULL,
      total_voters INTEGER DEFAULT 0,
      historical_turnout REAL DEFAULT 68.0,
      target_turnout REAL DEFAULT 78.0,
      incharge_name TEXT,
      incharge_phone TEXT,
      incharge_user_id TEXT,
      status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Watchlist', 'Weak')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (shakti_kendra_id) REFERENCES shakti_kendras(id) ON DELETE CASCADE,
      FOREIGN KEY (incharge_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS pannas (
      id TEXT PRIMARY KEY,
      booth_id TEXT NOT NULL,
      panna_number INTEGER NOT NULL,
      serial_from INTEGER NOT NULL,
      serial_to INTEGER NOT NULL,
      voter_count INTEGER DEFAULT 0,
      family_count INTEGER DEFAULT 0,
      pramukh_name TEXT,
      pramukh_phone TEXT,
      samiti_members INTEGER DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'Vacant' CHECK(status IN ('Assigned', 'Vacant', 'Active')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (booth_id) REFERENCES polling_booths(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS voters (
      id TEXT PRIMARY KEY,
      booth_id TEXT NOT NULL,
      panna_id TEXT,
      family_id TEXT NOT NULL,
      house_no TEXT NOT NULL,
      epic_no TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      guardian_name TEXT,
      age INTEGER NOT NULL,
      gender TEXT NOT NULL CHECK(gender IN ('Male', 'Female', 'Other')),
      phone TEXT,
      social_tag TEXT,
      voter_status TEXT NOT NULL DEFAULT 'Active' CHECK(voter_status IN ('Active', 'Migrated', 'Deceased')),
      sentiment TEXT NOT NULL DEFAULT 'Undecided' CHECK(sentiment IN ('Supporter', 'Undecided', 'Opponent')),
      voted_today INTEGER NOT NULL DEFAULT 0,
      voted_at DATETIME,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (booth_id) REFERENCES polling_booths(id) ON DELETE CASCADE,
      FOREIGN KEY (panna_id) REFERENCES pannas(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS scheme_beneficiaries (
      id TEXT PRIMARY KEY,
      voter_id TEXT,
      family_id TEXT,
      household_head TEXT NOT NULL,
      booth_id TEXT NOT NULL,
      house_no TEXT,
      phone TEXT,
      scheme_name TEXT NOT NULL,
      scheme_tier TEXT NOT NULL DEFAULT 'Central' CHECK(scheme_tier IN ('Central', 'State', 'Panchayat')),
      benefit_amount TEXT,
      delivery_status TEXT NOT NULL DEFAULT 'Pending' CHECK(delivery_status IN ('Received', 'Pending', 'In Verification', 'Issue Reported')),
      assigned_worker_id TEXT,
      assigned_worker_name TEXT,
      last_followup_date DATE,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (voter_id) REFERENCES voters(id) ON DELETE SET NULL,
      FOREIGN KEY (booth_id) REFERENCES polling_booths(id) ON DELETE CASCADE,
      FOREIGN KEY (assigned_worker_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS field_checkins (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      program_type TEXT NOT NULL CHECK(program_type IN ('Mann Ki Baat', 'Seva Drive', 'Cleanliness Drive', 'Door-to-Door Sampark', 'Booth Meeting', 'Health Camp', 'Flagship Outreach')),
      booth_id TEXT,
      morcha TEXT DEFAULT 'Main Wing',
      worker_id TEXT,
      worker_name TEXT NOT NULL,
      headcount INTEGER DEFAULT 0,
      photo_url TEXT,
      notes TEXT,
      checkin_date DATE NOT NULL,
      status TEXT NOT NULL DEFAULT 'Verified' CHECK(status IN ('Submitted', 'Verified', 'Flagged')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (booth_id) REFERENCES polling_booths(id) ON DELETE SET NULL,
      FOREIGN KEY (worker_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS leader_pravas (
      id TEXT PRIMARY KEY,
      leader_name TEXT NOT NULL,
      leader_role TEXT NOT NULL,
      booth_id TEXT,
      morcha TEXT DEFAULT 'Main Wing',
      visit_date DATE NOT NULL,
      duration_hours REAL DEFAULT 2,
      meeting_minutes TEXT NOT NULL,
      grievances_raised TEXT,
      attendance INTEGER DEFAULT 0,
      followup_status TEXT NOT NULL DEFAULT 'Open' CHECK(followup_status IN ('Open', 'In Progress', 'Closed')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (booth_id) REFERENCES polling_booths(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS booth_turnout_logs (
      id TEXT PRIMARY KEY,
      booth_id TEXT NOT NULL,
      slot_label TEXT NOT NULL,
      votes_polled INTEGER NOT NULL DEFAULT 0,
      turnout_pct REAL NOT NULL DEFAULT 0,
      recorded_by TEXT,
      recorded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(booth_id, slot_label),
      FOREIGN KEY (booth_id) REFERENCES polling_booths(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS grievances (
      id TEXT PRIMARY KEY,
      ticket_no TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('Water', 'Streetlight', 'Road', 'Drainage', 'Electricity', 'Pension & Docs', 'Sanitation', 'Other')),
      booth_id TEXT,
      ward_number INTEGER,
      citizen_name TEXT NOT NULL,
      citizen_phone TEXT,
      description TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Medium' CHECK(priority IN ('Low', 'Medium', 'High', 'Urgent')),
      status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open', 'Assigned', 'In Progress', 'Resolved', 'Closed')),
      assigned_to_id TEXT,
      assigned_to_name TEXT,
      resolution_notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      resolved_at DATETIME,
      FOREIGN KEY (booth_id) REFERENCES polling_booths(id) ON DELETE SET NULL,
      FOREIGN KEY (assigned_to_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS grievance_updates (
      id TEXT PRIMARY KEY,
      grievance_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      note TEXT NOT NULL,
      status_change TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (grievance_id) REFERENCES grievances(id) ON DELETE CASCADE
    );

    -- Indexes for high speed querying
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    CREATE INDEX IF NOT EXISTS idx_tasks_campaign ON tasks(campaign_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_assigned ON tasks(assigned_to_id);
    CREATE INDEX IF NOT EXISTS idx_expenses_campaign ON expenses(campaign_id);
    CREATE INDEX IF NOT EXISTS idx_expenses_status ON expenses(status);
    CREATE INDEX IF NOT EXISTS idx_surveys_status ON surveys(status);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
    CREATE INDEX IF NOT EXISTS idx_booths_sk ON polling_booths(shakti_kendra_id);
    CREATE INDEX IF NOT EXISTS idx_pannas_booth ON pannas(booth_id);
    CREATE INDEX IF NOT EXISTS idx_voters_booth ON voters(booth_id);
    CREATE INDEX IF NOT EXISTS idx_voters_family ON voters(family_id);
    CREATE INDEX IF NOT EXISTS idx_voters_sentiment ON voters(sentiment);
    CREATE INDEX IF NOT EXISTS idx_beneficiaries_booth ON scheme_beneficiaries(booth_id);
    CREATE INDEX IF NOT EXISTS idx_beneficiaries_status ON scheme_beneficiaries(delivery_status);
    CREATE INDEX IF NOT EXISTS idx_grievances_status ON grievances(status);
    CREATE INDEX IF NOT EXISTS idx_grievances_booth ON grievances(booth_id);
    CREATE TABLE IF NOT EXISTS households (
      id TEXT PRIMARY KEY,
      booth_id TEXT NOT NULL,
      ward_id INTEGER NOT NULL,
      house_no TEXT NOT NULL,
      mohalla TEXT,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      geo_verified INTEGER NOT NULL DEFAULT 0,
      family_head_name TEXT,
      total_voters INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(booth_id, house_no),
      FOREIGN KEY (booth_id) REFERENCES polling_booths(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS pdf_import_batches (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      booth_id TEXT,
      total_parsed INTEGER DEFAULT 0,
      new_voters INTEGER DEFAULT 0,
      duplicates_skipped INTEGER DEFAULT 0,
      imported_by_id TEXT,
      imported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (booth_id) REFERENCES polling_booths(id) ON DELETE SET NULL,
      FOREIGN KEY (imported_by_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS campaign_leads (
      id TEXT PRIMARY KEY,
      household_id TEXT,
      booth_id TEXT,
      lead_type TEXT NOT NULL CHECK(lead_type IN (
        'High-Leverage Swing',
        'Silent Labharthi',
        'Grievance Rescue',
        'Youth First-Time Cluster',
        'Pravas Walking Route'
      )),
      priority_score INTEGER NOT NULL DEFAULT 50,
      reason_text TEXT NOT NULL,
      assigned_worker_id TEXT,
      assigned_worker_name TEXT,
      status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open', 'Actioned', 'Converted')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE SET NULL,
      FOREIGN KEY (booth_id) REFERENCES polling_booths(id) ON DELETE SET NULL,
      FOREIGN KEY (assigned_worker_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_households_booth ON households(booth_id);
    CREATE INDEX IF NOT EXISTS idx_leads_status ON campaign_leads(status);
    CREATE INDEX IF NOT EXISTS idx_leads_type ON campaign_leads(lead_type);
  `);

  // Safe migrations for existing SQLite databases
  const safeAlters = [
    `ALTER TABLE users ADD COLUMN morcha TEXT DEFAULT 'Main Wing'`,
    `ALTER TABLE events ADD COLUMN morcha TEXT DEFAULT 'Main Wing'`,
    `ALTER TABLE events ADD COLUMN booth_id TEXT`,
    `ALTER TABLE events ADD COLUMN proof_photo_url TEXT`,
    `ALTER TABLE voters ADD COLUMN serial_no INTEGER`,
    `ALTER TABLE voters ADD COLUMN mohalla TEXT`,
    `ALTER TABLE voters ADD COLUMN household_id TEXT`,
    `ALTER TABLE pdf_import_batches ADD COLUMN imported_by_name TEXT`,
    `ALTER TABLE pdf_import_batches ADD COLUMN total_imported INTEGER DEFAULT 0`,
    `ALTER TABLE pdf_import_batches ADD COLUMN duplicates_flagged INTEGER DEFAULT 0`,
    `ALTER TABLE pdf_import_batches ADD COLUMN households_created INTEGER DEFAULT 0`,
    `ALTER TABLE pdf_import_batches ADD COLUMN status TEXT DEFAULT 'Committed'`,
    `ALTER TABLE pdf_import_batches ADD COLUMN created_at DATETIME`,
  ];
  for (const sql of safeAlters) {
    try {
      db.exec(sql);
    } catch {
      // column already exists
    }
  }
}

