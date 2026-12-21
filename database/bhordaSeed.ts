import fs from 'fs';
import path from 'path';
import { db } from './db.ts';

// Verified village center for Bhorda (भोरड़ा), PO Bhorda BO, Tehsil/PS Bhadrajun,
// AC 141 - Ahore, District Jalore, Rajasthan — PIN 307029
export const BHORDA_CENTER = { lat: 25.67638, lng: 72.75397 };

export interface BhordaSection {
  num: number;
  name: string;
  englishName: string;
  serialFrom: number;
  serialTo: number;
  approxElectors: number;
  lat: number;
  lng: number;
}

// All 14 authentic sections (अनुभाग) & serial ranges verified from
// 2026-EROLLGEN-S20-141-SIR-FinalRoll-Revision1-HIN-8-WI_8ac7f46b.pdf
export const BHORDA_SECTIONS: BhordaSection[] = [
  { num: 1, name: '1-सुथारों का वास, भोरड़ा', englishName: 'Sutharo Ka Vas', serialFrom: 1, serialTo: 39, approxElectors: 39, lat: 25.67805, lng: 72.75235 },
  { num: 2, name: '2-कुम्हारो का वास, भोरड़ा', englishName: 'Kumharo Ka Vas', serialFrom: 40, serialTo: 90, approxElectors: 51, lat: 25.67825, lng: 72.75388 },
  { num: 3, name: '3-दर्जियो का वास, भोरड़ा', englishName: 'Darjiyo Ka Vas', serialFrom: 91, serialTo: 103, approxElectors: 13, lat: 25.67772, lng: 72.75508 },
  { num: 4, name: '4-आम रास्ता, भोरड़ा', englishName: 'Aam Rasta', serialFrom: 104, serialTo: 107, approxElectors: 4, lat: 25.67708, lng: 72.75332 },
  { num: 5, name: '5-मेघवालो का वास, भोरड़ा', englishName: 'Meghwalo Ka Vas', serialFrom: 108, serialTo: 172, approxElectors: 66, lat: 25.67715, lng: 72.75162 },
  { num: 6, name: '6-प्रवेश द्वार के पास, भोरड़ा', englishName: 'Pravesh Dwar Ke Paas', serialFrom: 173, serialTo: 228, approxElectors: 57, lat: 25.67668, lng: 72.75572 },
  { num: 7, name: '7-आम सड़क बिजली, भोरड़ा', englishName: 'Aam Sadak Bijli', serialFrom: 229, serialTo: 296, approxElectors: 68, lat: 25.67642, lng: 72.75405 },
  { num: 8, name: '8-आम चौराहा, भोरड़ा', englishName: 'Aam Chauraha', serialFrom: 297, serialTo: 314, approxElectors: 18, lat: 25.67608, lng: 72.75298 },
  { num: 9, name: '9-नीलकंठ रोड, भोरड़ा', englishName: 'Neelkanth Road', serialFrom: 315, serialTo: 411, approxElectors: 97, lat: 25.67538, lng: 72.75518 },
  { num: 10, name: '10-रेबारियो का वास, भोरड़ा', englishName: 'Rebariyo Ka Vas', serialFrom: 412, serialTo: 490, approxElectors: 79, lat: 25.67508, lng: 72.75195 },
  { num: 11, name: '11-घांचियों का वास, भोरड़ा', englishName: 'Ghanchiyo Ka Vas', serialFrom: 491, serialTo: 511, approxElectors: 21, lat: 25.67462, lng: 72.75342 },
  { num: 12, name: '12-चौधरियो का वास, भोरड़ा', englishName: 'Choudhariyo Ka Vas', serialFrom: 512, serialTo: 628, approxElectors: 116, lat: 25.67448, lng: 72.75488 },
  { num: 13, name: '13-ओडो का वास, भोरड़ा', englishName: 'Odo Ka Vas', serialFrom: 629, serialTo: 692, approxElectors: 64, lat: 25.67388, lng: 72.75282 },
  { num: 14, name: '14-मेडावाली गली, भोरड़ा', englishName: 'Medawali Gali', serialFrom: 693, serialTo: 983, approxElectors: 291, lat: 25.67578, lng: 72.75665 },
];

export const BHORDA_PDF_PATH =
  '/assets/aistudio/2026-EROLLGEN-S20-141-SIR-FinalRoll-Revision1-HIN-8-WI_8ac7f46b.pdf';

export const BHORDA_ROLL_META = {
  ac: '141 - आहोर (सामान्य) / Ahore',
  pc: '18 - जालोर (सामान्य) / Jalore',
  partNo: 8,
  village: 'Bhorda (भोरड़ा)',
  pollingStation: 'राजकीय उच्च माध्यमिक विद्यालय, बायां कमरा, भोरड़ा',
  tehsil: 'भाद्राजून (Bhadrajun)',
  district: 'जालौर (Jalore)',
  pin: '307029',
  qualifyingDate: '01-01-2026',
  publishedDate: '21-02-2026',
  male: 528,
  female: 456,
  thirdGender: 0,
  netTotal: 984,
  originalTotal: 983,
  additions: 2,
  deletions: 1,
  pdfPath: BHORDA_PDF_PATH,
};

interface ExtractedBhordaVoter {
  serial_no: number;
  epic_no: string;
  full_name: string;
  guardian_name: string;
  house_no: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  is_deleted: boolean;
  section_num: number;
  mohalla: string;
  page: number;
  note?: string;
}

function normHouseKey(raw: string): string {
  return (raw || 'UNMAPPED').toUpperCase().replace(/[^A-Z0-9-]/g, '') || 'UNMAPPED';
}

// Golden-angle spiral placement around each real section anchor so every house pin stays distinct and readable
function houseSpiralCoords(section: BhordaSection, indexInSection: number): { lat: number; lng: number } {
  const goldenAngle = 2.399963229728653;
  const rMeters = section.num === 14 ? 22 * Math.sqrt(indexInSection + 1) : 17 * Math.sqrt(indexInSection + 1);
  const angle = indexInSection * goldenAngle;
  const dLat = (rMeters * Math.sin(angle)) / 111320;
  const dLng = (rMeters * Math.cos(angle)) / (111320 * Math.cos((section.lat * Math.PI) / 180));
  return {
    lat: Number((section.lat + dLat).toFixed(6)),
    lng: Number((section.lng + dLng).toFixed(6)),
  };
}

export function seedBhordaBooth() {
  const existingBooth = db.prepare('SELECT id FROM polling_booths WHERE id = ?').get('booth-8');
  const currentBhordaVoters = (db.prepare("SELECT COUNT(*) as c FROM voters WHERE booth_id = 'booth-8'").get() as any).c;

  // Load full extracted authentic roll (985 serials from the 44-page uploaded CEO Rajasthan PDF)
  const jsonPath = path.resolve(process.cwd(), 'database', 'bhorda_voters_full.json');
  const hasFullJson = fs.existsSync(jsonPath);

  // Skip full re-seed if already seeded with all 985 voters
  if (existingBooth && currentBhordaVoters >= 980) {
    return;
  }

  const tx = db.transaction(() => {
    // 1. Shakti Kendra for Ahore / Bhorda Booth #8
    db.prepare(`
      INSERT OR IGNORE INTO shakti_kendras (id, code, name, sector, incharge_name, incharge_phone, incharge_user_id)
      VALUES (?, ?, ?, 'Central', ?, ?, NULL)
    `).run(
      'sk-bhorda-8',
      'SK-AHR-08',
      'Bhorda (141-Ahore, Jalore) Shakti Kendra',
      'Booth #8 Coordinator (To Assign)',
      '—'
    );

    // 2. Polling Booth #8 — Bhorda
    if (!existingBooth) {
      db.prepare(`
        INSERT INTO polling_booths (
          id, booth_number, ward_number, name, building, shakti_kendra_id,
          total_voters, historical_turnout, target_turnout, incharge_name, incharge_phone, incharge_user_id, status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
      `).run(
        'booth-8',
        8,
        8,
        'Bhorda (भोरड़ा) — AC 141 Ahore',
        'राजकीय उच्च माध्यमिक विद्यालय, बायां कमरा, भोरड़ा (PIN 307029)',
        'sk-bhorda-8',
        984,
        66.0,
        78.0,
        'Unassigned (Imported Roll)',
        '—',
        'Watchlist'
      );
    }

    // 3. Seed 33 Panna records covering Serial 1–985
    const insertPanna = db.prepare(`
      INSERT OR IGNORE INTO pannas (
        id, booth_id, panna_number, serial_from, serial_to, voter_count, family_count,
        pramukh_name, pramukh_phone, samiti_members, status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, 0, 'Vacant')
    `);
    for (let p = 1; p <= 33; p++) {
      const from = (p - 1) * 30 + 1;
      const to = Math.min(985, p * 30);
      insertPanna.run(`panna-8-${p}`, 'booth-8', p, from, to, to - from + 1, Math.ceil((to - from + 1) / 4));
    }

    if (!hasFullJson) {
      return;
    }

    const fullRoll = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as ExtractedBhordaVoter[];

    // Remove earlier summary-only SEC-* placeholder pins and partial voters for booth-8 so every real home & voter maps cleanly
    db.prepare("DELETE FROM voters WHERE booth_id = 'booth-8'").run();
    db.prepare("DELETE FROM households WHERE booth_id = 'booth-8'").run();

    // Group voters by (section_num, normalized house_no) so every house sits inside its real Bhorda section
    // Keep unique(booth_id, house_no) constraint satisfied by using display label e.g. "S1-98" only if same house_no repeats across different sections
    const groups = new Map<string, ExtractedBhordaVoter[]>();
    const houseNoSectionCounts = new Map<string, Set<number>>();
    for (const v of fullRoll) {
      const hKey = normHouseKey(v.house_no);
      const secSet = houseNoSectionCounts.get(hKey) || new Set<number>();
      secSet.add(v.section_num);
      houseNoSectionCounts.set(hKey, secSet);

      const gKey = `${v.section_num}__${hKey}`;
      const list = groups.get(gKey) || [];
      list.push(v);
      groups.set(gKey, list);
    }

    const insertHh = db.prepare(`
      INSERT INTO households (
        id, booth_id, ward_id, house_no, mohalla, lat, lng, geo_verified, family_head_name, total_voters
      )
      VALUES (?, 'booth-8', 8, ?, ?, ?, ?, 0, ?, ?)
    `);

    const insertVoter = db.prepare(`
      INSERT OR REPLACE INTO voters (
        id, booth_id, panna_id, family_id, house_no, epic_no, full_name, guardian_name,
        age, gender, phone, social_tag, voter_status, sentiment, serial_no, mohalla, household_id, notes
      )
      VALUES (?, 'booth-8', ?, ?, ?, ?, ?, ?, ?, ?, '', 'General', ?, 'Undecided', ?, ?, ?, ?)
    `);

    const sectionIdxCounter = new Map<number, number>();
    let householdCount = 0;

    for (const [, members] of groups.entries()) {
      members.sort((a, b) => b.age - a.age);
      const head = members[0];
      const sec = BHORDA_SECTIONS.find((s) => s.num === head.section_num) || BHORDA_SECTIONS[13];
      const secIdx = sectionIdxCounter.get(sec.num) || 0;
      sectionIdxCounter.set(sec.num, secIdx + 1);

      const { lat, lng } = houseSpiralCoords(sec, secIdx);
      const hKey = normHouseKey(head.house_no);
      const isSharedHouseNo = (houseNoSectionCounts.get(hKey)?.size || 1) > 1;
      const storedHouseNo = isSharedHouseNo ? `${head.house_no} (S${sec.num})` : head.house_no;
      const hhId = `hh-bhorda-s${sec.num}-${hKey}`;

      insertHh.run(
        hhId,
        storedHouseNo,
        sec.name,
        lat,
        lng,
        head.full_name,
        members.length
      );
      householdCount++;

      for (const m of members) {
        const pannaNo = Math.max(1, Math.min(33, Math.ceil(m.serial_no / 30)));
        const voterStatus = m.is_deleted ? 'Migrated' : 'Active';
        const noteText =
          m.note ||
          (m.is_deleted
            ? `Marked DELETED in uploaded Bhorda Part #8 PDF (p.${m.page})`
            : `Extracted from uploaded Bhorda Part #8 PDF (p.${m.page}, Sr. #${m.serial_no})`);

        insertVoter.run(
          `vot-bhorda-${m.serial_no}`,
          `panna-8-${pannaNo}`,
          `FAM-8-S${sec.num}-${hKey}`,
          storedHouseNo,
          m.epic_no,
          m.full_name,
          m.guardian_name,
          m.age,
          m.gender,
          voterStatus,
          m.serial_no,
          sec.name,
          hhId,
          noteText
        );
      }
    }

    // Update booth-8 exact elector count from roll
    const activeCount = fullRoll.filter((v) => !v.is_deleted).length;
    db.prepare('UPDATE polling_booths SET total_voters = ? WHERE id = ?').run(activeCount, 'booth-8');

    // Update Panna counts from real voters
    db.prepare(`
      UPDATE pannas
      SET voter_count = (SELECT COUNT(*) FROM voters v WHERE v.panna_id = pannas.id),
          family_count = (SELECT COUNT(DISTINCT v.household_id) FROM voters v WHERE v.panna_id = pannas.id)
      WHERE booth_id = 'booth-8'
    `).run();

    // Record authentic full PDF batch metadata
    db.prepare(`
      INSERT OR REPLACE INTO pdf_import_batches (
        id, filename, booth_id, imported_by_id, imported_by_name,
        total_parsed, total_imported, duplicates_flagged, households_created, status
      )
      VALUES (?, ?, 'booth-8', NULL, 'Gemini Full Roll OCR', ?, ?, 1, ?, 'Full Roll Mapped')
    `).run(
      'batch-bhorda-part-8',
      '2026-EROLLGEN-S20-141-SIR-FinalRoll-Revision1-HIN-8-WI_8ac7f46b.pdf',
      fullRoll.length,
      fullRoll.length,
      householdCount
    );
  });

  tx();
}
