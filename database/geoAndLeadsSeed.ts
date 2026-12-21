import { db } from './db.ts';
import { BHORDA_CENTER, BHORDA_SECTIONS } from './bhordaSeed.ts';

// Deterministic anchor coordinates for Nagaur District / Amloda Village (~27.198°N, 73.739°E)
export const MOHALLA_ANCHORS: Record<string, { lat: number; lng: number }> = {
  'School Road': { lat: 27.2028, lng: 73.7362 },
  'Swasthya Kendra Mohalla': { lat: 27.2025, lng: 73.7418 },
  'Banyan Chaupal': { lat: 27.1984, lng: 73.7370 },
  'Panchayat Chowk': { lat: 27.1982, lng: 73.7406 },
  'RO Plant Colony': { lat: 27.1965, lng: 73.7428 },
  'Main Market': { lat: 27.1972, lng: 73.7348 },
  'Canal Sluice Gate': { lat: 27.1938, lng: 73.7358 },
  'Kisan Mandi Road': { lat: 27.1936, lng: 73.7412 },
  'Outer Dhani': { lat: 27.1920, lng: 73.7440 },
  ...Object.fromEntries(BHORDA_SECTIONS.map((s) => [s.name, { lat: s.lat, lng: s.lng }])),
  ...Object.fromEntries(BHORDA_SECTIONS.map((s) => [s.englishName, { lat: s.lat, lng: s.lng }])),
};

const BOOTH_MOHALLA: Record<number, { mohalla: string; lat: number; lng: number }> = {
  8: { mohalla: BHORDA_SECTIONS[6].name, lat: BHORDA_CENTER.lat, lng: BHORDA_CENTER.lng },
  101: { mohalla: 'School Road', lat: 27.2030, lng: 73.7356 },
  102: { mohalla: 'School Road', lat: 27.2024, lng: 73.7378 },
  103: { mohalla: 'Swasthya Kendra Mohalla', lat: 27.2029, lng: 73.7409 },
  104: { mohalla: 'Swasthya Kendra Mohalla', lat: 27.2019, lng: 73.7430 },
  105: { mohalla: 'Banyan Chaupal', lat: 27.1988, lng: 73.7368 },
  106: { mohalla: 'Panchayat Chowk', lat: 27.1985, lng: 73.7401 },
  107: { mohalla: 'RO Plant Colony', lat: 27.1968, lng: 73.7425 },
  108: { mohalla: 'Main Market', lat: 27.1974, lng: 73.7344 },
  109: { mohalla: 'Canal Sluice Gate', lat: 27.1945, lng: 73.7379 },
  110: { mohalla: 'Canal Sluice Gate', lat: 27.1937, lng: 73.7350 },
  111: { mohalla: 'Kisan Mandi Road', lat: 27.1938, lng: 73.7415 },
  112: { mohalla: 'Outer Dhani', lat: 27.1921, lng: 73.7439 },
};

// Deterministic hash offset so house numbers sit stably along street corridors (~±120m)
export function geocodeHouse(boothNumber: number, houseNo: string, customMohalla?: string): { lat: number; lng: number; mohalla: string } {
  const base = BOOTH_MOHALLA[boothNumber] || { mohalla: 'Panchayat Chowk', lat: 27.1982, lng: 73.7392 };
  const matchBhorda = boothNumber === 8 && customMohalla
    ? BHORDA_SECTIONS.find(
        (s) =>
          s.name.includes(customMohalla) ||
          customMohalla.includes(s.englishName) ||
          s.englishName.toLowerCase().includes(customMohalla.toLowerCase())
      )
    : undefined;
  const anchor = matchBhorda
    ? { lat: matchBhorda.lat, lng: matchBhorda.lng }
    : (customMohalla && MOHALLA_ANCHORS[customMohalla]) || { lat: base.lat, lng: base.lng };
  let hash = 0;
  const key = `${boothNumber}-${houseNo.toUpperCase().trim()}`;
  for (let i = 0; i < key.length; i++) {
    hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0;
  }
  const latSpread = boothNumber === 8 ? 0.0009 : 0.0022;
  const lngSpread = boothNumber === 8 ? 0.0011 : 0.0026;
  const latOffset = (((Math.abs(hash) % 1000) / 1000) - 0.5) * latSpread;
  const lngOffset = (((Math.abs(hash >> 8) % 1000) / 1000) - 0.5) * lngSpread;
  return {
    lat: Number((anchor.lat + latOffset).toFixed(6)),
    lng: Number((anchor.lng + lngOffset).toFixed(6)),
    mohalla: matchBhorda?.name || customMohalla || base.mohalla,
  };
}

export function normalizeHouseNo(raw: string): string {
  return (raw || 'UNMAPPED').toUpperCase().replace(/[^A-Z0-9-]/g, '').replace(/^H-?/, '') || 'UNMAPPED';
}

export function seedGeoAndLeads() {
  const hhCount = (db.prepare('SELECT COUNT(*) as c FROM households').get() as any).c;

  // Backfill households from existing voters if empty
  if (hhCount === 0) {
    const voters = db.prepare(`
      SELECT v.*, b.booth_number, b.ward_number
      FROM voters v
      JOIN polling_booths b ON v.booth_id = b.id
      ORDER BY b.booth_number ASC, v.family_id ASC, v.age DESC
    `).all() as any[];

    const groups = new Map<string, any[]>();
    for (const v of voters) {
      const normHouse = normalizeHouseNo(v.house_no);
      const key = `${v.booth_id}__${normHouse}`;
      const list = groups.get(key) || [];
      list.push(v);
      groups.set(key, list);
    }

    const insertHh = db.prepare(`
      INSERT OR IGNORE INTO households (id, booth_id, ward_id, house_no, mohalla, lat, lng, geo_verified, family_head_name, total_voters)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const updateVoter = db.prepare(`
      UPDATE voters SET household_id = ?, mohalla = ?, serial_no = COALESCE(serial_no, ?)
      WHERE id = ?
    `);

    const tx = db.transaction(() => {
      let serialTracker: Record<string, number> = {};
      let hhIdx = 1;
      for (const [, members] of groups.entries()) {
        const first = members[0];
        const geo = geocodeHouse(first.booth_number, first.house_no);
        const hhId = `hh-${first.booth_number}-${hhIdx++}`;
        insertHh.run(
          hhId,
          first.booth_id,
          first.ward_number,
          first.house_no,
          geo.mohalla,
          geo.lat,
          geo.lng,
          hhIdx % 3 === 0 ? 1 : 0,
          first.full_name,
          members.length
        );
        for (const m of members) {
          serialTracker[m.booth_id] = (serialTracker[m.booth_id] || 0) + 1;
          updateVoter.run(hhId, geo.mohalla, serialTracker[m.booth_id], m.id);
        }
      }
    });
    tx();
  }

  // Generate fresh initial leads if table is empty
  const leadCount = (db.prepare('SELECT COUNT(*) as c FROM campaign_leads').get() as any).c;
  if (leadCount === 0) {
    generateCampaignLeads();
  }
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function generateCampaignLeads() {
  const households = db.prepare(`
    SELECT h.*, b.booth_number, b.name as booth_name, b.status as booth_status, b.incharge_name
    FROM households h
    JOIN polling_booths b ON h.booth_id = b.id
  `).all() as any[];

  const voters = db.prepare(`
    SELECT * FROM voters WHERE voter_status = 'Active'
  `).all() as any[];

  const beneficiaries = db.prepare(`
    SELECT * FROM scheme_beneficiaries
  `).all() as any[];

  const openGrievances = db.prepare(`
    SELECT g.*, b.booth_number
    FROM grievances g
    LEFT JOIN polling_booths b ON g.booth_id = b.id
    WHERE g.status NOT IN ('Resolved', 'Closed')
  `).all() as any[];

  const workers = db.prepare(`SELECT id, full_name, role, morcha FROM users WHERE status = 'Active'`).all() as any[];
  const yuvaWorker = workers.find(w => (w.morcha || '').includes('Yuva')) || workers[0];

  const votersByHh = new Map<string, any[]>();
  for (const v of voters) {
    if (!v.household_id) continue;
    const list = votersByHh.get(v.household_id) || [];
    list.push(v);
    votersByHh.set(v.household_id, list);
  }

  const hhSentiment = (hhId: string) => {
    const list = votersByHh.get(hhId) || [];
    if (list.some(v => v.sentiment === 'Supporter')) return 'Supporter';
    if (list.some(v => v.sentiment === 'Opponent')) return 'Opponent';
    return 'Undecided';
  };

  const supporterHhs = households.filter(h => hhSentiment(h.id) === 'Supporter');

  const newLeads: {
    id: string;
    household_id: string | null;
    booth_id: string;
    lead_type: string;
    priority_score: number;
    reason_text: string;
    assigned_worker_id: string | null;
    assigned_worker_name: string | null;
  }[] = [];

  // 1. High-Leverage Swing Households
  for (const h of households) {
    const list = votersByHh.get(h.id) || [];
    const sent = hhSentiment(h.id);
    if (sent !== 'Undecided' || list.length < 2) continue;
    const nearbySupporters = supporterHhs.filter(
      s => s.id !== h.id && haversineMeters(h.lat, h.lng, s.lat, s.lng) <= 260
    );
    if (nearbySupporters.length >= 1) {
      const helper = nearbySupporters[0];
      const score = Math.min(98, 68 + list.length * 6 + nearbySupporters.length * 4);
      newLeads.push({
        id: `lead-swing-${h.id}`,
        household_id: h.id,
        booth_id: h.booth_id,
        lead_type: 'High-Leverage Swing',
        priority_score: score,
        reason_text: `Visit House ${h.house_no} (${list.length} active votes, Booth #${h.booth_number}, ${h.mohalla}) alongside neighboring supporter ${helper.family_head_name} (${nearbySupporters.length} supporter homes nearby).`,
        assigned_worker_id: workers[0]?.id || null,
        assigned_worker_name: h.incharge_name || workers[0]?.full_name || 'Ward Lead',
      });
    }
  }

  // 2. Silent Labharthi Conversion
  for (const b of beneficiaries) {
    const hh = households.find(h => h.booth_id === b.booth_id && normalizeHouseNo(h.house_no) === normalizeHouseNo(b.house_no || ''));
    if (!hh) continue;
    const sent = hhSentiment(hh.id);
    if (sent === 'Undecided' || b.delivery_status !== 'Received') {
      const list = votersByHh.get(hh.id) || [];
      newLeads.push({
        id: `lead-lab-${b.id}`,
        household_id: hh.id,
        booth_id: hh.booth_id,
        lead_type: 'Silent Labharthi',
        priority_score: b.delivery_status !== 'Received' ? 88 : 79,
        reason_text: `${b.scheme_name} (${b.delivery_status}) at House ${hh.house_no} (${hh.family_head_name}, ${list.length || hh.total_voters} votes). Confirm benefit delivery and convert household sentiment.`,
        assigned_worker_id: b.assigned_worker_id || workers[0]?.id || null,
        assigned_worker_name: b.assigned_worker_name || workers[0]?.full_name || 'Field Worker',
      });
    }
  }

  // 3. Grievance-to-Vote Rescue
  for (const g of openGrievances) {
    const hh = households.find(h => h.booth_id === g.booth_id && hhSentiment(h.id) === 'Supporter') || households.find(h => h.booth_id === g.booth_id);
    newLeads.push({
      id: `lead-grv-${g.id}`,
      household_id: hh?.id || null,
      booth_id: g.booth_id || 'booth-101',
      lead_type: 'Grievance Rescue',
      priority_score: g.priority === 'Urgent' ? 96 : g.priority === 'High' ? 90 : 78,
      reason_text: `Resolve ${g.ticket_no} (${g.category}: "${g.title}") at Booth #${g.booth_number || '—'} for ${g.citizen_name} before supporter apathy sets in.`,
      assigned_worker_id: g.assigned_to_id || workers[0]?.id || null,
      assigned_worker_name: g.assigned_to_name || 'Ward Desk',
    });
  }

  // 4. Youth & First-Time Voter Clusters (18–26 grouped by mohalla)
  const youthByMohalla = new Map<string, any[]>();
  for (const v of voters) {
    if (v.age >= 18 && v.age <= 26) {
      const m = v.mohalla || 'Panchayat Chowk';
      const list = youthByMohalla.get(m) || [];
      list.push(v);
      youthByMohalla.set(m, list);
    }
  }
  for (const [mohalla, list] of youthByMohalla.entries()) {
    const boothId = list[0]?.booth_id || 'booth-101';
    const hhId = list[0]?.household_id || null;
    newLeads.push({
      id: `lead-youth-${mohalla.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
      household_id: hhId,
      booth_id: boothId,
      lead_type: 'Youth First-Time Cluster',
      priority_score: Math.min(92, 62 + list.length * 7),
      reason_text: `Assign Yuva Morcha lead (${yuvaWorker?.full_name || 'Youth Lead'}) to host a ${list.length}-voter young electors chaupal in ${mohalla}.`,
      assigned_worker_id: yuvaWorker?.id || null,
      assigned_worker_name: yuvaWorker?.full_name || 'Yuva Morcha Lead',
    });
  }

  // 5. Panna Vulnerability & Shortest Walking Pravas Route for Weak Booths
  const weakBooths = db.prepare(`SELECT * FROM polling_booths WHERE status IN ('Weak', 'Watchlist') ORDER BY historical_turnout ASC`).all() as any[];
  for (const wb of weakBooths.slice(0, 3)) {
    const stops = households.filter(h => h.booth_id === wb.id);
    if (stops.length === 0) continue;
    // Greedy nearest-neighbor order
    const ordered: any[] = [];
    const remaining = [...stops];
    ordered.push(remaining.shift());
    while (remaining.length > 0) {
      const last = ordered[ordered.length - 1];
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const d = haversineMeters(last.lat, last.lng, remaining[i].lat, remaining[i].lng);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      ordered.push(remaining.splice(bestIdx, 1)[0]);
    }
    const routeText = ordered.map(s => `House ${s.house_no} (${s.family_head_name})`).join(' → ');
    newLeads.push({
      id: `lead-pravas-${wb.id}`,
      household_id: ordered[0]?.id || null,
      booth_id: wb.id,
      lead_type: 'Pravas Walking Route',
      priority_score: wb.status === 'Weak' ? 91 : 76,
      reason_text: `45-min evening Pravas route for Booth #${wb.booth_number} (${wb.name}, ${wb.historical_turnout}% hist turnout): ${routeText}.`,
      assigned_worker_id: workers[0]?.id || null,
      assigned_worker_name: wb.incharge_name || 'Sarpanch Desk',
    });
  }

  const upsert = db.prepare(`
    INSERT INTO campaign_leads (id, household_id, booth_id, lead_type, priority_score, reason_text, assigned_worker_id, assigned_worker_name, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Open')
    ON CONFLICT(id) DO UPDATE SET
      priority_score = excluded.priority_score,
      reason_text = excluded.reason_text,
      updated_at = CURRENT_TIMESTAMP
  `);

  const tx = db.transaction(() => {
    for (const l of newLeads) {
      upsert.run(l.id, l.household_id, l.booth_id, l.lead_type, l.priority_score, l.reason_text, l.assigned_worker_id, l.assigned_worker_name);
    }
  });
  tx();

  return newLeads.length;
}
