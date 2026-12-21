import { db } from './db.ts';

export function seedPmsDatabase() {
  const existing = (db.prepare('SELECT COUNT(*) as c FROM shakti_kendras').get() as any).c;
  if (existing > 0) {
    return;
  }

  console.log('Seeding Amloda Election Party Management System (Booths, Pannas, Voters, Labharthi, Pravas, Turnout, Grievances)...');

  const tx = db.transaction(() => {
    // 0. Assign Morcha wings to existing seeded users
    const users = db.prepare('SELECT id, role, full_name FROM users').all() as any[];
    const morchaCycle = ['Main Wing', 'Mahila (Women)', 'Yuva (Youth)', 'Kisan (Farmers)', 'OBC', 'SC', 'ST'];
    const updateUserMorcha = db.prepare('UPDATE users SET morcha = ? WHERE id = ?');
    users.forEach((u, idx) => {
      let morcha = morchaCycle[idx % morchaCycle.length];
      if (u.full_name.includes('Sunita') || u.full_name.includes('Rekha') || u.full_name.includes('Pooja')) {
        morcha = 'Mahila (Women)';
      } else if (u.full_name.includes('Rameshwar')) {
        morcha = 'Main Wing';
      } else if (u.full_name.includes('Vikram')) {
        morcha = 'Yuva (Youth)';
      } else if (u.full_name.includes('Rajesh') || u.full_name.includes('Kailash')) {
        morcha = 'Kisan (Farmers)';
      }
      updateUserMorcha.run(morcha, u.id);
    });

    const userIds = users.map((u) => u.id);
    const pickUser = (i: number) => users[i % users.length] || { id: null, full_name: 'Ward Worker' };

    // 1. Shakti Kendras (3 sectors grouping 4 booths each = 12 booths)
    const skInsert = db.prepare(`
      INSERT INTO shakti_kendras (id, code, name, sector, incharge_name, incharge_phone, incharge_user_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const kendras = [
      { id: 'sk-1', code: 'SK-01', name: 'North School Shakti Kendra', sector: 'North', nameIncharge: 'Rajesh Meena', phone: '98290-41101', uIdx: 2 },
      { id: 'sk-2', code: 'SK-02', name: 'Central Chaupal Shakti Kendra', sector: 'Central', nameIncharge: 'Sunita Devi Gurjar', phone: '98290-41102', uIdx: 1 },
      { id: 'sk-3', code: 'SK-03', name: 'South Canal Shakti Kendra', sector: 'South', nameIncharge: 'Vikram Singh Shekhawat', phone: '98290-41103', uIdx: 5 },
    ];
    for (const sk of kendras) {
      skInsert.run(sk.id, sk.code, sk.name, sk.sector, sk.nameIncharge, sk.phone, pickUser(sk.uIdx).id);
    }

    // 2. 12 Polling Booths (mapped to Wards 1-12)
    const boothData = [
      { num: 101, ward: 1, name: 'School East Hall', building: 'Govt Sr Sec School Room A', sk: 'sk-1', hist: 74.2, target: 82.0, status: 'Active', incharge: 'Mahesh Sharma', phone: '98291-10101', voters: 310 },
      { num: 102, ward: 2, name: 'School West Hall', building: 'Govt Sr Sec School Room B', sk: 'sk-1', hist: 69.5, target: 79.0, status: 'Active', incharge: 'Dinesh Verma', phone: '98291-10102', voters: 295 },
      { num: 103, ward: 3, name: 'Anganwadi North', building: 'Ward 3 Anganwadi Kendra', sk: 'sk-1', hist: 76.8, target: 83.0, status: 'Active', incharge: 'Rekha Bai', phone: '98291-10103', voters: 270 },
      { num: 104, ward: 4, name: 'Health Sub-Center', building: 'Amloda Swasthya Kendra', sk: 'sk-1', hist: 58.4, target: 74.0, status: 'Weak', incharge: 'Suresh Yadav', phone: '98291-10104', voters: 325 },
      { num: 105, ward: 5, name: 'Banyan Chaupal East', building: 'Old Panchayat Hall', sk: 'sk-2', hist: 79.1, target: 84.0, status: 'Active', incharge: 'Rameshwar Prasad Sharma', phone: '98291-10105', voters: 340 },
      { num: 106, ward: 6, name: 'Panchayat Bhavan Main', building: 'Gram Panchayat Bhavan', sk: 'sk-2', hist: 81.4, target: 86.0, status: 'Active', incharge: 'Sunita Devi Gurjar', phone: '98291-10106', voters: 365 },
      { num: 107, ward: 7, name: 'RO Plant Community Hall', building: 'Water Works Center', sk: 'sk-2', hist: 64.0, target: 76.0, status: 'Watchlist', incharge: 'Om Prakash Saini', phone: '98291-10107', voters: 280 },
      { num: 108, ward: 8, name: 'Main Market Shed', building: 'Cooperative Store Room', sk: 'sk-2', hist: 71.2, target: 79.0, status: 'Active', incharge: 'Pooja Saini', phone: '98291-10108', voters: 305 },
      { num: 109, ward: 9, name: 'Temple Courtyard South', building: 'Dharamshala Room 1', sk: 'sk-3', hist: 63.5, target: 75.0, status: 'Watchlist', incharge: 'Bhagwan Das Meena', phone: '98291-10109', voters: 260 },
      { num: 110, ward: 10, name: 'Canal Sluice Gate Room', building: 'Irrigation Rest House', sk: 'sk-3', hist: 55.2, target: 72.0, status: 'Weak', incharge: 'Kishan Lal Gurjar', phone: '98291-10110', voters: 290 },
      { num: 111, ward: 11, name: 'Kisan Mandi Yard', building: 'Krishi Upaj Kendra', sk: 'sk-3', hist: 68.7, target: 78.0, status: 'Active', incharge: 'Hemraj Choudhary', phone: '98291-10111', voters: 275 },
      { num: 112, ward: 12, name: 'Dhani Primary School', building: 'Outer Dhani School Room', sk: 'sk-3', hist: 59.8, target: 73.0, status: 'Weak', incharge: 'Gopal Jat', phone: '98291-10112', voters: 245 },
    ];

    const boothInsert = db.prepare(`
      INSERT INTO polling_booths (id, booth_number, ward_number, name, building, shakti_kendra_id, total_voters, historical_turnout, target_turnout, incharge_name, incharge_phone, incharge_user_id, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const pannaInsert = db.prepare(`
      INSERT INTO pannas (id, booth_id, panna_number, serial_from, serial_to, voter_count, family_count, pramukh_name, pramukh_phone, samiti_members, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const pramukhNames = [
      'Arjun Sharma', 'Kavita Devi', 'Bhanwar Lal', 'Nirmala Joshi', 'Devendra Singh', 'Sita Bai',
      'Prakash Mali', 'Geeta Gurjar', 'Raghav Meena', 'Anita Verma', 'Vinod Saini', 'Mamta Choudhary',
      'Lokesh Yadav', 'Pinki Kumari', 'Ashok Jat', 'Sarita Devi', 'Sanjay Tiwari', 'Komal Sharma',
    ];

    // 3. Seed 36 Pannas (3 per booth) & mark a few realistically vacant on Weak booths
    boothData.forEach((b, bIdx) => {
      const bId = `booth-${b.num}`;
      boothInsert.run(bId, b.num, b.ward, b.name, b.building, b.sk, b.voters, b.hist, b.target, b.incharge, b.phone, pickUser(bIdx).id, b.status);

      for (let p = 1; p <= 3; p++) {
        const isVacant = b.status === 'Weak' && p === 3;
        const pId = `panna-${b.num}-${p}`;
        const from = (p - 1) * 45 + 1;
        const to = p * 45;
        const pramukh = isVacant ? null : pramukhNames[(bIdx * 3 + p) % pramukhNames.length];
        const phone = isVacant ? null : `98292-${b.num}0${p}`;
        pannaInsert.run(
          pId, bId, p, from, to, 45, 9,
          pramukh, phone, isVacant ? 0 : (p === 1 ? 5 : 3),
          isVacant ? 'Vacant' : (p === 1 ? 'Active' : 'Assigned')
        );
      }
    });

    // 4. Seed realistic Voters & Households (72 voters across 24 families spanning all 12 booths)
    const familyTemplates = [
      { surname: 'Sharma', tag: 'General', head: 'Hariom Sharma', spouse: 'Kamla Sharma', youth: 'Rohit Sharma' },
      { surname: 'Gurjar', tag: 'OBC', head: 'Ramprasad Gurjar', spouse: 'Savitri Gurjar', youth: 'Deepak Gurjar' },
      { surname: 'Meena', tag: 'ST', head: 'Madan Lal Meena', spouse: 'Phooli Meena', youth: 'Manish Meena' },
      { surname: 'Saini', tag: 'OBC', head: 'Nathu Lal Saini', spouse: 'Pushpa Saini', youth: 'Kiran Saini' },
      { surname: 'Choudhary', tag: 'OBC', head: 'Jagdish Choudhary', spouse: 'Vimla Choudhary', youth: 'Ankit Choudhary' },
      { surname: 'Verma', tag: 'SC', head: 'Ratan Lal Verma', spouse: 'Meera Verma', youth: 'Sanjay Verma' },
      { surname: 'Yadav', tag: 'OBC', head: 'Shyam Singh Yadav', spouse: 'Sunita Yadav', youth: 'Vikas Yadav' },
      { surname: 'Jat', tag: 'OBC', head: 'Babu Lal Jat', spouse: 'Shanti Jat', youth: 'Neeraj Jat' },
      { surname: 'Khan', tag: 'Minority', head: 'Salim Khan', spouse: 'Naseem Bano', youth: 'Imran Khan' },
      { surname: 'Bairwa', tag: 'SC', head: 'Chhotu Lal Bairwa', spouse: 'Geeta Bairwa', youth: 'Pankaj Bairwa' },
      { surname: 'Joshi', tag: 'General', head: 'Gokul Prasad Joshi', spouse: 'Radha Joshi', youth: 'Neha Joshi' },
      { surname: 'Mali', tag: 'OBC', head: 'Kalyan Mali', spouse: 'Kesar Mali', youth: 'Rakesh Mali' },
    ];

    const voterInsert = db.prepare(`
      INSERT INTO voters (id, booth_id, panna_id, family_id, house_no, epic_no, full_name, guardian_name, age, gender, phone, social_tag, voter_status, sentiment, voted_today, voted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seededFamilies: { familyId: string; headVoterId: string; head: string; boothId: string; houseNo: string; phone: string }[] = [];
    let voterCounter = 1;

    boothData.forEach((b, bIdx) => {
      const bId = `booth-${b.num}`;
      for (let f = 0; f < 2; f++) {
        const tmpl = familyTemplates[(bIdx * 2 + f) % familyTemplates.length];
        const famId = `FAM-${b.num}-${f + 1}`;
        const houseNo = `${b.ward}${f === 0 ? 'A' : 'B'}-${12 + bIdx * 3 + f}`;
        const pannaId = `panna-${b.num}-${f + 1}`;
        const phone = `94140-${b.num}${f}12`;

        const sentiment: 'Supporter' | 'Undecided' | 'Opponent' =
          (bIdx + f) % 5 === 0 ? 'Undecided' : (bIdx === 9 && f === 1) ? 'Opponent' : 'Supporter';

        const headId = `vot-${voterCounter++}`;
        const headVoted = (bIdx % 2 === 0 && sentiment === 'Supporter') ? 1 : 0;
        voterInsert.run(
          headId, bId, pannaId, famId, houseNo,
          `AML-${b.num}-${String(f * 3 + 1).padStart(3, '0')}`,
          tmpl.head, `S/o Ram ${tmpl.surname}`, 48 + (bIdx % 12), 'Male', phone,
          tmpl.tag, 'Active', sentiment, headVoted, headVoted ? '2026-12-20 10:15:00' : null
        );

        const spouseId = `vot-${voterCounter++}`;
        const spouseVoted = (bIdx % 3 === 0 && sentiment === 'Supporter') ? 1 : 0;
        voterInsert.run(
          spouseId, bId, pannaId, famId, houseNo,
          `AML-${b.num}-${String(f * 3 + 2).padStart(3, '0')}`,
          tmpl.spouse, `W/o ${tmpl.head}`, 44 + (bIdx % 10), 'Female', phone,
          tmpl.tag, 'Active', sentiment, spouseVoted, spouseVoted ? '2026-12-20 10:18:00' : null
        );

        const youthId = `vot-${voterCounter++}`;
        const youthStatus = (bIdx === 3 && f === 1) ? 'Migrated' : (bIdx === 10 && f === 1) ? 'Deceased' : 'Active';
        const youthSentiment = youthStatus === 'Active' ? (f === 1 && bIdx % 4 === 0 ? 'Undecided' : sentiment) : 'Undecided';
        voterInsert.run(
          youthId, bId, pannaId, famId, houseNo,
          `AML-${b.num}-${String(f * 3 + 3).padStart(3, '0')}`,
          tmpl.youth, `S/o ${tmpl.head}`, 23 + (bIdx % 7), tmpl.youth.startsWith('Kiran') || tmpl.youth.startsWith('Neha') ? 'Female' : 'Male',
          `94141-${b.num}${f}88`, tmpl.tag, youthStatus, youthSentiment, 0, null
        );

        seededFamilies.push({ familyId: famId, headVoterId: headId, head: tmpl.head, boothId: bId, houseNo, phone });
      }
    });

    // 5. Scheme Beneficiaries (Labharthi Mapping)
    const schemes = [
      { name: 'PM-Kisan Samman Nidhi', tier: 'Central', amt: '₹6,000 / yr' },
      { name: 'Jal Jeevan Tap Connection', tier: 'Central', amt: 'Household Tap' },
      { name: 'PM Awas Yojana (Gramin)', tier: 'Central', amt: '₹1,20,000' },
      { name: 'Ujjwala Gas Subsidy', tier: 'Central', amt: '₹300 / cylinder' },
      { name: 'Old Age / Widow Pension', tier: 'State', amt: '₹1,150 / mo' },
      { name: 'Panchayat Solar Home Light', tier: 'Panchayat', amt: 'Subsidized Unit' },
    ];
    const benInsert = db.prepare(`
      INSERT INTO scheme_beneficiaries (id, voter_id, family_id, household_head, booth_id, house_no, phone, scheme_name, scheme_tier, benefit_amount, delivery_status, assigned_worker_id, assigned_worker_name, last_followup_date, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    seededFamilies.forEach((fam, idx) => {
      const s = schemes[idx % schemes.length];
      const w = pickUser(idx);
      const status = idx % 5 === 0 ? 'Pending' : idx % 7 === 0 ? 'Issue Reported' : idx % 6 === 0 ? 'In Verification' : 'Received';
      benInsert.run(
        `ben-${idx + 1}`, fam.headVoterId, fam.familyId, fam.head, fam.boothId, fam.houseNo, fam.phone,
        s.name, s.tier, s.amt, status, w.id, w.full_name,
        status === 'Received' ? '2026-12-12' : '2026-12-18',
        status === 'Received' ? 'Confirmed during household visit.' : 'Follow-up scheduled for document/bank verification.'
      );
      // Add a second scheme for half the families
      if (idx % 2 === 0) {
        const s2 = schemes[(idx + 2) % schemes.length];
        benInsert.run(
          `ben-${idx + 1}-b`, fam.headVoterId, fam.familyId, fam.head, fam.boothId, fam.houseNo, fam.phone,
          s2.name, s2.tier, s2.amt, idx % 4 === 0 ? 'Pending' : 'Received', w.id, w.full_name,
          '2026-12-14', 'Synced from Panchayat register.'
        );
      }
    });

    // 6. Field Activity Check-ins (Photo-Verified Program Proof)
    const checkinInsert = db.prepare(`
      INSERT INTO field_checkins (id, title, program_type, booth_id, morcha, worker_id, worker_name, headcount, photo_url, notes, checkin_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const checkins = [
      { id: 'chk-1', title: 'Banyan Chaupal Listening Session', type: 'Mann Ki Baat', booth: 'booth-105', morcha: 'Main Wing', uIdx: 0, count: 84, photo: '/src/assets/images/amloda_chaupal_sabha_1797781810383.jpg', notes: 'Broadcast played with solar speaker; 12 new youth volunteers registered.', date: '2026-12-15', status: 'Verified' },
      { id: 'chk-2', title: 'School Lane Cleanliness Drive', type: 'Cleanliness Drive', booth: 'booth-101', morcha: 'Yuva (Youth)', uIdx: 5, count: 38, photo: '/src/assets/images/amloda_school_lab_1797781807595.jpg', notes: 'Cleared drainage stretch near school gate and reading room.', date: '2026-12-16', status: 'Verified' },
      { id: 'chk-3', title: 'Evening Solar Lamp Inspection', type: 'Seva Drive', booth: 'booth-106', morcha: 'Main Wing', uIdx: 1, count: 22, photo: '/src/assets/images/amloda_solar_lights_1797781808619.jpg', notes: 'Checked battery charge and pole alignments across Wards 4–6.', date: '2026-12-17', status: 'Verified' },
      { id: 'chk-4', title: 'Canal Road Household Outreach', type: 'Door-to-Door Sampark', booth: 'booth-110', morcha: 'Mahila (Women)', uIdx: 4, count: 46, photo: '/src/assets/images/amloda_water_canal_1794206970628.jpg', notes: 'Met 28 families regarding tap pressure and pension paperwork.', date: '2026-12-18', status: 'Submitted' },
      { id: 'chk-5', title: 'Panchayat Bhavan Booth Review', type: 'Booth Meeting', booth: 'booth-106', morcha: 'Kisan (Farmers)', uIdx: 2, count: 31, photo: '/src/assets/images/amloda_panchayat_bhavan_1794206971250.jpg', notes: 'Finalized polling booth agents and panna checklists.', date: '2026-12-19', status: 'Verified' },
    ];
    for (const c of checkins) {
      const u = pickUser(c.uIdx);
      checkinInsert.run(c.id, c.title, c.type, c.booth, c.morcha, u.id, u.full_name, c.count, c.photo, c.notes, c.date, c.status);
    }

    // 7. Leader Pravas (Tour) Logs
    const pravasInsert = db.prepare(`
      INSERT INTO leader_pravas (id, leader_name, leader_role, booth_id, morcha, visit_date, duration_hours, meeting_minutes, grievances_raised, attendance, followup_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const pravasRows = [
      { id: 'prv-1', leader: 'Rameshwar Prasad Sharma', role: 'Sarpanch', booth: 'booth-104', morcha: 'Main Wing', date: '2026-12-14', hrs: 2.5, mins: 'Met Health Sub-Center families and reviewed pending Panna #3 vacancy.', griev: 'Low voltage near Ward 4 pump; stray cattle fencing.', att: 42, status: 'In Progress' },
      { id: 'prv-2', leader: 'Sunita Devi Gurjar', role: 'Up-Sarpanch', booth: 'booth-110', morcha: 'Mahila (Women)', date: '2026-12-16', hrs: 3.0, mins: 'Shakti Kendra review focused on canal-side turnout gap and Ujjwala renewals.', griev: 'Broken culvert near sluice gate; evening light outage.', att: 54, status: 'Open' },
      { id: 'prv-3', leader: 'Rajesh Meena', role: 'BDO Liaison', booth: 'booth-112', morcha: 'Kisan (Farmers)', date: '2026-12-18', hrs: 2.0, mins: 'Dhani farmer consultation covering PM-Kisan KYC and link road graveling.', griev: '2 km unpaved track toward primary school.', att: 37, status: 'In Progress' },
    ];
    for (const p of pravasRows) {
      pravasInsert.run(p.id, p.leader, p.role, p.booth, p.morcha, p.date, p.hrs, p.mins, p.griev, p.att, p.status);
    }

    // 8. Hourly Polling-Day Turnout Logs
    const turnoutInsert = db.prepare(`
      INSERT INTO booth_turnout_logs (id, booth_id, slot_label, votes_polled, turnout_pct, recorded_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const slots = [
      { label: '09:00', mult: 0.14 },
      { label: '11:00', mult: 0.31 },
      { label: '13:00', mult: 0.46 },
      { label: '15:00', mult: 0.59 },
    ];
    boothData.forEach((b) => {
      const bId = `booth-${b.num}`;
      const factor = b.status === 'Weak' ? 0.78 : b.status === 'Watchlist' ? 0.91 : 1.04;
      slots.forEach((s) => {
        const pct = Math.min(92, Number((s.mult * 100 * factor).toFixed(1)));
        const polled = Math.round((b.voters * pct) / 100);
        turnoutInsert.run(`trn-${b.num}-${s.label.replace(':', '')}`, bId, s.label, polled, pct, b.incharge);
      });
    });

    // 9. Two-Way Citizen Grievances
    const grvInsert = db.prepare(`
      INSERT INTO grievances (id, ticket_no, title, category, booth_id, ward_number, citizen_name, citizen_phone, description, priority, status, assigned_to_id, assigned_to_name, resolution_notes, resolved_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const grvUpdateInsert = db.prepare(`
      INSERT INTO grievance_updates (id, grievance_id, author_name, note, status_change)
      VALUES (?, ?, ?, ?, ?)
    `);
    const grievances = [
      { id: 'grv-1', no: 'GRV-1001', title: 'Solar lamp flickering near School West turn', cat: 'Streetlight', booth: 'booth-102', ward: 2, citizen: 'Dinesh Verma', phone: '98290-55101', desc: 'Pole #14 turns off after 8 PM leaving the school lane dark.', prio: 'High', status: 'In Progress', uIdx: 5, note: 'Battery controller replacement ordered from district store.' },
      { id: 'grv-2', no: 'GRV-1002', title: 'Low morning tap pressure in Ward 7 tail-end', cat: 'Water', booth: 'booth-107', ward: 7, citizen: 'Om Prakash Saini', phone: '98290-55102', desc: 'Last 10 houses receive only 15 minutes of supply during the 6 AM cycle.', prio: 'Urgent', status: 'Assigned', uIdx: 5, note: 'Valve inspection scheduled with plumber team tomorrow morning.' },
      { id: 'grv-3', no: 'GRV-1003', title: 'Culvert slab cracked near Canal Sluice Gate', cat: 'Road', booth: 'booth-110', ward: 10, citizen: 'Kishan Lal Gurjar', phone: '98290-55103', desc: 'Tractor movement widened the edge crack before harvest transport.', prio: 'High', status: 'Open', uIdx: 2, note: null },
      { id: 'grv-4', no: 'GRV-1004', title: 'Widow pension KYC pending bank seeding', cat: 'Pension & Docs', booth: 'booth-104', ward: 4, citizen: 'Pushpa Devi', phone: '98290-55104', desc: 'Three months arrears pending Aadhaar-bank linkage verification.', prio: 'Medium', status: 'In Progress', uIdx: 4, note: 'Ward Panch visited household and collected passbook copy.' },
      { id: 'grv-5', no: 'GRV-1005', title: 'Blocked drain opposite Cooperative Store', cat: 'Drainage', booth: 'booth-108', ward: 8, citizen: 'Manoj Gupta', phone: '98290-55105', desc: 'Overflow water pooling beside evening market stalls.', prio: 'Medium', status: 'Resolved', uIdx: 6, note: 'Cleared silt and replaced stone grating slab.' },
    ];
    for (const g of grievances) {
      const u = pickUser(g.uIdx);
      grvInsert.run(
        g.id, g.no, g.title, g.cat, g.booth, g.ward, g.citizen, g.phone, g.desc, g.prio, g.status,
        u.id, u.full_name, g.status === 'Resolved' ? g.note : null,
        g.status === 'Resolved' ? '2026-12-18 16:40:00' : null
      );
      grvUpdateInsert.run(`grvu-${g.id}-1`, g.id, 'Panchayat Desk', 'Ticket logged and mapped to polling booth.', 'Open');
      if (g.note) {
        grvUpdateInsert.run(`grvu-${g.id}-2`, g.id, u.full_name, g.note, g.status);
      }
    }

    // Keep userIds referenced so linter stays quiet
    void userIds;
  });

  tx();
  console.log('PMS data seeded successfully.');
}
