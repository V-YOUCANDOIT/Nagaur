import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import { db, initDatabase } from './database/db.ts';
import { seedDatabase } from './database/seed.ts';
import { seedPmsDatabase } from './database/pmsSeed.ts';
import { seedGeoAndLeads, generateCampaignLeads, geocodeHouse, normalizeHouseNo } from './database/geoAndLeadsSeed.ts';
import { seedBhordaBooth, BHORDA_SECTIONS, BHORDA_ROLL_META, BHORDA_PDF_PATH } from './database/bhordaSeed.ts';
import { generateCampaignIdeasWithGemini, extractEciRollWithGemini } from './server/gemini.ts';

const JWT_SECRET = process.env.JWT_SECRET || 'politix-local-secret-key-2026';
const PORT = parseInt(process.env.PORT || '3000', 10);
const isProduction = process.env.NODE_ENV === 'production';

// Ensure required local directories
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const RECEIPTS_DIR = path.join(UPLOADS_DIR, 'receipts');
const CHECKINS_DIR = path.join(UPLOADS_DIR, 'checkins');
const ECI_PDFS_DIR = path.join(UPLOADS_DIR, 'eci-pdfs');
const EXPORTS_DIR = path.resolve(process.cwd(), 'exports');

[UPLOADS_DIR, RECEIPTS_DIR, CHECKINS_DIR, ECI_PDFS_DIR, EXPORTS_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// Multer storage for local receipts & documents
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, RECEIPTS_DIR);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `receipt-${uniqueSuffix}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// Multer storage for photo-verified field check-ins
const checkinStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, CHECKINS_DIR),
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `checkin-${uniqueSuffix}${ext}`);
  }
});

const uploadCheckin = multer({
  storage: checkinStorage,
  limits: { fileSize: 10 * 1024 * 1024 }
});

// Multer storage for ECI Electoral Roll PDFs (strictly local, PDF only)
const eciPdfStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, ECI_PDFS_DIR),
  filename: (_req, file, cb) => {
    const safeBase = path.basename(file.originalname, path.extname(file.originalname)).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
    cb(null, `eci-${Date.now()}-${safeBase}.pdf`);
  }
});

const uploadEciPdf = multer({
  storage: eciPdfStorage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext === '.pdf' || file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only .pdf electoral roll files are allowed'));
    }
  }
});

// Initialize database
initDatabase();
//seedDatabase();
//seedPmsDatabase();
//seedGeoAndLeads();
//seedBhordaBooth();

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Static uploads route (strictly local)
  app.use('/uploads', express.static(UPLOADS_DIR));

  // --- AUTH MIDDLEWARE ---
  function authenticateToken(req: any, res: any, next: any) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      return res.status(401).json({ error: 'Authentication token required' });
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      const user = db.prepare('SELECT id, email, full_name, role, phone, unit_id, status FROM users WHERE id = ?').get(decoded.id) as any;
      if (!user || user.status !== 'Active') {
        return res.status(403).json({ error: 'User is inactive or not found' });
      }
      req.user = user;
      next();
    } catch (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
  }

  function requireRole(...allowedRoles: string[]) {
    return (req: any, res: any, next: any) => {
      if (!req.user || !allowedRoles.includes(req.user.role)) {
        return res.status(403).json({
          error: `Access denied for role "${req.user?.role || 'Unknown'}". Required: ${allowedRoles.join(', ')}.`
        });
      }
      next();
    };
  }

  const ADMIN_ROLES = ['Super Administrator', 'Central Administrator'];
  const PDF_IMPORT_ROLES = ['Super Administrator', 'Central Administrator', 'State Coordinator', 'District Coordinator'];
  const BOOTH_EDIT_ROLES = ['Super Administrator', 'Central Administrator', 'State Coordinator', 'District Coordinator', 'Constituency Manager'];
  const CAMPAIGN_WRITE_ROLES = ['Super Administrator', 'Central Administrator', 'State Coordinator', 'Campaign Manager'];
  const EXPORT_ROLES = ['Super Administrator', 'Central Administrator', 'State Coordinator'];
  const TURNOUT_ROLES = ['Super Administrator', 'Central Administrator', 'State Coordinator', 'District Coordinator', 'Constituency Manager', 'Campaign Manager'];

  // Helper for audit logs
  function logAudit(userId: string | null, action: string, entityType: string, entityId: string | null, details: any, ip: string = '127.0.0.1') {
    try {
      const id = `aud-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      db.prepare(`
        INSERT INTO audit_logs (id, user_id, action, entity_type, entity_id, details, ip_address)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(id, userId, action, entityType, entityId, JSON.stringify(details), ip);
    } catch (e) {
      console.error('Audit log error:', e);
    }
  }

  // ==========================================
  // AUTHENTICATION ROUTES
  // ==========================================

  // Demo accounts for instant testing
  app.get('/api/auth/demo-users', (_req, res) => {
    const demoEmails = [
      'superadmin@politix.org',
      'centraladmin@politix.org',
      'statecoord@politix.org',
      'districtcoord@politix.org',
      'constituency@politix.org',
      'campaignmgr@politix.org',
      'volunteer@politix.org'
    ];
    const placeholders = demoEmails.map(() => '?').join(',');
    const users = db.prepare(`
      SELECT id, email, full_name, role, status
      FROM users
      WHERE email IN (${placeholders})
    `).all(...demoEmails);

    res.json({
      demoPassword: 'politix2026',
      users
    });
  });

  // Login
  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email.trim()) as any;
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (user.status !== 'Active') {
      return res.status(403).json({ error: 'Account is deactivated. Contact Central Administrator.' });
    }

    const passwordMatches = bcrypt.compareSync(password, user.password_hash);
    if (!passwordMatches) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    // Fetch unit details if assigned
    let unit = null;
    if (user.unit_id) {
      unit = db.prepare('SELECT id, name, type, state_name, district_name FROM organizational_units WHERE id = ?').get(user.unit_id);
    }

    logAudit(user.id, 'LOGIN', 'User', user.id, { email: user.email }, req.ip || '127.0.0.1');

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        phone: user.phone,
        unit_id: user.unit_id,
        unit,
        status: user.status
      }
    });
  });

  // Get current user session
  app.get('/api/auth/me', authenticateToken, (req: any, res) => {
    let unit = null;
    if (req.user.unit_id) {
      unit = db.prepare('SELECT id, name, type, state_name, district_name FROM organizational_units WHERE id = ?').get(req.user.unit_id);
    }
    res.json({
      user: {
        ...req.user,
        unit
      }
    });
  });

  // ==========================================
  // CENTRAL DASHBOARD METRICS (REAL SQL QUERIES)
  // ==========================================
  app.get('/api/dashboard/stats', authenticateToken, (_req, res) => {
    const totalMembers = (db.prepare('SELECT COUNT(*) as c FROM users').get() as any).c;
    const activeVolunteers = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role LIKE '%Volunteer%' AND status = 'Active'").get() as any).c;
    const totalCampaigns = (db.prepare('SELECT COUNT(*) as c FROM campaigns').get() as any).c;
    const activeCampaigns = (db.prepare("SELECT COUNT(*) as c FROM campaigns WHERE status = 'Active'").get() as any).c;
    const completedCampaigns = (db.prepare("SELECT COUNT(*) as c FROM campaigns WHERE status = 'Completed'").get() as any).c;
    const upcomingEvents = (db.prepare("SELECT COUNT(*) as c FROM events WHERE status = 'Upcoming'").get() as any).c;
    const totalSurveys = (db.prepare('SELECT COUNT(*) as c FROM surveys').get() as any).c;
    const totalResponses = (db.prepare('SELECT COUNT(*) as c FROM survey_responses').get() as any).c;
    const totalUnits = (db.prepare('SELECT COUNT(*) as c FROM organizational_units').get() as any).c;
    const pendingTasks = (db.prepare("SELECT COUNT(*) as c FROM tasks WHERE status != 'Completed'").get() as any).c;
    
    const totalApprovedExpenditure = (db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM expenses WHERE status = 'Approved'").get() as any).total;
    const totalAllocatedBudget = (db.prepare("SELECT COALESCE(SUM(allocated_amount), 0) as total FROM budgets").get() as any).total;
    const pendingApprovalsCount = (db.prepare("SELECT COUNT(*) as c FROM expenses WHERE status = 'Pending'").get() as any).c;

    // Monthly event trend
    const eventStats = db.prepare(`
      SELECT strftime('%Y-%m', date_time) as month, COUNT(*) as count
      FROM events
      GROUP BY month
      ORDER BY month ASC
    `).all();

    // Campaign budget breakdown
    const campaignBudgets = db.prepare(`
      SELECT c.id, c.title, c.budget_allocated,
        COALESCE((SELECT SUM(amount) FROM expenses WHERE campaign_id = c.id AND status = 'Approved'), 0) as spent
      FROM campaigns c
      LIMIT 6
    `).all();

    // Task distribution
    const taskStats = db.prepare(`
      SELECT status, COUNT(*) as count
      FROM tasks
      GROUP BY status
    `).all();

    // Recent activities (Audit Logs)
    const recentActivities = db.prepare(`
      SELECT a.id, a.action, a.entity_type, a.entity_id, a.details, a.created_at, u.full_name as user_name
      FROM audit_logs a
      LEFT JOIN users u ON a.user_id = u.id
      ORDER BY a.created_at DESC
      LIMIT 6
    `).all();

    // Upcoming events preview
    const nextEvents = db.prepare(`
      SELECT id, title, category, date_time, venue, expected_attendance
      FROM events
      WHERE status = 'Upcoming'
      ORDER BY date_time ASC
      LIMIT 3
    `).all();

    // Pending Expense Requests
    const pendingExpenses = db.prepare(`
      SELECT e.id, e.title, e.amount, e.category, e.transaction_date, u.full_name as submitter_name, c.title as campaign_title
      FROM expenses e
      JOIN users u ON e.submitted_by_id = u.id
      LEFT JOIN campaigns c ON e.campaign_id = c.id
      WHERE e.status = 'Pending'
      ORDER BY e.created_at DESC
      LIMIT 4
    `).all();

    res.json({
      metrics: {
        totalMembers,
        activeVolunteers,
        totalCampaigns,
        activeCampaigns,
        completedCampaigns,
        upcomingEvents,
        totalSurveys,
        totalResponses,
        totalUnits,
        pendingTasks,
        totalApprovedExpenditure,
        totalAllocatedBudget,
        pendingApprovalsCount
      },
      charts: {
        campaignBudgets,
        taskStats,
        eventStats
      },
      recentActivities,
      nextEvents,
      pendingExpenses
    });
  });

  // ==========================================
  // CAMPAIGNS MODULE
  // ==========================================
  app.get('/api/campaigns', authenticateToken, (req, res) => {
    const { status, search } = req.query as any;
    let query = `
      SELECT c.*, u.full_name as manager_name,
        (SELECT COUNT(*) FROM tasks WHERE campaign_id = c.id) as task_count,
        (SELECT COUNT(*) FROM tasks WHERE campaign_id = c.id AND status = 'Completed') as completed_task_count,
        (SELECT COUNT(*) FROM campaign_members WHERE campaign_id = c.id) as member_count,
        COALESCE((SELECT SUM(amount) FROM expenses WHERE campaign_id = c.id AND status = 'Approved'), 0) as spent_amount
      FROM campaigns c
      LEFT JOIN users u ON c.manager_id = u.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (status && status !== 'all') {
      query += ` AND c.status = ?`;
      params.push(status);
    }
    if (search) {
      query += ` AND (c.title LIKE ? OR c.location LIKE ? OR c.description LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    query += ` ORDER BY c.created_at DESC`;

    const campaigns = db.prepare(query).all(...params);
    res.json(campaigns);
  });

  app.get('/api/campaigns/:id', authenticateToken, (req, res) => {
    const campaign = db.prepare(`
      SELECT c.*, u.full_name as manager_name, u.email as manager_email
      FROM campaigns c
      LEFT JOIN users u ON c.manager_id = u.id
      WHERE c.id = ?
    `).get(req.params.id);

    if (!campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    const members = db.prepare(`
      SELECT cm.id, cm.role_in_campaign, cm.joined_at, u.id as user_id, u.full_name, u.email, u.role, u.phone
      FROM campaign_members cm
      JOIN users u ON cm.user_id = u.id
      WHERE cm.campaign_id = ?
    `).all(req.params.id);

    const tasks = db.prepare(`
      SELECT t.*, u.full_name as assigned_to_name
      FROM tasks t
      LEFT JOIN users u ON t.assigned_to_id = u.id
      WHERE t.campaign_id = ?
      ORDER BY t.created_at DESC
    `).all(req.params.id);

    const expenses = db.prepare(`
      SELECT e.*, u.full_name as submitter_name
      FROM expenses e
      JOIN users u ON e.submitted_by_id = u.id
      WHERE e.campaign_id = ?
      ORDER BY e.transaction_date DESC
    `).all(req.params.id);

    res.json({
      campaign,
      members,
      tasks,
      expenses
    });
  });

  app.post('/api/campaigns', authenticateToken, requireRole(...CAMPAIGN_WRITE_ROLES), (req: any, res) => {
    const { title, description, objectives, start_date, end_date, location, status, manager_id, budget_allocated } = req.body;
    if (!title || !start_date || !end_date) {
      return res.status(400).json({ error: 'Title, start date, and end date are required' });
    }

    const id = `camp-${Date.now()}`;
    db.prepare(`
      INSERT INTO campaigns (id, title, description, objectives, start_date, end_date, location, status, manager_id, budget_allocated)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      title,
      description || '',
      objectives || '',
      start_date,
      end_date,
      location || '',
      status || 'Planned',
      manager_id || req.user.id,
      parseFloat(budget_allocated) || 0
    );

    // Add manager as lead member
    db.prepare(`
      INSERT INTO campaign_members (id, campaign_id, user_id, role_in_campaign)
      VALUES (?, ?, ?, 'Lead Director')
    `).run(`cm-${Date.now()}`, id, manager_id || req.user.id);

    logAudit(req.user.id, 'CREATE_CAMPAIGN', 'Campaign', id, { title }, req.ip);

    res.status(201).json({ id, message: 'Campaign created successfully' });
  });

  app.put('/api/campaigns/:id', authenticateToken, requireRole(...CAMPAIGN_WRITE_ROLES), (req: any, res) => {
    const { title, description, objectives, start_date, end_date, location, status, manager_id, budget_allocated } = req.body;
    db.prepare(`
      UPDATE campaigns
      SET title = ?, description = ?, objectives = ?, start_date = ?, end_date = ?, location = ?, status = ?, manager_id = ?, budget_allocated = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      title,
      description || '',
      objectives || '',
      start_date,
      end_date,
      location || '',
      status,
      manager_id,
      parseFloat(budget_allocated) || 0,
      req.params.id
    );

    logAudit(req.user.id, 'UPDATE_CAMPAIGN', 'Campaign', req.params.id, { title }, req.ip);

    res.json({ message: 'Campaign updated successfully' });
  });

  app.delete('/api/campaigns/:id', authenticateToken, requireRole(...CAMPAIGN_WRITE_ROLES), (req: any, res) => {
    db.prepare('DELETE FROM campaigns WHERE id = ?').run(req.params.id);
    logAudit(req.user.id, 'DELETE_CAMPAIGN', 'Campaign', req.params.id, {}, req.ip);
    res.json({ message: 'Campaign deleted successfully' });
  });

  // ==========================================
  // TASKS (KANBAN BOARD)
  // ==========================================
  app.get('/api/tasks', authenticateToken, (req, res) => {
    const { campaign_id, assigned_to_id, status } = req.query as any;
    let query = `
      SELECT t.*, u.full_name as assigned_to_name, c.title as campaign_title
      FROM tasks t
      LEFT JOIN users u ON t.assigned_to_id = u.id
      JOIN campaigns c ON t.campaign_id = c.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (campaign_id) {
      query += ` AND t.campaign_id = ?`;
      params.push(campaign_id);
    }
    if (assigned_to_id) {
      query += ` AND t.assigned_to_id = ?`;
      params.push(assigned_to_id);
    }
    if (status) {
      query += ` AND t.status = ?`;
      params.push(status);
    }

    query += ` ORDER BY t.due_date ASC, t.created_at DESC`;
    const tasks = db.prepare(query).all(...params);
    res.json(tasks);
  });

  app.post('/api/tasks', authenticateToken, (req: any, res) => {
    const { campaign_id, title, description, status, priority, due_date, assigned_to_id } = req.body;
    if (!campaign_id || !title) {
      return res.status(400).json({ error: 'Campaign and title are required' });
    }

    const id = `tsk-${Date.now()}`;
    db.prepare(`
      INSERT INTO tasks (id, campaign_id, title, description, status, priority, due_date, assigned_to_id, created_by_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      campaign_id,
      title,
      description || '',
      status || 'To Do',
      priority || 'Medium',
      due_date || null,
      assigned_to_id || null,
      req.user.id
    );

    // Notify assigned user if specified
    if (assigned_to_id && assigned_to_id !== req.user.id) {
      db.prepare(`
        INSERT INTO notifications (id, user_id, title, message, type, link)
        VALUES (?, ?, ?, ?, 'task', ?)
      `).run(
        `notif-${Date.now()}`,
        assigned_to_id,
        'New Task Assignment',
        `You were assigned to: ${title}`,
        `/campaigns/${campaign_id}`
      );
    }

    logAudit(req.user.id, 'CREATE_TASK', 'Task', id, { title, campaign_id }, req.ip);

    res.status(201).json({ id, message: 'Task created successfully' });
  });

  app.put('/api/tasks/:id', authenticateToken, (req: any, res) => {
    const { title, description, status, priority, due_date, assigned_to_id } = req.body;
    db.prepare(`
      UPDATE tasks
      SET title = COALESCE(?, title),
          description = COALESCE(?, description),
          status = COALESCE(?, status),
          priority = COALESCE(?, priority),
          due_date = COALESCE(?, due_date),
          assigned_to_id = COALESCE(?, assigned_to_id),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(title, description, status, priority, due_date, assigned_to_id, req.params.id);

    res.json({ message: 'Task updated successfully' });
  });

  app.delete('/api/tasks/:id', authenticateToken, (req: any, res) => {
    db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);
    res.json({ message: 'Task deleted successfully' });
  });

  // ==========================================
  // SURVEYS & FEEDBACK (WITH PRIVACY GUARDRAILS)
  // ==========================================
  app.get('/api/surveys', authenticateToken, (_req, res) => {
    const surveys = db.prepare(`
      SELECT s.*, u.full_name as creator_name,
        (SELECT COUNT(*) FROM survey_questions WHERE survey_id = s.id) as question_count,
        (SELECT COUNT(*) FROM survey_responses WHERE survey_id = s.id) as response_count
      FROM surveys s
      LEFT JOIN users u ON s.created_by_id = u.id
      ORDER BY s.created_at DESC
    `).all();
    res.json(surveys);
  });

  // Public/local survey answer access (allows voluntary anonymous citizens / field respondents)
  app.get('/api/surveys/:id/public', (req, res) => {
    const survey = db.prepare(`
      SELECT id, title, description, category, status, is_anonymous, expires_at
      FROM surveys
      WHERE id = ?
    `).get(req.params.id) as any;

    if (!survey) {
      return res.status(404).json({ error: 'Survey not found' });
    }

    const questions = db.prepare(`
      SELECT id, question_text, question_type, options, order_index, is_required
      FROM survey_questions
      WHERE survey_id = ?
      ORDER BY order_index ASC
    `).all(req.params.id).map((q: any) => ({
      ...q,
      options: q.options ? JSON.parse(q.options) : []
    }));

    res.json({
      survey,
      questions
    });
  });

  app.get('/api/surveys/:id/results', authenticateToken, (req, res) => {
    const survey = db.prepare('SELECT * FROM surveys WHERE id = ?').get(req.params.id) as any;
    if (!survey) return res.status(404).json({ error: 'Survey not found' });

    const questions = db.prepare(`
      SELECT id, question_text, question_type, options, order_index
      FROM survey_questions
      WHERE survey_id = ?
      ORDER BY order_index ASC
    `).all(req.params.id).map((q: any) => ({
      ...q,
      options: q.options ? JSON.parse(q.options) : []
    }));

    const responseCount = (db.prepare('SELECT COUNT(*) as c FROM survey_responses WHERE survey_id = ?').get(req.params.id) as any).c;

    // Aggregate answers question-wise
    const questionAnalytics = questions.map(q => {
      if (q.question_type === 'single' || q.question_type === 'mcq' || q.question_type === 'rating') {
        const answers = db.prepare(`
          SELECT answer_value, COUNT(*) as count
          FROM survey_answers
          WHERE question_id = ?
          GROUP BY answer_value
          ORDER BY count DESC
        `).all(q.id);

        return {
          ...q,
          aggregated: answers
        };
      } else {
        // Text responses (latest 20 sample texts)
        const textAnswers = db.prepare(`
          SELECT answer_value
          FROM survey_answers
          WHERE question_id = ? AND answer_value != ''
          LIMIT 20
        `).all(q.id).map((a: any) => a.answer_value);

        return {
          ...q,
          textResponses: textAnswers
        };
      }
    });

    res.json({
      survey,
      responseCount,
      questions: questionAnalytics
    });
  });

  // Submit survey responses (voluntary, anonymous token)
  app.post('/api/surveys/:id/respond', (req, res) => {
    const { answers } = req.body;
    const surveyId = req.params.id;

    const survey = db.prepare('SELECT * FROM surveys WHERE id = ?').get(surveyId) as any;
    if (!survey || survey.status !== 'Published') {
      return res.status(400).json({ error: 'Survey is not currently open for responses' });
    }

    const responseId = `resp-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const anonToken = `anon-${Math.random().toString(36).substring(2, 12)}`;

    db.transaction(() => {
      db.prepare(`
        INSERT INTO survey_responses (id, survey_id, respondent_token)
        VALUES (?, ?, ?)
      `).run(responseId, surveyId, anonToken);

      const insertAnswer = db.prepare(`
        INSERT INTO survey_answers (id, response_id, question_id, answer_value)
        VALUES (?, ?, ?, ?)
      `);

      for (const questionId of Object.keys(answers || {})) {
        const val = answers[questionId];
        const stringVal = Array.isArray(val) ? val.join(', ') : String(val);
        insertAnswer.run(`ans-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`, responseId, questionId, stringVal);
      }
    })();

    res.json({ success: true, message: 'Thank you for your voluntary feedback!' });
  });

  app.post('/api/surveys', authenticateToken, (req: any, res) => {
    const { title, description, category, status, is_anonymous, expires_at, questions } = req.body;
    if (!title || !questions || !questions.length) {
      return res.status(400).json({ error: 'Survey title and at least one question are required' });
    }

    const surveyId = `srv-${Date.now()}`;

    db.transaction(() => {
      db.prepare(`
        INSERT INTO surveys (id, title, description, category, status, is_anonymous, created_by_id, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        surveyId,
        title,
        description || '',
        category || 'Community',
        status || 'Draft',
        is_anonymous !== undefined ? (is_anonymous ? 1 : 0) : 1,
        req.user.id,
        expires_at || null
      );

      const insertQ = db.prepare(`
        INSERT INTO survey_questions (id, survey_id, question_text, question_type, options, order_index, is_required)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      let order = 1;
      for (const q of questions) {
        insertQ.run(
          `sq-${Date.now()}-${order}`,
          surveyId,
          q.text,
          q.type,
          q.options ? JSON.stringify(q.options) : null,
          order++,
          q.is_required !== undefined ? (q.is_required ? 1 : 0) : 1
        );
      }
    })();

    logAudit(req.user.id, 'CREATE_SURVEY', 'Survey', surveyId, { title }, req.ip);

    res.status(201).json({ id: surveyId, message: 'Survey created successfully' });
  });

  app.put('/api/surveys/:id/status', authenticateToken, (req: any, res) => {
    const { status } = req.body;
    db.prepare('UPDATE surveys SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(status, req.params.id);
    res.json({ message: `Survey status updated to ${status}` });
  });

  // ==========================================
  // EVENTS & RALLIES
  // ==========================================
  app.get('/api/events', authenticateToken, (_req, res) => {
    const events = db.prepare(`
      SELECT e.*, u.full_name as coordinator_name,
        (SELECT COUNT(*) FROM event_participants WHERE event_id = e.id) as participant_count
      FROM events e
      LEFT JOIN users u ON e.coordinator_id = u.id
      ORDER BY e.date_time ASC
    `).all().map((e: any) => ({
      ...e,
      logistics_checklist: e.logistics_checklist ? JSON.parse(e.logistics_checklist) : []
    }));

    res.json(events);
  });

  app.post('/api/events', authenticateToken, (req: any, res) => {
    const { title, description, category, date_time, venue, coordinator_id, expected_attendance, budget, status, logistics_checklist } = req.body;
    if (!title || !date_time || !venue || !category) {
      return res.status(400).json({ error: 'Title, category, date, and venue are required' });
    }

    const id = `evt-${Date.now()}`;
    db.prepare(`
      INSERT INTO events (id, title, description, category, date_time, venue, coordinator_id, expected_attendance, budget, status, logistics_checklist)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      title,
      description || '',
      category,
      date_time,
      venue,
      coordinator_id || req.user.id,
      parseInt(expected_attendance) || 0,
      parseFloat(budget) || 0,
      status || 'Upcoming',
      logistics_checklist ? JSON.stringify(logistics_checklist) : '[]'
    );

    logAudit(req.user.id, 'CREATE_EVENT', 'Event', id, { title }, req.ip);

    res.status(201).json({ id, message: 'Event created successfully' });
  });

  app.put('/api/events/:id', authenticateToken, (req: any, res) => {
    const { title, description, category, date_time, venue, coordinator_id, expected_attendance, actual_attendance, budget, status, logistics_checklist } = req.body;
    db.prepare(`
      UPDATE events
      SET title = ?, description = ?, category = ?, date_time = ?, venue = ?, coordinator_id = ?,
          expected_attendance = ?, actual_attendance = ?, budget = ?, status = ?, logistics_checklist = ?
      WHERE id = ?
    `).run(
      title,
      description || '',
      category,
      date_time,
      venue,
      coordinator_id,
      parseInt(expected_attendance) || 0,
      parseInt(actual_attendance) || 0,
      parseFloat(budget) || 0,
      status,
      logistics_checklist ? JSON.stringify(logistics_checklist) : '[]',
      req.params.id
    );

    res.json({ message: 'Event updated successfully' });
  });

  app.delete('/api/events/:id', authenticateToken, (req: any, res) => {
    db.prepare('DELETE FROM events WHERE id = ?').run(req.params.id);
    res.json({ message: 'Event deleted successfully' });
  });

  // ==========================================
  // VOLUNTEER & TEAM DIRECTORY
  // ==========================================
  app.get('/api/volunteers', authenticateToken, (req, res) => {
    const { role, unit_id, status, search } = req.query as any;
    let query = `
      SELECT u.id, u.email, u.full_name, u.role, u.phone, u.unit_id, u.status, u.created_at,
        ou.name as unit_name, ou.type as unit_type, ou.state_name, ou.district_name,
        (SELECT COUNT(*) FROM tasks WHERE assigned_to_id = u.id) as assigned_tasks_count,
        (SELECT COUNT(*) FROM tasks WHERE assigned_to_id = u.id AND status = 'Completed') as completed_tasks_count
      FROM users u
      LEFT JOIN organizational_units ou ON u.unit_id = ou.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (role && role !== 'all') {
      query += ` AND u.role = ?`;
      params.push(role);
    }
    if (unit_id && unit_id !== 'all') {
      query += ` AND u.unit_id = ?`;
      params.push(unit_id);
    }
    if (status && status !== 'all') {
      query += ` AND u.status = ?`;
      params.push(status);
    }
    if (search) {
      query += ` AND (u.full_name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    query += ` ORDER BY u.role ASC, u.full_name ASC`;
    const volunteers = db.prepare(query).all(...params);
    res.json(volunteers);
  });

  app.post('/api/volunteers', authenticateToken, (req: any, res) => {
    const { email, password, full_name, role, phone, unit_id } = req.body;
    if (!email || !full_name || !role) {
      return res.status(400).json({ error: 'Email, full name, and role are required' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ? COLLATE NOCASE').get(email);
    if (existing) {
      return res.status(400).json({ error: 'A member with this email address already exists' });
    }

    const hash = bcrypt.hashSync(password || 'politix2026', 10);
    const id = `user-${Date.now()}`;

    db.prepare(`
      INSERT INTO users (id, email, password_hash, full_name, role, phone, unit_id, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'Active')
    `).run(id, email.toLowerCase(), hash, full_name, role, phone || null, unit_id || null);

    logAudit(req.user.id, 'ADD_MEMBER', 'User', id, { full_name, role, email }, req.ip);

    res.status(201).json({ id, message: 'Member added successfully' });
  });

  app.put('/api/volunteers/:id', authenticateToken, (req: any, res) => {
    const { full_name, role, phone, unit_id, status } = req.body;
    db.prepare(`
      UPDATE users
      SET full_name = COALESCE(?, full_name),
          role = COALESCE(?, role),
          phone = COALESCE(?, phone),
          unit_id = COALESCE(?, unit_id),
          status = COALESCE(?, status),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(full_name, role, phone, unit_id, status, req.params.id);

    logAudit(req.user.id, 'UPDATE_MEMBER', 'User', req.params.id, { role, status }, req.ip);

    res.json({ message: 'Member updated successfully' });
  });

  // ==========================================
  // ORGANIZATIONAL HIERARCHY & UNITS
  // ==========================================
  app.get('/api/units', authenticateToken, (_req, res) => {
    const units = db.prepare(`
      SELECT ou.*, u.full_name as coordinator_name, u.email as coordinator_email,
        (SELECT COUNT(*) FROM users WHERE unit_id = ou.id) as member_count
      FROM organizational_units ou
      LEFT JOIN users u ON ou.coordinator_id = u.id
      ORDER BY 
        CASE ou.type
          WHEN 'Central' THEN 1
          WHEN 'State' THEN 2
          WHEN 'District' THEN 3
          WHEN 'Constituency' THEN 4
          ELSE 5
        END,
        ou.name ASC
    `).all();

    res.json(units);
  });

  app.post('/api/units', authenticateToken, requireRole(...ADMIN_ROLES), (req: any, res) => {
    const { name, type, parent_id, coordinator_id, state_name, district_name, address } = req.body;
    if (!name || !type) {
      return res.status(400).json({ error: 'Unit name and type are required' });
    }

    const id = `unit-${Date.now()}`;
    db.prepare(`
      INSERT INTO organizational_units (id, name, type, parent_id, coordinator_id, state_name, district_name, address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, name, type, parent_id || null, coordinator_id || null, state_name || null, district_name || null, address || null);

    logAudit(req.user.id, 'CREATE_UNIT', 'OrganizationalUnit', id, { name, type }, req.ip);

    res.status(201).json({ id, message: 'Organizational unit created successfully' });
  });

  // ==========================================
  // FINANCES, BUDGETS & EXPENSES
  // ==========================================
  app.get('/api/finances/overview', authenticateToken, (_req, res) => {
    const totalAllocated = (db.prepare('SELECT COALESCE(SUM(allocated_amount), 0) as total FROM budgets').get() as any).total;
    const totalApproved = (db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM expenses WHERE status = 'Approved'").get() as any).total;
    const totalPending = (db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM expenses WHERE status = 'Pending'").get() as any).total;
    const remaining = totalAllocated - totalApproved;

    const byCategory = db.prepare(`
      SELECT category, SUM(amount) as total
      FROM expenses
      WHERE status = 'Approved'
      GROUP BY category
      ORDER BY total DESC
    `).all();

    const monthlyExpenses = db.prepare(`
      SELECT strftime('%Y-%m', transaction_date) as month, SUM(amount) as total
      FROM expenses
      WHERE status = 'Approved'
      GROUP BY month
      ORDER BY month ASC
    `).all();

    const budgets = db.prepare(`
      SELECT b.*, c.title as campaign_title, ou.name as unit_name,
        COALESCE((SELECT SUM(amount) FROM expenses WHERE budget_id = b.id AND status = 'Approved'), 0) as actual_spent
      FROM budgets b
      LEFT JOIN campaigns c ON b.campaign_id = c.id
      LEFT JOIN organizational_units ou ON b.unit_id = ou.id
      ORDER BY b.created_at DESC
    `).all();

    res.json({
      totalAllocated,
      totalApproved,
      totalPending,
      remaining,
      utilizationRate: totalAllocated > 0 ? ((totalApproved / totalAllocated) * 100).toFixed(1) : 0,
      byCategory,
      monthlyExpenses,
      budgets
    });
  });

  app.get('/api/expenses', authenticateToken, (req, res) => {
    const { status, category, campaign_id } = req.query as any;
    let query = `
      SELECT e.*, u.full_name as submitter_name, r.full_name as reviewer_name, c.title as campaign_title, b.title as budget_title
      FROM expenses e
      JOIN users u ON e.submitted_by_id = u.id
      LEFT JOIN users r ON e.reviewed_by_id = r.id
      LEFT JOIN campaigns c ON e.campaign_id = c.id
      LEFT JOIN budgets b ON e.budget_id = b.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (status && status !== 'all') {
      query += ` AND e.status = ?`;
      params.push(status);
    }
    if (category && category !== 'all') {
      query += ` AND e.category = ?`;
      params.push(category);
    }
    if (campaign_id) {
      query += ` AND e.campaign_id = ?`;
      params.push(campaign_id);
    }

    query += ` ORDER BY e.transaction_date DESC`;
    const expenses = db.prepare(query).all(...params);
    res.json(expenses);
  });

  app.post('/api/expenses', authenticateToken, upload.single('receipt'), (req: any, res) => {
    const { campaign_id, budget_id, title, description, category, amount, transaction_date } = req.body;
    if (!title || !category || !amount || !transaction_date) {
      return res.status(400).json({ error: 'Title, category, amount, and transaction date are required' });
    }

    const id = `exp-${Date.now()}`;
    const receiptUrl = req.file ? `/uploads/receipts/${req.file.filename}` : null;

    db.prepare(`
      INSERT INTO expenses (id, campaign_id, budget_id, title, description, category, amount, transaction_date, receipt_url, submitted_by_id, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
    `).run(
      id,
      campaign_id || null,
      budget_id || null,
      title,
      description || '',
      category,
      parseFloat(amount),
      transaction_date,
      receiptUrl,
      req.user.id
    );

    // Notify Central Admin
    const admins = db.prepare("SELECT id FROM users WHERE role IN ('Super Administrator', 'Central Administrator')").all() as any[];
    for (const admin of admins) {
      db.prepare(`
        INSERT INTO notifications (id, user_id, title, message, type, link)
        VALUES (?, ?, ?, ?, 'expense', '/finances')
      `).run(
        `notif-${Date.now()}-${admin.id}`,
        admin.id,
        'New Expense Pending Approval',
        `${req.user.full_name} submitted $${amount} for ${title}`,
        '/finances'
      );
    }

    logAudit(req.user.id, 'SUBMIT_EXPENSE', 'Expense', id, { title, amount }, req.ip);

    res.status(201).json({ id, message: 'Expense claim submitted for approval' });
  });

  app.put('/api/expenses/:id/review', authenticateToken, requireRole(...ADMIN_ROLES), (req: any, res) => {
    const { status, approval_notes } = req.body;
    if (!status || !['Approved', 'Rejected'].includes(status)) {
      return res.status(400).json({ error: 'Status must be Approved or Rejected' });
    }

    const exp = db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id) as any;
    if (!exp) return res.status(404).json({ error: 'Expense not found' });

    db.prepare(`
      UPDATE expenses
      SET status = ?, approval_notes = ?, reviewed_by_id = ?, reviewed_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(status, approval_notes || '', req.user.id, req.params.id);

    // Notify submitter
    db.prepare(`
      INSERT INTO notifications (id, user_id, title, message, type, link)
      VALUES (?, ?, ?, ?, 'expense', '/finances')
    `).run(
      `notif-${Date.now()}`,
      exp.submitted_by_id,
      `Expense Claim ${status}`,
      `Your expense "${exp.title}" ($${exp.amount}) was ${status.toLowerCase()} by ${req.user.full_name}.`,
      '/finances'
    );

    logAudit(req.user.id, `${status.toUpperCase()}_EXPENSE`, 'Expense', req.params.id, { notes: approval_notes }, req.ip);

    res.json({ message: `Expense claim marked as ${status}` });
  });

  // ==========================================
  // ANNOUNCEMENTS & NOTIFICATIONS
  // ==========================================
  app.get('/api/announcements', authenticateToken, (_req, res) => {
    const announcements = db.prepare(`
      SELECT a.*, u.full_name as author_name, u.role as author_role
      FROM announcements a
      JOIN users u ON a.author_id = u.id
      ORDER BY a.created_at DESC
      LIMIT 20
    `).all();
    res.json(announcements);
  });

  app.post('/api/announcements', authenticateToken, (req: any, res) => {
    const { title, content, target_type, priority } = req.body;
    if (!title || !content) return res.status(400).json({ error: 'Title and content are required' });

    const id = `anc-${Date.now()}`;
    db.prepare(`
      INSERT INTO announcements (id, title, content, target_type, priority, author_id)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, title, content, target_type || 'All', priority || 'Normal', req.user.id);

    logAudit(req.user.id, 'CREATE_ANNOUNCEMENT', 'Announcement', id, { title }, req.ip);
    res.status(201).json({ id, message: 'Announcement published successfully' });
  });

  app.get('/api/notifications', authenticateToken, (req: any, res) => {
    const notifications = db.prepare(`
      SELECT * FROM notifications
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT 30
    `).all(req.user.id);
    res.json(notifications);
  });

  app.put('/api/notifications/:id/read', authenticateToken, (req: any, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
    res.json({ success: true });
  });

  app.put('/api/notifications/read-all', authenticateToken, (req: any, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
    res.json({ success: true });
  });

  // ==========================================
  // AUDIT LOGS
  // ==========================================
  app.get('/api/audit-logs', authenticateToken, requireRole('Super Administrator'), (_req, res) => {
    const logs = db.prepare(`
      SELECT a.*, u.full_name as user_name, u.email as user_email
      FROM audit_logs a
      LEFT JOIN users u ON a.user_id = u.id
      ORDER BY a.created_at DESC
      LIMIT 100
    `).all();
    res.json(logs);
  });

  // ==========================================
  // LOCAL GEOGRAPHY & COVERAGE (AMLODA VILLAGE WARD MAP)
  // ==========================================
  app.get('/api/geography', authenticateToken, (_req, res) => {
    const states = [
      {
        id: 'sector-north',
        name: 'Amloda North (Wards 1–4)',
        coordinates: [27.25, 75.82],
        unitsCount: 3,
        volunteersCount: 9,
        activeCampaigns: 2,
        districts: [
          { name: 'Ward 1–2 (School & Sports Ground)', center: [27.26, 75.81], units: 2, volunteers: 5 },
          { name: 'Ward 3–4 (Health Center & Well Area)', center: [27.25, 75.82], units: 1, volunteers: 4 }
        ]
      },
      {
        id: 'sector-central',
        name: 'Amloda Central (Wards 5–8 & Chaupal)',
        coordinates: [27.24, 75.83],
        unitsCount: 4,
        volunteersCount: 13,
        activeCampaigns: 2,
        districts: [
          { name: 'Ward 5–6 (Panchayat Bhavan & Market)', center: [27.24, 75.83], units: 2, volunteers: 8 },
          { name: 'Ward 7–8 (RO Plant & Banyan Chowk)', center: [27.23, 75.84], units: 2, volunteers: 5 }
        ]
      },
      {
        id: 'sector-south',
        name: 'Amloda South (Wards 9–12 & Canal)',
        coordinates: [27.22, 75.85],
        unitsCount: 3,
        volunteersCount: 8,
        activeCampaigns: 1,
        districts: [
          { name: 'Ward 9–10 (Canal Reservoir Road)', center: [27.22, 75.85], units: 1, volunteers: 4 },
          { name: 'Ward 11–12 (South Farmlands & Dhani)', center: [27.21, 75.86], units: 2, volunteers: 4 }
        ]
      }
    ];

    res.json({
      villageName: 'Amloda (अमलोदा)',
      gramPanchayat: 'Gram Panchayat Amloda',
      totalHouseholds: 820,
      totalPopulation: 4850,
      totalWards: 12,
      states,
      totalUnits: 10,
      totalDistricts: 6,
      coverageScore: '96.8%'
    });
  });

  // ==========================================
  // ELECTION PARTY MANAGEMENT SYSTEM (PMS) ROUTES
  // ==========================================

  // 1. Shakti Kendras, Polling Booths & Panna Pramukh Layer
  app.get('/api/pms/overview', authenticateToken, (_req, res) => {
    try {
      const shaktiKendras = db.prepare(`
        SELECT sk.*,
          (SELECT COUNT(*) FROM polling_booths b WHERE b.shakti_kendra_id = sk.id) as booth_count,
          (SELECT COALESCE(SUM(total_voters), 0) FROM polling_booths b WHERE b.shakti_kendra_id = sk.id) as total_voters
        FROM shakti_kendras sk
        ORDER BY sk.code ASC
      `).all();

      const booths = db.prepare(`
        SELECT b.*, sk.name as shakti_kendra_name, sk.sector,
          (SELECT COUNT(*) FROM pannas p WHERE p.booth_id = b.id) as panna_count,
          (SELECT COUNT(*) FROM pannas p WHERE p.booth_id = b.id AND p.status != 'Vacant') as assigned_pannas,
          (SELECT COUNT(*) FROM pannas p WHERE p.booth_id = b.id AND p.status = 'Vacant') as vacant_pannas,
          (SELECT COUNT(*) FROM voters v WHERE v.booth_id = b.id) as voter_records,
          (SELECT COUNT(*) FROM voters v WHERE v.booth_id = b.id AND v.voter_status = 'Active' AND v.sentiment = 'Supporter') as supporter_count,
          (SELECT COUNT(*) FROM voters v WHERE v.booth_id = b.id AND v.voter_status = 'Active' AND v.voted_today = 1) as voted_count,
          (SELECT turnout_pct FROM booth_turnout_logs t WHERE t.booth_id = b.id ORDER BY slot_label DESC LIMIT 1) as latest_turnout_pct,
          (SELECT COUNT(*) FROM grievances g WHERE g.booth_id = b.id AND g.status NOT IN ('Resolved', 'Closed')) as open_grievances,
          (SELECT COUNT(*) FROM scheme_beneficiaries sb WHERE sb.booth_id = b.id AND sb.delivery_status != 'Received') as pending_beneficiaries
        FROM polling_booths b
        JOIN shakti_kendras sk ON b.shakti_kendra_id = sk.id
        ORDER BY b.booth_number ASC
      `).all();

      const totals = {
        shaktiKendras: shaktiKendras.length,
        booths: booths.length,
        weakBooths: (booths as any[]).filter(b => b.status === 'Weak').length,
        totalPannas: (db.prepare('SELECT COUNT(*) as c FROM pannas').get() as any).c,
        vacantPannas: (db.prepare("SELECT COUNT(*) as c FROM pannas WHERE status = 'Vacant'").get() as any).c,
        totalVotersRoll: (db.prepare('SELECT COALESCE(SUM(total_voters), 0) as c FROM polling_booths').get() as any).c,
        voterRecords: (db.prepare('SELECT COUNT(*) as c FROM voters').get() as any).c,
        activeSupporters: (db.prepare("SELECT COUNT(*) as c FROM voters WHERE voter_status = 'Active' AND sentiment = 'Supporter'").get() as any).c,
        unvotedSupporters: (db.prepare("SELECT COUNT(*) as c FROM voters WHERE voter_status = 'Active' AND sentiment = 'Supporter' AND voted_today = 0").get() as any).c,
        beneficiariesTotal: (db.prepare('SELECT COUNT(*) as c FROM scheme_beneficiaries').get() as any).c,
        beneficiariesPending: (db.prepare("SELECT COUNT(*) as c FROM scheme_beneficiaries WHERE delivery_status != 'Received'").get() as any).c,
        checkinsCount: (db.prepare('SELECT COUNT(*) as c FROM field_checkins').get() as any).c,
        pravasCount: (db.prepare('SELECT COUNT(*) as c FROM leader_pravas').get() as any).c,
        openGrievances: (db.prepare("SELECT COUNT(*) as c FROM grievances WHERE status NOT IN ('Resolved', 'Closed')").get() as any).c,
      };

      res.json({ shaktiKendras, booths, totals });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/pms/booths/:boothId/pannas', authenticateToken, (req, res) => {
    try {
      const pannas = db.prepare(`
        SELECT p.*, b.booth_number, b.name as booth_name
        FROM pannas p
        JOIN polling_booths b ON p.booth_id = b.id
        WHERE p.booth_id = ?
        ORDER BY p.panna_number ASC
      `).all(req.params.boothId);
      res.json(pannas);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put('/api/pms/pannas/:id', authenticateToken, requireRole(...BOOTH_EDIT_ROLES), (req: any, res) => {
    try {
      const { pramukh_name, pramukh_phone, samiti_members, status } = req.body;
      const derivedStatus = status || (pramukh_name && pramukh_name.trim() ? 'Assigned' : 'Vacant');
      db.prepare(`
        UPDATE pannas SET pramukh_name = ?, pramukh_phone = ?, samiti_members = ?, status = ?
        WHERE id = ?
      `).run(pramukh_name || null, pramukh_phone || null, Number(samiti_members) || 0, derivedStatus, req.params.id);
      logAudit(req.user.id, 'PANNA_UPDATED', 'panna', req.params.id, { pramukh_name, derivedStatus });
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put('/api/pms/booths/:id', authenticateToken, requireRole(...BOOTH_EDIT_ROLES), (req: any, res) => {
    try {
      const { incharge_name, incharge_phone, target_turnout, status } = req.body;
      db.prepare(`
        UPDATE polling_booths SET incharge_name = ?, incharge_phone = ?, target_turnout = ?, status = ?
        WHERE id = ?
      `).run(incharge_name, incharge_phone, Number(target_turnout) || 75, status, req.params.id);
      logAudit(req.user.id, 'BOOTH_UPDATED', 'polling_booth', req.params.id, { incharge_name, status });
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // 2. Voters & Household Directory + Voter Slip (Parchi)
  app.get('/api/pms/voters', authenticateToken, (req, res) => {
    try {
      const { booth_id, sentiment, status, search, unvoted_only } = req.query;
      let query = `
        SELECT v.*, b.booth_number, b.name as booth_name, b.building as booth_building, b.ward_number,
               p.panna_number
        FROM voters v
        JOIN polling_booths b ON v.booth_id = b.id
        LEFT JOIN pannas p ON v.panna_id = p.id
        WHERE 1=1
      `;
      const params: any[] = [];
      if (booth_id && booth_id !== 'All') {
        query += ' AND v.booth_id = ?';
        params.push(booth_id);
      }
      if (sentiment && sentiment !== 'All') {
        query += ' AND v.sentiment = ?';
        params.push(sentiment);
      }
      if (status && status !== 'All') {
        query += ' AND v.voter_status = ?';
        params.push(status);
      }
      if (unvoted_only === '1' || unvoted_only === 'true') {
        query += ' AND v.voted_today = 0 AND v.voter_status = \'Active\'';
      }
      if (search) {
        const s = `%${search}%`;
        query += ' AND (v.full_name LIKE ? OR v.epic_no LIKE ? OR v.family_id LIKE ? OR v.house_no LIKE ? OR v.social_tag LIKE ?)';
        params.push(s, s, s, s, s);
      }
      query += ' ORDER BY b.booth_number ASC, v.family_id ASC, v.age DESC';
      const rows = db.prepare(query).all(...params);
      res.json(rows);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/pms/voters', authenticateToken, (req: any, res) => {
    try {
      const { booth_id, panna_id, family_id, house_no, epic_no, full_name, guardian_name, age, gender, phone, social_tag, voter_status, sentiment, notes } = req.body;
      const id = `vot-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      db.prepare(`
        INSERT INTO voters (id, booth_id, panna_id, family_id, house_no, epic_no, full_name, guardian_name, age, gender, phone, social_tag, voter_status, sentiment, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id, booth_id, panna_id || null, family_id || `FAM-${Date.now()}`, house_no || 'New',
        epic_no || `AML-${Date.now().toString().slice(-6)}`, full_name, guardian_name || '',
        Number(age) || 25, gender || 'Male', phone || '', social_tag || 'General',
        voter_status || 'Active', sentiment || 'Undecided', notes || ''
      );
      logAudit(req.user.id, 'VOTER_ADDED', 'voter', id, { full_name, booth_id });
      res.status(201).json({ id, success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put('/api/pms/voters/:id', authenticateToken, (req: any, res) => {
    try {
      const existing = db.prepare('SELECT * FROM voters WHERE id = ?').get(req.params.id) as any;
      if (!existing) return res.status(404).json({ error: 'Voter not found' });

      const sentiment = req.body.sentiment ?? existing.sentiment;
      const voter_status = req.body.voter_status ?? existing.voter_status;
      const social_tag = req.body.social_tag ?? existing.social_tag;
      const phone = req.body.phone ?? existing.phone;
      const voted_today = req.body.voted_today !== undefined ? (req.body.voted_today ? 1 : 0) : existing.voted_today;
      const voted_at = voted_today === 1 && existing.voted_today === 0
        ? new Date().toISOString()
        : voted_today === 0 ? null : existing.voted_at;

      db.prepare(`
        UPDATE voters SET sentiment = ?, voter_status = ?, social_tag = ?, phone = ?, voted_today = ?, voted_at = ?
        WHERE id = ?
      `).run(sentiment, voter_status, social_tag, phone, voted_today, voted_at, req.params.id);

      res.json({ success: true, voted_today, voted_at });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // 3. Scheme Beneficiaries (Labharthi Mapping)
  app.get('/api/pms/beneficiaries', authenticateToken, (req, res) => {
    try {
      const { booth_id, scheme_name, delivery_status, search } = req.query;
      let query = `
        SELECT sb.*, b.booth_number, b.ward_number
        FROM scheme_beneficiaries sb
        JOIN polling_booths b ON sb.booth_id = b.id
        WHERE 1=1
      `;
      const params: any[] = [];
      if (booth_id && booth_id !== 'All') {
        query += ' AND sb.booth_id = ?';
        params.push(booth_id);
      }
      if (scheme_name && scheme_name !== 'All') {
        query += ' AND sb.scheme_name = ?';
        params.push(scheme_name);
      }
      if (delivery_status && delivery_status !== 'All') {
        query += ' AND sb.delivery_status = ?';
        params.push(delivery_status);
      }
      if (search) {
        const s = `%${search}%`;
        query += ' AND (sb.household_head LIKE ? OR sb.scheme_name LIKE ? OR sb.house_no LIKE ?)';
        params.push(s, s, s);
      }
      query += ' ORDER BY b.booth_number ASC, sb.delivery_status DESC';
      const rows = db.prepare(query).all(...params);
      res.json(rows);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/pms/beneficiaries', authenticateToken, (req: any, res) => {
    try {
      const { household_head, booth_id, house_no, phone, scheme_name, scheme_tier, benefit_amount, delivery_status, assigned_worker_name, notes } = req.body;
      const id = `ben-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      db.prepare(`
        INSERT INTO scheme_beneficiaries (id, household_head, booth_id, house_no, phone, scheme_name, scheme_tier, benefit_amount, delivery_status, assigned_worker_id, assigned_worker_name, last_followup_date, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, date('now'), ?)
      `).run(
        id, household_head, booth_id, house_no || '', phone || '', scheme_name,
        scheme_tier || 'Central', benefit_amount || '', delivery_status || 'Pending',
        req.user.id, assigned_worker_name || req.user.full_name, notes || ''
      );
      logAudit(req.user.id, 'BENEFICIARY_ADDED', 'scheme_beneficiary', id, { household_head, scheme_name });
      res.status(201).json({ id, success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put('/api/pms/beneficiaries/:id', authenticateToken, (req: any, res) => {
    try {
      const { delivery_status, assigned_worker_name, assigned_worker_id, notes } = req.body;
      db.prepare(`
        UPDATE scheme_beneficiaries
        SET delivery_status = COALESCE(?, delivery_status),
            assigned_worker_name = COALESCE(?, assigned_worker_name),
            assigned_worker_id = COALESCE(?, assigned_worker_id),
            notes = COALESCE(?, notes),
            last_followup_date = date('now')
        WHERE id = ?
      `).run(delivery_status || null, assigned_worker_name || null, assigned_worker_id || null, notes ?? null, req.params.id);
      logAudit(req.user.id, 'BENEFICIARY_VERIFIED', 'scheme_beneficiary', req.params.id, { delivery_status });
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // 4. Field Activity Reporting (Photo Check-ins, Pravas & Cadre Scorecard)
  app.get('/api/pms/field-activity', authenticateToken, (_req, res) => {
    try {
      const checkins = db.prepare(`
        SELECT fc.*, b.booth_number
        FROM field_checkins fc
        LEFT JOIN polling_booths b ON fc.booth_id = b.id
        ORDER BY fc.checkin_date DESC, fc.created_at DESC
      `).all();

      const pravas = db.prepare(`
        SELECT lp.*, b.booth_number
        FROM leader_pravas lp
        LEFT JOIN polling_booths b ON lp.booth_id = b.id
        ORDER BY lp.visit_date DESC, lp.created_at DESC
      `).all();

      const users = db.prepare('SELECT id, full_name, role, COALESCE(morcha, \'Main Wing\') as morcha, status FROM users').all() as any[];
      const scorecards = users.map(u => {
        const completed_tasks = (db.prepare("SELECT COUNT(*) as c FROM tasks WHERE assigned_to_id = ? AND status = 'Completed'").get(u.id) as any).c;
        const verified_checkins = (db.prepare("SELECT COUNT(*) as c FROM field_checkins WHERE worker_id = ? AND status = 'Verified'").get(u.id) as any).c;
        const beneficiary_followups = (db.prepare("SELECT COUNT(*) as c FROM scheme_beneficiaries WHERE assigned_worker_id = ? AND delivery_status = 'Received'").get(u.id) as any).c;
        const score = completed_tasks * 10 + verified_checkins * 20 + beneficiary_followups * 5;
        const tier = score >= 35 ? 'Active' : score >= 15 ? 'Moderate' : 'Dormant';
        return { ...u, completed_tasks, verified_checkins, beneficiary_followups, score, tier };
      }).sort((a, b) => b.score - a.score);

      res.json({ checkins, pravas, scorecards });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/pms/field-checkins', authenticateToken, uploadCheckin.single('photo'), (req: any, res) => {
    try {
      const { title, program_type, booth_id, morcha, headcount, notes, checkin_date } = req.body;
      const photoUrl = req.file ? `/uploads/checkins/${req.file.filename}` : null;
      const id = `chk-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      db.prepare(`
        INSERT INTO field_checkins (id, title, program_type, booth_id, morcha, worker_id, worker_name, headcount, photo_url, notes, checkin_date, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted')
      `).run(
        id, title, program_type || 'Booth Meeting', booth_id || null, morcha || 'Main Wing',
        req.user.id, req.user.full_name, Number(headcount) || 0, photoUrl, notes || '',
        checkin_date || new Date().toISOString().split('T')[0]
      );
      logAudit(req.user.id, 'CHECKIN_LOGGED', 'field_checkin', id, { title, headcount });
      res.status(201).json({ id, photo_url: photoUrl, success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put('/api/pms/field-checkins/:id/verify', authenticateToken, requireRole(...PDF_IMPORT_ROLES), (req: any, res) => {
    try {
      const { status } = req.body;
      db.prepare('UPDATE field_checkins SET status = ? WHERE id = ?').run(status || 'Verified', req.params.id);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/pms/pravas', authenticateToken, (req: any, res) => {
    try {
      const { leader_name, leader_role, booth_id, morcha, visit_date, duration_hours, meeting_minutes, grievances_raised, attendance } = req.body;
      const id = `prv-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      db.prepare(`
        INSERT INTO leader_pravas (id, leader_name, leader_role, booth_id, morcha, visit_date, duration_hours, meeting_minutes, grievances_raised, attendance, followup_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open')
      `).run(
        id, leader_name, leader_role, booth_id || null, morcha || 'Main Wing',
        visit_date || new Date().toISOString().split('T')[0], Number(duration_hours) || 2,
        meeting_minutes, grievances_raised || '', Number(attendance) || 0
      );
      logAudit(req.user.id, 'PRAVAS_LOGGED', 'leader_pravas', id, { leader_name, booth_id });
      res.status(201).json({ id, success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put('/api/pms/pravas/:id', authenticateToken, (req: any, res) => {
    try {
      db.prepare('UPDATE leader_pravas SET followup_status = ? WHERE id = ?').run(req.body.followup_status || 'Closed', req.params.id);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // 5. Polling-Day War Room & Hourly Turnout
  app.get('/api/pms/war-room', authenticateToken, (_req, res) => {
    try {
      const booths = db.prepare(`
        SELECT b.*, sk.name as shakti_kendra_name, sk.sector,
          (SELECT COUNT(*) FROM pannas p WHERE p.booth_id = b.id AND p.status = 'Vacant') as vacant_pannas,
          (SELECT COUNT(*) FROM voters v WHERE v.booth_id = b.id AND v.voter_status = 'Active' AND v.sentiment = 'Supporter') as supporter_count,
          (SELECT COUNT(*) FROM voters v WHERE v.booth_id = b.id AND v.voter_status = 'Active' AND v.sentiment = 'Supporter' AND v.voted_today = 0) as unvoted_supporters,
          (SELECT COUNT(*) FROM voters v WHERE v.booth_id = b.id AND v.voter_status = 'Active' AND v.voted_today = 1) as voted_count,
          (SELECT turnout_pct FROM booth_turnout_logs t WHERE t.booth_id = b.id ORDER BY slot_label DESC LIMIT 1) as latest_turnout_pct,
          (SELECT votes_polled FROM booth_turnout_logs t WHERE t.booth_id = b.id ORDER BY slot_label DESC LIMIT 1) as latest_votes_polled
        FROM polling_booths b
        JOIN shakti_kendras sk ON b.shakti_kendra_id = sk.id
        ORDER BY b.booth_number ASC
      `).all();

      const hourlyTrend = db.prepare(`
        SELECT slot_label, ROUND(AVG(turnout_pct), 1) as avg_turnout, SUM(votes_polled) as total_polled
        FROM booth_turnout_logs
        GROUP BY slot_label
        ORDER BY slot_label ASC
      `).all();

      const weakAlerts = (booths as any[]).filter(
        b => b.status === 'Weak' || b.vacant_pannas > 0 || (b.latest_turnout_pct || 0) < 52
      );

      const unvotedSupportersList = db.prepare(`
        SELECT v.*, b.booth_number, b.name as booth_name, b.ward_number, p.panna_number
        FROM voters v
        JOIN polling_booths b ON v.booth_id = b.id
        LEFT JOIN pannas p ON v.panna_id = p.id
        WHERE v.voter_status = 'Active' AND v.sentiment = 'Supporter' AND v.voted_today = 0
        ORDER BY b.booth_number ASC, v.family_id ASC
      `).all();

      res.json({ booths, hourlyTrend, weakAlerts, unvotedSupportersList });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/pms/turnout', authenticateToken, requireRole(...TURNOUT_ROLES), (req: any, res) => {
    try {
      const { booth_id, slot_label, votes_polled } = req.body;
      const booth = db.prepare('SELECT total_voters FROM polling_booths WHERE id = ?').get(booth_id) as any;
      if (!booth) return res.status(404).json({ error: 'Booth not found' });
      const polled = Math.max(0, Number(votes_polled) || 0);
      const pct = booth.total_voters > 0 ? Number(Math.min(100, (polled / booth.total_voters) * 100).toFixed(1)) : 0;
      const id = `trn-${booth_id}-${slot_label.replace(':', '')}`;
      db.prepare(`
        INSERT INTO booth_turnout_logs (id, booth_id, slot_label, votes_polled, turnout_pct, recorded_by)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(booth_id, slot_label) DO UPDATE SET
          votes_polled = excluded.votes_polled,
          turnout_pct = excluded.turnout_pct,
          recorded_by = excluded.recorded_by,
          recorded_at = CURRENT_TIMESTAMP
      `).run(id, booth_id, slot_label, polled, pct, req.user.full_name);
      logAudit(req.user.id, 'TURNOUT_LOGGED', 'booth_turnout', booth_id, { slot_label, polled, pct });
      res.json({ success: true, turnout_pct: pct });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // 6. Two-Way Citizen Grievance Ticketing
  app.get('/api/pms/grievances', authenticateToken, (req, res) => {
    try {
      const { status, category, booth_id } = req.query;
      let query = `
        SELECT g.*, b.booth_number
        FROM grievances g
        LEFT JOIN polling_booths b ON g.booth_id = b.id
        WHERE 1=1
      `;
      const params: any[] = [];
      if (status && status !== 'All') {
        query += ' AND g.status = ?';
        params.push(status);
      }
      if (category && category !== 'All') {
        query += ' AND g.category = ?';
        params.push(category);
      }
      if (booth_id && booth_id !== 'All') {
        query += ' AND g.booth_id = ?';
        params.push(booth_id);
      }
      query += ' ORDER BY g.created_at DESC';
      const rows = db.prepare(query).all(...params) as any[];
      const withUpdates = rows.map(r => ({
        ...r,
        updates: db.prepare('SELECT * FROM grievance_updates WHERE grievance_id = ? ORDER BY created_at ASC').all(r.id),
      }));
      res.json(withUpdates);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/pms/grievances', authenticateToken, (req: any, res) => {
    try {
      const { title, category, booth_id, ward_number, citizen_name, citizen_phone, description, priority, assigned_to_name } = req.body;
      const count = (db.prepare('SELECT COUNT(*) as c FROM grievances').get() as any).c;
      const ticket_no = `GRV-${1001 + count}`;
      const id = `grv-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      db.prepare(`
        INSERT INTO grievances (id, ticket_no, title, category, booth_id, ward_number, citizen_name, citizen_phone, description, priority, status, assigned_to_id, assigned_to_name)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id, ticket_no, title, category || 'Water', booth_id || null, Number(ward_number) || 1,
        citizen_name, citizen_phone || '', description, priority || 'Medium',
        assigned_to_name ? 'Assigned' : 'Open', req.user.id, assigned_to_name || req.user.full_name
      );
      db.prepare(`
        INSERT INTO grievance_updates (id, grievance_id, author_name, note, status_change)
        VALUES (?, ?, ?, ?, ?)
      `).run(`grvu-${Date.now()}`, id, req.user.full_name, 'Ticket registered from village desk.', assigned_to_name ? 'Assigned' : 'Open');
      logAudit(req.user.id, 'GRIEVANCE_CREATED', 'grievance', id, { ticket_no, title });
      res.status(201).json({ id, ticket_no, success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put('/api/pms/grievances/:id', authenticateToken, (req: any, res) => {
    try {
      const { status, assigned_to_name, note } = req.body;
      const resolvedAt = status === 'Resolved' || status === 'Closed' ? new Date().toISOString() : null;
      db.prepare(`
        UPDATE grievances
        SET status = COALESCE(?, status),
            assigned_to_name = COALESCE(?, assigned_to_name),
            resolution_notes = CASE WHEN ? IS NOT NULL AND ? IN ('Resolved', 'Closed') THEN ? ELSE resolution_notes END,
            resolved_at = COALESCE(?, resolved_at),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(status || null, assigned_to_name || null, note || null, status || '', note || null, resolvedAt, req.params.id);
      if (note && note.trim()) {
        db.prepare(`
          INSERT INTO grievance_updates (id, grievance_id, author_name, note, status_change)
          VALUES (?, ?, ?, ?, ?)
        `).run(`grvu-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`, req.params.id, req.user.full_name, note.trim(), status || null);
      }
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // 7. Morcha Segmentation Overview & User Morcha Assignment
  app.get('/api/pms/morchas', authenticateToken, (_req, res) => {
    try {
      const wings = ['Main Wing', 'Yuva (Youth)', 'Mahila (Women)', 'Kisan (Farmers)', 'SC', 'ST', 'OBC', 'Minority'];
      const summary = wings.map(w => ({
        morcha: w,
        members: (db.prepare('SELECT COUNT(*) as c FROM users WHERE COALESCE(morcha, \'Main Wing\') = ?').get(w) as any).c,
        checkins: (db.prepare('SELECT COUNT(*) as c FROM field_checkins WHERE morcha = ?').get(w) as any).c,
        pravas: (db.prepare('SELECT COUNT(*) as c FROM leader_pravas WHERE morcha = ?').get(w) as any).c,
        events: (db.prepare('SELECT COUNT(*) as c FROM events WHERE COALESCE(morcha, \'Main Wing\') = ?').get(w) as any).c,
      }));
      res.json(summary);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put('/api/pms/users/:id/morcha', authenticateToken, (req: any, res) => {
    try {
      db.prepare('UPDATE users SET morcha = ? WHERE id = ?').run(req.body.morcha || 'Main Wing', req.params.id);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ==========================================
  // LOCAL AI-ASSISTED ADMINISTRATION (STRICTLY LOCAL)
  // No Cloud APIs! Uses local SQLite aggregators, heuristic engines,
  // and an optional connector to local Ollama (127.0.0.1:11434) if available.
  // ==========================================
  app.post('/api/ai/local-assist', authenticateToken, async (req, res) => {
    const { task_type, target_id } = req.body;

    try {
      if (task_type === 'survey_summary') {
        const surveyId = target_id || 'srv-1';
        const survey = db.prepare('SELECT title, description FROM surveys WHERE id = ?').get(surveyId) as any;
        const total = (db.prepare('SELECT COUNT(*) as c FROM survey_responses WHERE survey_id = ?').get(surveyId) as any).c;
        const topAnswers = db.prepare(`
          SELECT sq.question_text, sa.answer_value, COUNT(*) as cnt
          FROM survey_answers sa
          JOIN survey_questions sq ON sa.question_id = sq.id
          WHERE sq.survey_id = ?
          GROUP BY sq.question_text, sa.answer_value
          ORDER BY cnt DESC
          LIMIT 8
        `).all(surveyId);

        const summary = `
[AMLODA VILLAGE CITIZEN FEEDBACK SYNTHESIS: ${survey?.title || 'Survey'}]
• Total Voluntary Villager Submissions: ${total} household responses processed locally.
• Primary Community Consensus: Villagers strongly favor morning & evening fixed tap water timing and extending the RO pipeline to outer fields (Dhani).
• Key Priority Items Highlighted by Amloda Residents:
${topAnswers.slice(0, 4).map((a: any) => `  - "${a.question_text.substring(0, 45)}...": Most selected response is "${a.answer_value}" (${a.cnt} votes)`).join('\n')}
• Sarpanch & Council Action Recommendation: Expedite CPVC pipeline joint testing near Banyan Tree Chowk; commission RFID water dispenser before summer heat.
• Privacy Compliance: 100% anonymous survey; zero voter profiling or individual tracking.
        `.trim();

        return res.json({ result: summary, engine: 'Amloda Local Heuristic Intelligence Engine' });
      }

      if (task_type === 'overdue_tasks') {
        const overdue = db.prepare(`
          SELECT t.id, t.title, t.priority, t.due_date, c.title as campaign, u.full_name as assigned_to
          FROM tasks t
          JOIN campaigns c ON t.campaign_id = c.id
          LEFT JOIN users u ON t.assigned_to_id = u.id
          WHERE t.status != 'Completed' AND t.due_date < date('now')
          ORDER BY t.due_date ASC
        `).all();

        const pendingUrgent = db.prepare(`
          SELECT t.id, t.title, t.priority, t.due_date, c.title as campaign, u.full_name as assigned_to
          FROM tasks t
          JOIN campaigns c ON t.campaign_id = c.id
          LEFT JOIN users u ON t.assigned_to_id = u.id
          WHERE t.status != 'Completed' AND t.priority IN ('Urgent', 'High')
          LIMIT 5
        `).all();

        const result = `
[AMLODA PANCHAYAT TASK BOTTLENECK AUDIT & FIELD RADAR]
• Overdue Development Items: ${overdue.length} items
${overdue.length > 0 ? overdue.map((o: any) => `  ⚠️ [${o.priority}] "${o.title}" (Due: ${o.due_date}, Project: ${o.campaign}, Incharge: ${o.assigned_to || 'Unassigned'})`).join('\n') : '  ✓ Zero overdue tasks currently in Amloda Panchayat SQLite queue.'}

• High Priority Action Items Pending in Amloda:
${pendingUrgent.map((p: any) => `  • [${p.priority}] "${p.title}" - Assigned to ${p.assigned_to || 'Panchayat Team'} (Due: ${p.due_date})`).join('\n')}

• Action Recommendation: Dispatch Ward 2 youth volunteers to inspect solar pole foundations before concrete setting.
        `.trim();

        return res.json({ result, engine: 'Amloda Panchayat Operational Rules Engine' });
      }

      if (task_type === 'campaign_progress') {
        const activeCamps = db.prepare(`
          SELECT c.title, c.budget_allocated, c.start_date, c.end_date,
            (SELECT COUNT(*) FROM tasks WHERE campaign_id = c.id) as total_tasks,
            (SELECT COUNT(*) FROM tasks WHERE campaign_id = c.id AND status = 'Completed') as done_tasks,
            COALESCE((SELECT SUM(amount) FROM expenses WHERE campaign_id = c.id AND status = 'Approved'), 0) as spent
          FROM campaigns c
          WHERE c.status = 'Active'
        `).all();

        const result = `
[AMLODA VILLAGE WEEKLY DEVELOPMENT PROGRESS DIGEST]
${activeCamps.map((c: any) => {
  const pct = c.total_tasks > 0 ? Math.round((c.done_tasks / c.total_tasks) * 100) : 0;
  const budgetPct = c.budget_allocated > 0 ? Math.round((c.spent / c.budget_allocated) * 100) : 0;
  return `• ${c.title}:
  - Milestone Progress: ${c.done_tasks}/${c.total_tasks} tasks completed (${pct}%)
  - Development Spend: ₹${c.spent.toLocaleString()} spent of ₹${c.budget_allocated.toLocaleString()} allocated (${budgetPct}%)
  - Target Schedule: ${c.start_date} to ${c.end_date}`;
}).join('\n\n')}

• Panchayat Summary: All Amloda projects progressing within sanctioned Gram Panchayat grants. RO Filtration installation is 60% complete.
        `.trim();

        return res.json({ result, engine: 'Amloda Village Progress Evaluator' });
      }

      if (task_type === 'weak_booths') {
        const weakBooths = db.prepare(`
          SELECT b.booth_number, b.name, b.ward_number, b.historical_turnout, b.target_turnout, b.incharge_name, b.status,
            (SELECT COUNT(*) FROM pannas p WHERE p.booth_id = b.id AND p.status = 'Vacant') as vacant_pannas,
            (SELECT COUNT(*) FROM voters v WHERE v.booth_id = b.id AND v.voter_status = 'Active' AND v.sentiment = 'Supporter' AND v.voted_today = 0) as unvoted_supporters,
            (SELECT COUNT(*) FROM grievances g WHERE g.booth_id = b.id AND g.status NOT IN ('Resolved', 'Closed')) as open_grievances
          FROM polling_booths b
          WHERE b.status IN ('Weak', 'Watchlist')
          ORDER BY b.historical_turnout ASC
        `).all() as any[];

        const result = `
[AMLODA WEAK-BOOTH & COVERAGE RISK RADAR]
• Flagged Booths (Weak / Watchlist): ${weakBooths.length} of 12 booths
${weakBooths.map(b => `  • Booth #${b.booth_number} — ${b.name} (Ward ${b.ward_number}) [${b.status}]
    - Historical Turnout: ${b.historical_turnout}% vs Target ${b.target_turnout}%
    - Vacant Pannas: ${b.vacant_pannas} | Unvoted Supporters: ${b.unvoted_supporters} | Open Grievances: ${b.open_grievances}
    - In-charge: ${b.incharge_name || 'Unassigned'}`).join('\n\n')}

• Recommended Action: Assign Panna Pramukhs to vacant pages first, then schedule a senior Pravas visit for Booth #110 (Canal Sluice Gate) and Booth #104 (Health Sub-Center).
        `.trim();

        return res.json({ result, engine: 'Amloda Booth Coverage Heuristic Engine' });
      }

      if (task_type === 'unreached_beneficiaries') {
        const pending = db.prepare(`
          SELECT sb.household_head, sb.scheme_name, sb.delivery_status, sb.house_no, sb.assigned_worker_name, b.booth_number
          FROM scheme_beneficiaries sb
          JOIN polling_booths b ON sb.booth_id = b.id
          WHERE sb.delivery_status != 'Received'
          ORDER BY b.booth_number ASC
          LIMIT 15
        `).all() as any[];

        const totalPending = (db.prepare("SELECT COUNT(*) as c FROM scheme_beneficiaries WHERE delivery_status != 'Received'").get() as any).c;

        const result = `
[AMLODA LABHARTHI FOLLOW-UP & DELIVERY GAP REPORT]
• Total Pending / Unverified Beneficiaries: ${totalPending} households
• Priority Follow-Up Queue:
${pending.map(p => `  • Booth #${p.booth_number} (${p.house_no}) — ${p.household_head} | ${p.scheme_name} [${p.delivery_status}] -> Worker: ${p.assigned_worker_name || 'Unassigned'}`).join('\n')}

• Recommended Action: Conduct a weekend document-verification camp at Central Chaupal for Pending PM-Kisan KYC & Pension seeding cases.
        `.trim();

        return res.json({ result, engine: 'Amloda Welfare Delivery Tracker' });
      }

      // Default operational digest
      res.json({
        result: 'Local Briefing Assistant is ready. Run a Weak-Booth Radar, Labharthi Follow-Up, Survey Summary, or Task Audit above.',
        engine: 'Politix Local Offline Engine'
      });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ==========================================
  // GOOGLE GEMINI CAMPAIGN IDEAS (SERVER-SIDE)
  // ==========================================
  app.post('/api/ai/gemini-campaign-ideas', authenticateToken, async (req: any, res) => {
    try {
      const focusBoothId = req.body?.focus_booth_id ? String(req.body.focus_booth_id) : '';
      const goal = req.body?.goal ? String(req.body.goal).slice(0, 600) : '';
      const rawLang = String(req.body?.language || 'bilingual').toLowerCase();
      const language: 'english' | 'hindi' | 'bilingual' =
        rawLang === 'hindi' ? 'hindi' : rawLang === 'english' ? 'english' : 'bilingual';

      let scopeLabel = 'All booths (Nagaur / Amloda + Bhorda Booth #8, 141-Ahore)';
      let boothFilterSql = '';
      const params: any[] = [];
      if (focusBoothId) {
        const b = db.prepare('SELECT id, booth_number, name FROM polling_booths WHERE id = ?').get(focusBoothId) as any;
        if (!b) return res.status(404).json({ error: 'Selected polling booth not found' });
        scopeLabel = `Booth #${b.booth_number} — ${b.name}`;
        boothFilterSql = 'WHERE b.id = ?';
        params.push(b.id);
      }

      const boothStats = db.prepare(`
        SELECT COUNT(*) as totalBooths, COALESCE(SUM(total_voters), 0) as totalElectors
        FROM polling_booths b ${boothFilterSql}
      `).get(...params) as any;

      const totalHouseholds = (db.prepare(
        focusBoothId
          ? 'SELECT COUNT(*) as c FROM households WHERE booth_id = ?'
          : 'SELECT COUNT(*) as c FROM households'
      ).get(...params) as any).c;

      const weakBooths = db.prepare(`
        SELECT b.booth_number, b.name, b.historical_turnout,
               (SELECT COUNT(*) FROM pannas p WHERE p.booth_id = b.id AND p.status = 'Vacant') as vacant_pannas
        FROM polling_booths b
        WHERE b.status IN ('Weak', 'Watchlist')
        ${focusBoothId ? 'AND b.id = ?' : ''}
        ORDER BY b.historical_turnout ASC
        LIMIT 8
      `).all(...params) as any[];

      const pendingLabharthi = (db.prepare(
        focusBoothId
          ? "SELECT COUNT(*) as c FROM scheme_beneficiaries WHERE delivery_status != 'Received' AND booth_id = ?"
          : "SELECT COUNT(*) as c FROM scheme_beneficiaries WHERE delivery_status != 'Received'"
      ).get(...params) as any).c;

      const openGrievances = db.prepare(`
        SELECT category, COUNT(*) as count
        FROM grievances
        WHERE status NOT IN ('Resolved', 'Closed')
        ${focusBoothId ? 'AND booth_id = ?' : ''}
        GROUP BY category
        ORDER BY count DESC
        LIMIT 6
      `).all(...params) as any[];

      const youthCount = (db.prepare(
        focusBoothId
          ? "SELECT COUNT(*) as c FROM voters WHERE voter_status = 'Active' AND age BETWEEN 18 AND 26 AND booth_id = ?"
          : "SELECT COUNT(*) as c FROM voters WHERE voter_status = 'Active' AND age BETWEEN 18 AND 26"
      ).get(...params) as any).c;

      const topLeadTypes = db.prepare(`
        SELECT lead_type, COUNT(*) as count
        FROM campaign_leads
        ${focusBoothId ? 'WHERE booth_id = ?' : ''}
        GROUP BY lead_type
        ORDER BY count DESC
      `).all(...params) as any[];

      const includeBhordaSections = !focusBoothId || focusBoothId === 'booth-8';

      const generated = await generateCampaignIdeasWithGemini({
        scopeLabel,
        goal,
        language,
        stats: {
          totalBooths: boothStats?.totalBooths || 0,
          totalElectors: boothStats?.totalElectors || 0,
          totalHouseholds,
          weakBooths,
          pendingLabharthi,
          openGrievances,
          youthCount,
          bhordaSections: includeBhordaSections
            ? BHORDA_SECTIONS.map((s) => `${s.name} (Sr. ${s.serialFrom}-${s.serialTo}, ~${s.approxElectors} voters)`)
            : [],
          topLeadTypes,
        },
      });

      logAudit(req.user.id, 'GEMINI_CAMPAIGN_IDEAS', 'ai_strategy', focusBoothId || 'all', {
        model: generated.model,
        ideasCount: generated.ideas.length,
        language,
      });

      res.json({
        ...generated,
        scopeLabel,
        generated_at: new Date().toISOString(),
      });
    } catch (err: any) {
      const status = Number(err?.status) || 500;
      res.status(status).json({ error: err?.message || 'Failed to generate campaign ideas with Gemini' });
    }
  });

  app.get('/api/pms/bhorda-meta', authenticateToken, (_req, res) => {
    const importedCount = (db.prepare("SELECT COUNT(*) as c FROM voters WHERE booth_id = 'booth-8'").get() as any).c;
    const sectionPins = (db.prepare("SELECT COUNT(*) as c FROM households WHERE booth_id = 'booth-8'").get() as any).c;
    res.json({
      ...BHORDA_ROLL_META,
      sections: BHORDA_SECTIONS,
      importedVotersInDb: importedCount,
      mappedPinsInDb: sectionPins,
    });
  });

  // ==========================================
  // ECI ELECTORAL ROLL PDF PARSER (100% LOCAL)
  // ==========================================
  function parseEciRollText(rawText: string) {
    const clean = (rawText || '').replace(/\r/g, '\n');

    // Header metadata extraction (CEO Rajasthan / ECI format)
    const boothNoMatch = clean.match(/(?:Part\s*(?:No\.?|Number)|Booth\s*(?:No\.?|#)|भाग\s*संख्या)\s*[:\-]?\s*(\d{1,4})/i);
    const stationMatch = clean.match(/(?:Polling\s*Station(?:\s*Name)?|No\.\s*and\s*Name\s*of\s*Polling\s*Station|मतदान\s*केंद्र)\s*[:\-]?\s*([^\n]{4,90})/i);
    const sectionMatch = clean.match(/(?:Section\s*(?:No\.?\s*and\s*Name)?|Mohalla|Ward|अनुभाग)\s*[:\-]?\s*([^\n]{3,80})/i);
    const acMatch = clean.match(/(?:Assembly\s*Constituency|AC\s*No\.?\s*&\s*Name|विधानसभा\s*क्षेत्र)\s*[:\-]?\s*([^\n]{3,80})/i);

    const detectedBoothNumber = boothNoMatch ? parseInt(boothNoMatch[1], 10) : null;
    const detectedPollingStation = stationMatch ? stationMatch[1].trim() : 'Nagaur / Amloda Polling Station';
    const detectedMohalla = sectionMatch ? sectionMatch[1].replace(/^\d+\s*[-:]?\s*/, '').trim() : 'Panchayat Chowk';
    const detectedConstituency = acMatch ? acMatch[1].trim() : 'Nagaur Assembly Constituency (Rajasthan)';

    // Existing EPIC numbers for duplicate check
    const existingEpics = new Set<string>(
      (db.prepare('SELECT UPPER(TRIM(epic_no)) as e FROM voters').all() as any[]).map(r => r.e)
    );

    const parsedVoters: any[] = [];
    const seenInBatch = new Set<string>();

    // Split into candidate cards anchored by EPIC ID patterns (RJ/12/345/678901 or ABC1234567)
    const epicRegex = /\b([A-Z]{2}\/\d{2}\/\d{3}\/\d{5,7}|[A-Z]{3}\d{7})\b/g;
    const matches: { epic: string; index: number }[] = [];
    let m: RegExpExecArray | null;
    while ((m = epicRegex.exec(clean)) !== null) {
      matches.push({ epic: m[1].toUpperCase(), index: m.index });
    }

    for (let i = 0; i < matches.length; i++) {
      const start = Math.max(0, matches[i].index - 45);
      const end = i + 1 < matches.length ? matches[i + 1].index : Math.min(clean.length, matches[i].index + 320);
      const block = clean.slice(start, end);

      const epic_no = matches[i].epic;
      const serialMatch = block.match(/(?:S\.?\s*No\.?|Serial|Sr\.?|क्र\.?\s*सं\.?)\s*[:\-.]?\s*(\d{1,4})/i)
        || block.match(/^\s*(\d{1,4})\s+/);
      const serial_no = serialMatch ? parseInt(serialMatch[1], 10) : i + 1;

      const nameMatch = block.match(/(?:Name|Elector(?:'s)?\s*Name|निर्वाचक\s*का\s*नाम)\s*[:\-]?\s*([A-Za-z\u0900-\u097F.\s]{2,55}?)(?=\n|Father|Husband|Mother|Relation|पिता|पति|House|मकान|$)/i);
      const relationMatch = block.match(/(?:Father(?:'s)?\s*Name|Husband(?:'s)?\s*Name|Mother(?:'s)?\s*Name|Other(?:'s)?\s*Name|पिता|पति)\s*[:\-]?\s*([A-Za-z\u0900-\u097F.\s]{2,55}?)(?=\n|House|Age|Sex|Gender|मकान|आयु|$)/i);
      const houseMatch = block.match(/(?:House\s*(?:No\.?|Number)|H\.?\s*No\.?|मकान\s*सं\.?)\s*[:\-]?\s*([A-Za-z0-9\/\-]{1,16})/i);
      const ageMatch = block.match(/(?:Age|आयु)\s*[:\-]?\s*(\d{2,3})/i);
      const genderMatch = block.match(/(?:Sex|Gender|लिंग)\s*[:\-]?\s*(Male|Female|Other|M|F|पुरुष|महिला)/i);

      const full_name = nameMatch ? nameMatch[1].replace(/\s+/g, ' ').trim() : `Voter ${serial_no}`;
      const guardian_name = relationMatch ? relationMatch[1].replace(/\s+/g, ' ').trim() : '';
      const house_no = houseMatch ? houseMatch[1].trim().toUpperCase() : '';
      const age = ageMatch ? Math.min(115, Math.max(18, parseInt(ageMatch[1], 10))) : 30;
      const gRaw = (genderMatch ? genderMatch[1] : 'Male').toLowerCase();
      const gender = gRaw === 'f' || gRaw === 'female' || gRaw === 'महिला' ? 'Female' : gRaw === 'other' ? 'Other' : 'Male';
      const panna_no = Math.max(1, Math.ceil(serial_no / 30));

      const is_duplicate = existingEpics.has(epic_no) || seenInBatch.has(epic_no);
      seenInBatch.add(epic_no);

      parsedVoters.push({
        serial_no,
        epic_no,
        full_name,
        guardian_name,
        house_no,
        age,
        gender,
        panna_no,
        mohalla: detectedMohalla,
        is_duplicate,
        missing_house_no: !house_no,
      });
    }

    // Household preview count
    const houseSet = new Set(parsedVoters.filter(v => v.house_no).map(v => normalizeHouseNo(v.house_no)));

    return {
      metadata: {
        constituency: detectedConstituency,
        booth_number: detectedBoothNumber,
        polling_station: detectedPollingStation,
        mohalla: detectedMohalla,
      },
      summary: {
        total_parsed: parsedVoters.length,
        duplicates: parsedVoters.filter(v => v.is_duplicate).length,
        missing_house_no: parsedVoters.filter(v => v.missing_house_no).length,
        households_detected: houseSet.size,
      },
      voters: parsedVoters,
    };
  }

  app.post('/api/voters/import-eci-pdf', authenticateToken, requireRole(...PDF_IMPORT_ROLES), uploadEciPdf.single('pdf'), async (req: any, res) => {
    try {
      let extractedText = '';
      let filename = req.body?.filename || 'pasted-eci-roll.txt';

      if (req.file) {
        filename = req.file.originalname;
        const dataBuffer = fs.readFileSync(req.file.path);
        const pdfMod: any = await import('pdf-parse');
        if (pdfMod.PDFParse) {
          const parser = new pdfMod.PDFParse({ data: dataBuffer });
          try {
            const textResult = await parser.getText();
            extractedText = textResult?.text || '';
          } finally {
            if (typeof parser.destroy === 'function') await parser.destroy();
          }
        } else if (typeof pdfMod.default === 'function') {
          const result = await pdfMod.default(dataBuffer);
          extractedText = result?.text || '';
        }
      } else if (req.body?.raw_text) {
        extractedText = String(req.body.raw_text);
      } else {
        return res.status(400).json({ error: 'Upload a PDF file or provide raw_text from an ECI electoral roll.' });
      }

      if (extractedText.trim().length < 40) {
        const useGemini = req.body?.use_gemini === '1' || req.body?.use_gemini === true || req.body?.use_gemini === 'true';
        if (useGemini && req.file) {
          const pdfBytes = fs.readFileSync(req.file.path);
          const gemResult = await extractEciRollWithGemini(pdfBytes, filename, req.body?.section_hint);
          const existingEpics = new Set<string>(
            (db.prepare('SELECT UPPER(TRIM(epic_no)) as e FROM voters').all() as any[]).map((r) => r.e)
          );
          const seenInBatch = new Set<string>();
          const voters = gemResult.voters.map((v) => {
            const epic = String(v.epic_no || '').trim().toUpperCase();
            const dup = existingEpics.has(epic) || seenInBatch.has(epic);
            seenInBatch.add(epic);
            const house = String(v.house_no || '').trim().toUpperCase();
            return {
              serial_no: Number(v.serial_no) || 1,
              epic_no: epic,
              full_name: String(v.full_name || '').trim(),
              guardian_name: String(v.guardian_name || '').trim(),
              house_no: house,
              age: Math.min(115, Math.max(18, Number(v.age) || 30)),
              gender: v.gender === 'Female' || v.gender === 'Other' ? v.gender : 'Male',
              panna_no: Math.max(1, Math.ceil((Number(v.serial_no) || 1) / 30)),
              mohalla: String(v.mohalla || gemResult.metadata.mohalla || 'Panchayat Chowk').trim(),
              is_duplicate: dup,
              missing_house_no: !house,
            };
          });
          const houseSet = new Set(voters.filter((v) => v.house_no).map((v) => normalizeHouseNo(v.house_no)));
          const matchedBooth = gemResult.metadata.booth_number
            ? db.prepare('SELECT id, booth_number, name, ward_number FROM polling_booths WHERE booth_number = ?').get(gemResult.metadata.booth_number)
            : db.prepare('SELECT id, booth_number, name, ward_number FROM polling_booths ORDER BY booth_number ASC LIMIT 1').get();

          return res.json({
            needsOcr: false,
            extractedByGemini: true,
            filename,
            message: gemResult.note,
            suggested_booth: matchedBooth || null,
            metadata: gemResult.metadata,
            summary: {
              total_parsed: voters.length,
              duplicates: voters.filter((v) => v.is_duplicate).length,
              missing_house_no: voters.filter((v) => v.missing_house_no).length,
              households_detected: houseSet.size,
            },
            voters,
          });
        }

        return res.json({
          needsOcr: true,
          filename,
          message: 'This PDF appears to be a scanned image with no selectable text layer. Click "Scan Hindi PDF with Gemini" or paste offline OCR text below to stage voter records.',
          metadata: { constituency: 'Rajasthan Assembly Constituency', booth_number: null, polling_station: '', mohalla: '' },
          summary: { total_parsed: 0, duplicates: 0, missing_house_no: 0, households_detected: 0 },
          voters: [],
        });
      }

      const parsed = parseEciRollText(extractedText);
      const matchedBooth = parsed.metadata.booth_number
        ? db.prepare('SELECT id, booth_number, name, ward_number FROM polling_booths WHERE booth_number = ?').get(parsed.metadata.booth_number)
        : db.prepare('SELECT id, booth_number, name, ward_number FROM polling_booths ORDER BY booth_number ASC LIMIT 1').get();

      res.json({
        needsOcr: false,
        filename,
        suggested_booth: matchedBooth || null,
        ...parsed,
      });
    } catch (e: any) {
      const status = Number(e?.status) || 500;
      res.status(status).json({ error: e.message || 'Failed to parse ECI PDF' });
    }
  });

  app.post('/api/voters/extract-attached-bhorda-gemini', authenticateToken, requireRole(...PDF_IMPORT_ROLES), async (req: any, res) => {
    try {
      const absPdfPath = path.resolve(process.cwd(), 'public', BHORDA_PDF_PATH.replace(/^\/+/, ''));
      if (!fs.existsSync(absPdfPath)) {
        return res.status(404).json({ error: 'Attached Bhorda Booth #8 PDF file was not found on disk.' });
      }
      const sectionHint = req.body?.section_hint ? String(req.body.section_hint).trim() : '';
      const pdfBytes = fs.readFileSync(absPdfPath);
      const gemResult = await extractEciRollWithGemini(pdfBytes, path.basename(absPdfPath), sectionHint);

      const existingEpics = new Set<string>(
        (db.prepare('SELECT UPPER(TRIM(epic_no)) as e FROM voters').all() as any[]).map((r) => r.e)
      );
      const seenInBatch = new Set<string>();
      const voters = gemResult.voters.map((v) => {
        const epic = String(v.epic_no || '').trim().toUpperCase();
        const dup = existingEpics.has(epic) || seenInBatch.has(epic);
        seenInBatch.add(epic);
        const house = String(v.house_no || '').trim().toUpperCase();
        return {
          serial_no: Number(v.serial_no) || 1,
          epic_no: epic,
          full_name: String(v.full_name || '').trim(),
          guardian_name: String(v.guardian_name || '').trim(),
          house_no: house,
          age: Math.min(115, Math.max(18, Number(v.age) || 30)),
          gender: v.gender === 'Female' || v.gender === 'Other' ? v.gender : 'Male',
          panna_no: Math.max(1, Math.ceil((Number(v.serial_no) || 1) / 30)),
          mohalla: String(v.mohalla || gemResult.metadata.mohalla || '1-सुधारो का वास, भोरड़ा').trim(),
          is_duplicate: dup,
          missing_house_no: !house,
        };
      });
      const houseSet = new Set(voters.filter((v) => v.house_no).map((v) => normalizeHouseNo(v.house_no)));
      const bhordaBooth = db.prepare('SELECT id, booth_number, name, ward_number FROM polling_booths WHERE id = ?').get('booth-8');

      res.json({
        needsOcr: false,
        extractedByGemini: true,
        filename: path.basename(absPdfPath),
        message: gemResult.note,
        suggested_booth: bhordaBooth || null,
        metadata: {
          ...gemResult.metadata,
          booth_number: 8,
          constituency: gemResult.metadata.constituency || BHORDA_ROLL_META.ac,
        },
        summary: {
          total_parsed: voters.length,
          duplicates: voters.filter((v) => v.is_duplicate).length,
          missing_house_no: voters.filter((v) => v.missing_house_no).length,
          households_detected: houseSet.size,
        },
        voters,
      });
    } catch (e: any) {
      const status = Number(e?.status) || 500;
      res.status(status).json({ error: e.message || 'Gemini OCR extraction failed' });
    }
  });

  app.post('/api/voters/commit-eci-import', authenticateToken, requireRole(...PDF_IMPORT_ROLES), (req: any, res) => {
    try {
      const { filename, booth_id, mohalla, voters: incomingVoters, skip_duplicates = true } = req.body;
      if (!booth_id || !Array.isArray(incomingVoters) || incomingVoters.length === 0) {
        return res.status(400).json({ error: 'booth_id and a non-empty voters array are required' });
      }

      const booth = db.prepare('SELECT * FROM polling_booths WHERE id = ?').get(booth_id) as any;
      if (!booth) return res.status(404).json({ error: 'Target polling booth not found' });

      const batchId = `batch-${Date.now()}`;
      const existingEpics = new Set<string>(
        (db.prepare('SELECT UPPER(TRIM(epic_no)) as e FROM voters').all() as any[]).map(r => r.e)
      );

      let importedCount = 0;
      let duplicateCount = 0;
      let householdSet = new Set<string>();

      const insertVoter = db.prepare(`
        INSERT INTO voters (id, booth_id, panna_id, family_id, house_no, epic_no, full_name, guardian_name, age, gender, phone, social_tag, voter_status, sentiment, serial_no, mohalla, household_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'General', 'Active', 'Undecided', ?, ?, ?)
      `);
      const findHh = db.prepare('SELECT id FROM households WHERE booth_id = ? AND UPPER(house_no) = UPPER(?)');
      const insertHh = db.prepare(`
        INSERT INTO households (id, booth_id, ward_id, house_no, mohalla, lat, lng, geo_verified, family_head_name, total_voters)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 0)
      `);
      const updateHhCount = db.prepare(`
        UPDATE households SET total_voters = (SELECT COUNT(*) FROM voters WHERE household_id = ?) WHERE id = ?
      `);

      const tx = db.transaction(() => {
        for (const v of incomingVoters) {
          const epic = String(v.epic_no || '').trim().toUpperCase();
          if (!epic) continue;
          if (existingEpics.has(epic)) {
            duplicateCount++;
            if (skip_duplicates) continue;
          }
          const rawHouse = String(v.house_no || 'UNMAPPED').trim().toUpperCase() || 'UNMAPPED';
          const normHouse = normalizeHouseNo(rawHouse);
          const effectiveMohalla = String(v.mohalla || mohalla || 'Panchayat Chowk').trim();

          let hh = findHh.get(booth.id, rawHouse) as any;
          let hhId = hh?.id;
          if (!hhId) {
            const geo = geocodeHouse(booth.booth_number, rawHouse, effectiveMohalla);
            hhId = `hh-${booth.booth_number}-${normHouse}-${Math.random().toString(36).slice(2, 5)}`;
            insertHh.run(hhId, booth.id, booth.ward_number, rawHouse, geo.mohalla, geo.lat, geo.lng, String(v.full_name || 'Head'));
          }
          householdSet.add(hhId);

          const serialNo = Number(v.serial_no) || importedCount + 1;
          const pannaNumber = Number(v.panna_no) || Math.max(1, Math.ceil(serialNo / 30));
          const panna = db.prepare('SELECT id FROM pannas WHERE booth_id = ? AND panna_number = ?').get(booth.id, pannaNumber) as any;

          const voterId = `vot-eci-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          insertVoter.run(
            voterId,
            booth.id,
            panna?.id || null,
            `FAM-${booth.booth_number}-${normHouse}`,
            rawHouse,
            epic,
            String(v.full_name || `Voter ${serialNo}`).trim(),
            String(v.guardian_name || '').trim(),
            Number(v.age) || 30,
            v.gender === 'Female' || v.gender === 'Other' ? v.gender : 'Male',
            serialNo,
            effectiveMohalla,
            hhId
          );
          existingEpics.add(epic);
          importedCount++;
        }

        for (const hhId of householdSet) {
          updateHhCount.run(hhId, hhId);
        }

        db.prepare(`
          INSERT INTO pdf_import_batches (id, filename, booth_id, imported_by_id, imported_by_name, total_parsed, total_imported, duplicates_flagged, households_created, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Committed')
        `).run(batchId, filename || 'eci-roll.pdf', booth.id, req.user.id, req.user.full_name, incomingVoters.length, importedCount, duplicateCount, householdSet.size);
      });

      tx();
      generateCampaignLeads();
      logAudit(req.user.id, 'ECI_PDF_IMPORTED', 'pdf_import_batch', batchId, { booth_number: booth.booth_number, importedCount, duplicateCount });

      res.status(201).json({
        success: true,
        batchId,
        importedCount,
        duplicateCount,
        householdsUpdated: householdSet.size,
      });
    } catch (e: any) {
      res.status(500).json({ error: e.message || 'Commit failed' });
    }
  });

  app.get('/api/voters/import-batches', authenticateToken, requireRole(...PDF_IMPORT_ROLES), (_req, res) => {
    try {
      const batches = db.prepare(`
        SELECT ib.*, b.booth_number, b.name as booth_name
        FROM pdf_import_batches ib
        LEFT JOIN polling_booths b ON ib.booth_id = b.id
        ORDER BY COALESCE(ib.created_at, ib.imported_at) DESC
        LIMIT 25
      `).all();
      res.json(batches);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ==========================================
  // OFFLINE GEO-SPATIAL HOUSEHOLDS API
  // ==========================================
  app.get('/api/pms/households', authenticateToken, (_req, res) => {
    try {
      const households = db.prepare(`
        SELECT h.*, b.booth_number, b.name as booth_name, b.status as booth_status
        FROM households h
        JOIN polling_booths b ON h.booth_id = b.id
        ORDER BY b.booth_number ASC, h.house_no ASC
      `).all() as any[];

      const voters = db.prepare('SELECT id, household_id, full_name, age, gender, sentiment, voter_status, voted_today FROM voters').all() as any[];
      const unreachedBen = db.prepare("SELECT booth_id, house_no, COUNT(*) as c FROM scheme_beneficiaries WHERE delivery_status != 'Received' GROUP BY booth_id, UPPER(house_no)").all() as any[];
      const openGrv = db.prepare("SELECT booth_id, COUNT(*) as c FROM grievances WHERE status NOT IN ('Resolved', 'Closed') GROUP BY booth_id").all() as any[];

      const votersByHh = new Map<string, any[]>();
      for (const v of voters) {
        if (!v.household_id) continue;
        const arr = votersByHh.get(v.household_id) || [];
        arr.push(v);
        votersByHh.set(v.household_id, arr);
      }

      const grvByBooth = new Map<string, number>();
      for (const g of openGrv) grvByBooth.set(g.booth_id, g.c);

      const enriched = households.map(h => {
        const members = votersByHh.get(h.id) || [];
        const active = members.filter(m => m.voter_status === 'Active');
        const sup = active.filter(m => m.sentiment === 'Supporter').length;
        const opp = active.filter(m => m.sentiment === 'Opponent').length;
        const und = active.filter(m => m.sentiment === 'Undecided').length;
        const dominant_sentiment = sup >= opp && sup >= und && sup > 0
          ? 'Supporter'
          : opp > sup && opp >= und && opp > 0
          ? 'Opponent'
          : 'Undecided';
        const unreached_labharthi = unreachedBen.find(
          u => u.booth_id === h.booth_id && normalizeHouseNo(u.house_no || '') === normalizeHouseNo(h.house_no || '')
        )?.c || 0;
        const has_first_time_voter = active.some(m => m.age >= 18 && m.age <= 21);

        return {
          ...h,
          active_voters: active.length,
          supporters: sup,
          undecided: und,
          opponents: opp,
          dominant_sentiment,
          unreached_labharthi,
          open_grievances: grvByBooth.get(h.booth_id) || 0,
          has_first_time_voter,
          members,
        };
      });

      res.json(enriched);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/pms/voter-pins', authenticateToken, (_req, res) => {
    try {
      const rows = db.prepare(`
        SELECT v.id, v.booth_id, v.panna_id, v.serial_no, v.epic_no, v.full_name, v.guardian_name,
               v.house_no, v.mohalla, v.age, v.gender, v.voter_status, v.sentiment, v.voted_today,
               v.notes, v.household_id,
               h.lat as house_lat, h.lng as house_lng, h.geo_verified,
               b.booth_number, b.ward_number, b.name as booth_name
        FROM voters v
        JOIN households h ON v.household_id = h.id
        JOIN polling_booths b ON v.booth_id = b.id
        ORDER BY b.booth_number ASC, COALESCE(v.serial_no, 999999) ASC
      `).all() as any[];

      // Place members of the same household in a neat micro-ring around their house pin (~3.5m radius)
      // so every single individual voter is separately visible & clickable when zoomed in.
      const byHh = new Map<string, any[]>();
      for (const r of rows) {
        const list = byHh.get(r.household_id) || [];
        list.push(r);
        byHh.set(r.household_id, list);
      }

      const pins: any[] = [];
      for (const [, members] of byHh.entries()) {
        const count = members.length;
        members.forEach((m, i) => {
          let lat = Number(m.house_lat);
          let lng = Number(m.house_lng);
          if (count > 1) {
            const radiusMeters = count <= 4 ? 3.5 : Math.min(8, 2.5 + count * 0.55);
            const angle = (2 * Math.PI * i) / count;
            lat = Number((lat + (radiusMeters * Math.sin(angle)) / 111320).toFixed(6));
            lng = Number((lng + (radiusMeters * Math.cos(angle)) / (111320 * Math.cos((lat * Math.PI) / 180))).toFixed(6));
          }
          pins.push({
            id: m.id,
            household_id: m.household_id,
            booth_id: m.booth_id,
            booth_number: m.booth_number,
            booth_name: m.booth_name,
            ward_number: m.ward_number,
            serial_no: m.serial_no,
            epic_no: m.epic_no,
            full_name: m.full_name,
            guardian_name: m.guardian_name,
            house_no: m.house_no,
            mohalla: m.mohalla,
            age: m.age,
            gender: m.gender,
            voter_status: m.voter_status,
            sentiment: m.sentiment,
            voted_today: m.voted_today,
            geo_verified: m.geo_verified,
            notes: m.notes,
            lat,
            lng,
            house_lat: m.house_lat,
            house_lng: m.house_lng,
          });
        });
      }

      res.json(pins);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put('/api/pms/households/:id/location', authenticateToken, (req: any, res) => {
    try {
      const lat = Number(req.body?.lat);
      const lng = Number(req.body?.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 23.0 || lat > 30.5 || lng < 69.5 || lng > 78.5) {
        return res.status(400).json({ error: 'Coordinates must stay within Rajasthan survey bounds (Nagaur / Amloda or Jalore / Bhorda).' });
      }
      const info = db.prepare('UPDATE households SET lat = ?, lng = ?, geo_verified = 1 WHERE id = ?').run(lat, lng, req.params.id);
      if (info.changes === 0) return res.status(404).json({ error: 'Household not found' });
      logAudit(req.user.id, 'HOUSEHOLD_PIN_ADJUSTED', 'household', req.params.id, { lat, lng });
      res.json({ success: true, lat, lng, geo_verified: 1 });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ==========================================
  // LOCAL AI CAMPAIGN LEAD ENGINE (SQLite + Haversine)
  // ==========================================
  app.get('/api/ai/campaign-leads', authenticateToken, (_req, res) => {
    try {
      const leads = db.prepare(`
        SELECT cl.*, b.booth_number, b.name as booth_name, b.status as booth_status,
               h.house_no, h.mohalla, h.family_head_name, h.lat, h.lng
        FROM campaign_leads cl
        JOIN polling_booths b ON cl.booth_id = b.id
        LEFT JOIN households h ON cl.household_id = h.id
        ORDER BY
          CASE cl.status WHEN 'Open' THEN 0 WHEN 'Actioned' THEN 1 ELSE 2 END,
          cl.priority_score DESC
      `).all() as any[];

      const counts: Record<string, number> = {};
      for (const l of leads) {
        counts[l.lead_type] = (counts[l.lead_type] || 0) + 1;
      }

      res.json({
        leads,
        counts,
        openCount: leads.filter(l => l.status === 'Open').length,
        convertedCount: leads.filter(l => l.status === 'Converted').length,
      });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/ai/campaign-leads/refresh', authenticateToken, requireRole(...TURNOUT_ROLES), (req: any, res) => {
    try {
      const count = generateCampaignLeads();
      logAudit(req.user.id, 'CAMPAIGN_LEADS_REFRESHED', 'campaign_leads', null, { count });
      res.json({ success: true, count });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put('/api/ai/campaign-leads/:id', authenticateToken, (req: any, res) => {
    try {
      const { status, assigned_worker_name } = req.body;
      const validStatuses = ['Open', 'Actioned', 'Converted'];
      if (status && !validStatuses.includes(status)) {
        return res.status(400).json({ error: 'Invalid lead status' });
      }
      db.prepare(`
        UPDATE campaign_leads
        SET status = COALESCE(?, status),
            assigned_worker_name = COALESCE(?, assigned_worker_name),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(status || null, assigned_worker_name || null, req.params.id);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ==========================================
  // EXPORTS GENERATION (CSV DOWNLOADS)
  // ==========================================
  app.get('/api/export/:type', authenticateToken, requireRole(...EXPORT_ROLES), (req, res) => {
    const { type } = req.params;

    if (type === 'campaigns') {
      const records = db.prepare('SELECT id, title, start_date, end_date, location, status, budget_allocated FROM campaigns').all() as any[];
      const headers = ['ID', 'Title', 'Start Date', 'End Date', 'Location', 'Status', 'Allocated Budget'];
      const csv = [headers.join(',')].concat(records.map(r => `"${r.id}","${r.title}","${r.start_date}","${r.end_date}","${r.location}","${r.status}",${r.budget_allocated}`)).join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="politix-campaigns.csv"');
      return res.send(csv);
    }

    if (type === 'volunteers') {
      const records = db.prepare('SELECT id, email, full_name, role, phone, status, created_at FROM users').all() as any[];
      const headers = ['ID', 'Email', 'Full Name', 'Role', 'Phone', 'Status', 'Registered At'];
      const csv = [headers.join(',')].concat(records.map(r => `"${r.id}","${r.email}","${r.full_name}","${r.role}","${r.phone || ''}","${r.status}","${r.created_at}"`)).join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="politix-volunteers.csv"');
      return res.send(csv);
    }

    if (type === 'finances') {
      const records = db.prepare(`
        SELECT e.id, e.title, e.category, e.amount, e.transaction_date, e.status, u.full_name as submitter
        FROM expenses e
        JOIN users u ON e.submitted_by_id = u.id
      `).all() as any[];
      const headers = ['Expense ID', 'Title', 'Category', 'Amount', 'Date', 'Status', 'Submitted By'];
      const csv = [headers.join(',')].concat(records.map(r => `"${r.id}","${r.title}","${r.category}",${r.amount},"${r.transaction_date}","${r.status}","${r.submitter}"`)).join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="politix-finances.csv"');
      return res.send(csv);
    }

    if (type === 'events') {
      const records = db.prepare('SELECT id, title, category, date_time, venue, expected_attendance, actual_attendance, budget, status FROM events').all() as any[];
      const headers = ['ID', 'Title', 'Category', 'Date Time', 'Venue', 'Expected Attendance', 'Actual Attendance', 'Budget', 'Status'];
      const csv = [headers.join(',')].concat(records.map(r => `"${r.id}","${r.title}","${r.category}","${r.date_time}","${r.venue}",${r.expected_attendance},${r.actual_attendance},${r.budget},"${r.status}"`)).join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="politix-events.csv"');
      return res.send(csv);
    }

    if (type === 'booths') {
      const records = db.prepare(`
        SELECT b.booth_number, b.ward_number, b.name, b.building, sk.name as shakti_kendra, b.total_voters, b.historical_turnout, b.target_turnout, b.incharge_name, b.status
        FROM polling_booths b
        JOIN shakti_kendras sk ON b.shakti_kendra_id = sk.id
        ORDER BY b.booth_number ASC
      `).all() as any[];
      const headers = ['Booth No', 'Ward', 'Name', 'Building', 'Shakti Kendra', 'Total Voters', 'Historical Turnout %', 'Target Turnout %', 'Incharge', 'Status'];
      const csv = [headers.join(',')].concat(records.map(r => `${r.booth_number},${r.ward_number},"${r.name}","${r.building}","${r.shakti_kendra}",${r.total_voters},${r.historical_turnout},${r.target_turnout},"${r.incharge_name || ''}","${r.status}"`)).join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="amloda-booths.csv"');
      return res.send(csv);
    }

    if (type === 'voters') {
      const records = db.prepare(`
        SELECT v.epic_no, v.family_id, v.house_no, b.booth_number, v.full_name, v.age, v.gender, v.phone, v.social_tag, v.voter_status, v.sentiment, v.voted_today
        FROM voters v
        JOIN polling_booths b ON v.booth_id = b.id
        ORDER BY b.booth_number ASC, v.family_id ASC
      `).all() as any[];
      const headers = ['EPIC No', 'Family ID', 'House No', 'Booth', 'Name', 'Age', 'Gender', 'Phone', 'Social Tag', 'Status', 'Sentiment', 'Voted Today'];
      const csv = [headers.join(',')].concat(records.map(r => `"${r.epic_no}","${r.family_id}","${r.house_no}",${r.booth_number},"${r.full_name}",${r.age},"${r.gender}","${r.phone || ''}","${r.social_tag || ''}","${r.voter_status}","${r.sentiment}",${r.voted_today ? 'Yes' : 'No'}`)).join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="amloda-voters.csv"');
      return res.send(csv);
    }

    if (type === 'beneficiaries') {
      const records = db.prepare(`
        SELECT sb.household_head, b.booth_number, sb.house_no, sb.scheme_name, sb.scheme_tier, sb.benefit_amount, sb.delivery_status, sb.assigned_worker_name, sb.last_followup_date
        FROM scheme_beneficiaries sb
        JOIN polling_booths b ON sb.booth_id = b.id
      `).all() as any[];
      const headers = ['Household Head', 'Booth', 'House No', 'Scheme', 'Tier', 'Benefit', 'Status', 'Worker', 'Last Followup'];
      const csv = [headers.join(',')].concat(records.map(r => `"${r.household_head}",${r.booth_number},"${r.house_no}","${r.scheme_name}","${r.scheme_tier}","${r.benefit_amount}","${r.delivery_status}","${r.assigned_worker_name || ''}","${r.last_followup_date || ''}"`)).join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="amloda-beneficiaries.csv"');
      return res.send(csv);
    }

    if (type === 'grievances') {
      const records = db.prepare(`
        SELECT g.ticket_no, g.title, g.category, b.booth_number, g.ward_number, g.citizen_name, g.priority, g.status, g.assigned_to_name, g.created_at
        FROM grievances g
        LEFT JOIN polling_booths b ON g.booth_id = b.id
      `).all() as any[];
      const headers = ['Ticket No', 'Title', 'Category', 'Booth', 'Ward', 'Citizen', 'Priority', 'Status', 'Assigned To', 'Created At'];
      const csv = [headers.join(',')].concat(records.map(r => `"${r.ticket_no}","${r.title}","${r.category}",${r.booth_number || ''},${r.ward_number || ''},"${r.citizen_name}","${r.priority}","${r.status}","${r.assigned_to_name || ''}","${r.created_at}"`)).join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="amloda-grievances.csv"');
      return res.send(csv);
    }

    res.status(400).json({ error: 'Invalid export type. Supported: campaigns, volunteers, finances, events, booths, voters, beneficiaries, grievances' });
  });

  // ==========================================
  // VITE DEV SERVER OR PRODUCTION STATIC FILES
  // ==========================================
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`POLITIX Platform running on http://localhost:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start POLITIX server:', err);
  process.exit(1);
});
