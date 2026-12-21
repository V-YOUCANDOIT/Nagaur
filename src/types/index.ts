export type UserRole =
  | 'Super Administrator'
  | 'Central Administrator'
  | 'State Coordinator'
  | 'District Coordinator'
  | 'Constituency Manager'
  | 'Campaign Manager'
  | 'Volunteer / Ground Worker';

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  phone?: string;
  unit_id?: string;
  status: 'Active' | 'Inactive' | 'Suspended';
  unit?: {
    id: string;
    name: string;
    type: string;
    state_name?: string;
    district_name?: string;
  };
}

export interface OrganizationalUnit {
  id: string;
  name: string;
  type: 'Central' | 'State' | 'District' | 'Constituency' | 'Local';
  parent_id?: string;
  coordinator_id?: string;
  coordinator_name?: string;
  coordinator_email?: string;
  state_name?: string;
  district_name?: string;
  address?: string;
  member_count?: number;
  created_at?: string;
}

export type CampaignStatus = 'Draft' | 'Planned' | 'Active' | 'Paused' | 'Completed' | 'Archived';

export interface Campaign {
  id: string;
  title: string;
  description?: string;
  objectives?: string;
  start_date: string;
  end_date: string;
  location?: string;
  status: CampaignStatus;
  manager_id?: string;
  manager_name?: string;
  budget_allocated: number;
  task_count?: number;
  completed_task_count?: number;
  member_count?: number;
  spent_amount?: number;
  created_at?: string;
}

export type TaskStatus = 'To Do' | 'In Progress' | 'Under Review' | 'Completed';
export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export interface Task {
  id: string;
  campaign_id: string;
  campaign_title?: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  due_date?: string;
  assigned_to_id?: string;
  assigned_to_name?: string;
  created_by_id?: string;
  created_at?: string;
}

export interface SurveyQuestion {
  id: string;
  survey_id?: string;
  question_text: string;
  question_type: 'single' | 'mcq' | 'rating' | 'text';
  options?: string[];
  order_index?: number;
  is_required?: boolean;
  aggregated?: { answer_value: string; count: number }[];
  textResponses?: string[];
}

export interface Survey {
  id: string;
  title: string;
  description?: string;
  category: string;
  status: 'Draft' | 'Published' | 'Closed';
  is_anonymous: number;
  created_by_id?: string;
  creator_name?: string;
  expires_at?: string;
  question_count?: number;
  response_count?: number;
  created_at?: string;
  questions?: SurveyQuestion[];
}

export interface LogisticsItem {
  id: string;
  item: string;
  done: boolean;
}

export interface EventItem {
  id: string;
  title: string;
  description?: string;
  category: 'Rally' | 'Town Hall' | 'Convention' | 'Volunteer Training' | 'Press Conference' | 'Fundraiser' | 'Community Outreach';
  date_time: string;
  venue: string;
  coordinator_id?: string;
  coordinator_name?: string;
  expected_attendance: number;
  actual_attendance: number;
  budget: number;
  status: 'Upcoming' | 'Ongoing' | 'Completed' | 'Cancelled';
  logistics_checklist: LogisticsItem[];
  participant_count?: number;
  created_at?: string;
}

export interface Expense {
  id: string;
  campaign_id?: string;
  campaign_title?: string;
  budget_id?: string;
  budget_title?: string;
  title: string;
  description?: string;
  category: 'Travel' | 'Media & Advertising' | 'Venue & Rentals' | 'Printing & Materials' | 'Catering' | 'Logistics' | 'Miscellaneous';
  amount: number;
  transaction_date: string;
  receipt_url?: string;
  submitted_by_id: string;
  submitter_name?: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  approval_notes?: string;
  reviewed_by_id?: string;
  reviewer_name?: string;
  reviewed_at?: string;
  created_at?: string;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  target_type: 'All' | 'Department' | 'Unit' | 'Volunteers';
  target_id?: string;
  priority: 'Normal' | 'Important' | 'Urgent';
  author_id: string;
  author_name: string;
  author_role: string;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: 'task' | 'event' | 'expense' | 'survey' | 'announcement' | 'system';
  link?: string;
  is_read: number;
  created_at: string;
}

export interface AuditLogItem {
  id: string;
  user_id?: string;
  user_name?: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  details?: string;
  ip_address?: string;
  created_at: string;
}

export type MorchaWing =
  | 'Main Wing'
  | 'Yuva (Youth)'
  | 'Mahila (Women)'
  | 'Kisan (Farmers)'
  | 'SC'
  | 'ST'
  | 'OBC'
  | 'Minority';

export interface ShaktiKendra {
  id: string;
  code: string;
  name: string;
  sector: 'North' | 'Central' | 'South';
  incharge_name?: string;
  incharge_phone?: string;
  booth_count?: number;
  total_voters?: number;
}

export interface PollingBooth {
  id: string;
  booth_number: number;
  ward_number: number;
  name: string;
  building: string;
  shakti_kendra_id: string;
  shakti_kendra_name?: string;
  sector?: 'North' | 'Central' | 'South';
  total_voters: number;
  historical_turnout: number;
  target_turnout: number;
  incharge_name?: string;
  incharge_phone?: string;
  status: 'Active' | 'Watchlist' | 'Weak';
  panna_count?: number;
  assigned_pannas?: number;
  vacant_pannas?: number;
  voter_records?: number;
  supporter_count?: number;
  voted_count?: number;
  latest_turnout_pct?: number;
  open_grievances?: number;
  pending_beneficiaries?: number;
}

export interface PannaItem {
  id: string;
  booth_id: string;
  booth_number?: number;
  booth_name?: string;
  panna_number: number;
  serial_from: number;
  serial_to: number;
  voter_count: number;
  family_count: number;
  pramukh_name?: string;
  pramukh_phone?: string;
  samiti_members: number;
  status: 'Assigned' | 'Vacant' | 'Active';
}

export interface VoterRecord {
  id: string;
  booth_id: string;
  booth_number?: number;
  booth_name?: string;
  booth_building?: string;
  ward_number?: number;
  panna_id?: string;
  panna_number?: number;
  family_id: string;
  house_no: string;
  epic_no: string;
  full_name: string;
  guardian_name?: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  phone?: string;
  social_tag?: string;
  voter_status: 'Active' | 'Migrated' | 'Deceased';
  sentiment: 'Supporter' | 'Undecided' | 'Opponent';
  voted_today: number;
  voted_at?: string;
  notes?: string;
}

export interface SchemeBeneficiary {
  id: string;
  voter_id?: string;
  family_id?: string;
  household_head: string;
  booth_id: string;
  booth_number?: number;
  ward_number?: number;
  house_no?: string;
  phone?: string;
  scheme_name: string;
  scheme_tier: 'Central' | 'State' | 'Panchayat';
  benefit_amount?: string;
  delivery_status: 'Received' | 'Pending' | 'In Verification' | 'Issue Reported';
  assigned_worker_id?: string;
  assigned_worker_name?: string;
  last_followup_date?: string;
  notes?: string;
}

export interface FieldCheckin {
  id: string;
  title: string;
  program_type:
    | 'Mann Ki Baat'
    | 'Seva Drive'
    | 'Cleanliness Drive'
    | 'Door-to-Door Sampark'
    | 'Booth Meeting'
    | 'Health Camp'
    | 'Flagship Outreach';
  booth_id?: string;
  booth_number?: number;
  worker_id?: string;
  worker_name: string;
  morcha: string;
  headcount: number;
  photo_url?: string;
  notes?: string;
  checkin_date: string;
  status: 'Submitted' | 'Verified' | 'Flagged';
  created_at?: string;
}

export interface LeaderPravas {
  id: string;
  leader_name: string;
  leader_role: string;
  booth_id?: string;
  booth_number?: number;
  morcha: string;
  visit_date: string;
  duration_hours: number;
  meeting_minutes: string;
  grievances_raised?: string;
  attendance: number;
  followup_status: 'Open' | 'In Progress' | 'Closed';
}

export interface CadreScorecardItem {
  id: string;
  full_name: string;
  role: string;
  morcha: string;
  status: string;
  completed_tasks: number;
  verified_checkins: number;
  beneficiary_followups: number;
  score: number;
  tier: 'Active' | 'Moderate' | 'Dormant';
}

export interface GrievanceUpdate {
  id: string;
  grievance_id: string;
  author_name: string;
  note: string;
  status_change?: string;
  created_at: string;
}

export interface GrievanceTicket {
  id: string;
  ticket_no: string;
  title: string;
  category: 'Water' | 'Streetlight' | 'Road' | 'Drainage' | 'Electricity' | 'Pension & Docs' | 'Sanitation' | 'Other';
  booth_id?: string;
  booth_number?: number;
  ward_number?: number;
  citizen_name: string;
  citizen_phone?: string;
  description: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  status: 'Open' | 'Assigned' | 'In Progress' | 'Resolved' | 'Closed';
  assigned_to_id?: string;
  assigned_to_name?: string;
  resolution_notes?: string;
  created_at: string;
  updated_at?: string;
  resolved_at?: string;
  updates?: GrievanceUpdate[];
}

