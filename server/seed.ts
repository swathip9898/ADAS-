import fs from 'node:fs';
import path from 'node:path';
import { db, DATA_DIR, initSchema, logAudit, setSetting } from './db.ts';
import { hashPassword } from './auth.ts';
import { executeCsvImport, previewCsvImport } from './csvImporter.ts';

export function seedIfNeeded(force = false) {
  initSchema();

  const existingUsers = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (existingUsers.cnt > 0 && !force) {
    return;
  }

  setSetting('evaluation_period_open', 'true');
  setSetting('portal_title', 'ADAS Excellence Awards 2026');
  setSetting('expose_nominee_phone_to_jury', 'false');

  // Seed Administrator
  const adminInsert = db
    .prepare(
      `INSERT OR IGNORE INTO users (email, password_hash, full_name, role, is_active)
       VALUES (?, ?, ?, 'admin', 1)`
    )
    .run('admin@adasawards.org', hashPassword('Admin@2026'), 'Awards Program Administrator');

  const adminUser = db.prepare('SELECT id FROM users WHERE email = ?').get('admin@adasawards.org') as {
    id: number;
  };

  // Seed Industry Jury Members
  const allCategoryNames = [
    'Award 1 - Excellence in Safety Innovation',
    'Award 1 - Excellence in ADAS Sensing Technology',
    'Award 2 - Excellence in Beyond-Compliance Safety Innovation',
    'Award 3 - Excellence in Software-Defined ADAS',
    'Award 4 - Excellence in Sensor-Minimal/Sensorless ADAS',
    'Award 5 - Excellence in ADAS Localization & Cost Optimization',
  ];

  const jurySeeds = [
    {
      email: 'koustubh.tilak@adasawards.org',
      password: 'Tilak@ADAS26',
      fullName: 'Mr. Koustubh Tilak',
      organization: 'Independent Automotive Consultant',
      designation: 'Jury Chairperson · Independent Automotive Consultant',
      expertise: 'Jury Chairperson · Automotive Systems, ADAS Strategy & Safety Engineering',
      phone: '',
      categories: allCategoryNames,
    },
    {
      email: 'ujjwala.karle@adasawards.org',
      password: 'Karle@ADAS26',
      fullName: 'Mrs. Ujjwala Karle',
      organization: 'ARAI',
      designation: 'Sr. Deputy Director, Technology Group, Digital Twin Lab',
      expertise: 'Digital Twin, ADAS Validation, Homologation & Automotive Safety',
      phone: '',
      categories: allCategoryNames,
    },
    {
      email: 'madhuri.marathe@adasawards.org',
      password: 'Marathe@ADAS26',
      fullName: 'Mrs. Madhuri Marathe',
      organization: 'Independent Automotive Consultant',
      designation: 'Automotive Consultant',
      expertise: 'Automotive Electronics, Vehicle Integration & ADAS Systems',
      phone: '',
      categories: allCategoryNames,
    },
    {
      email: 'siddartha.khastgir@adasawards.org',
      password: 'Khastgir@ADAS26',
      fullName: 'Professor Siddartha Khastgir, CEng MIMechE',
      organization: 'WMG, University of Warwick, UK',
      designation: 'Head of Safe Autonomy',
      expertise: 'Safe Autonomy, Scenario-Based Verification, SOTIF & CAV Safety',
      phone: '',
      categories: allCategoryNames,
    },
    {
      email: 'ak.prakash@adasawards.org',
      password: 'Prakash@ADAS26',
      fullName: 'Dr. A. K. Prakash',
      organization: 'Independent Automotive Consultant',
      designation: 'Automotive Consultant',
      expertise: 'Automotive Engineering, Vehicle Safety & Localization',
      phone: '',
      categories: allCategoryNames,
    },
    {
      email: 'anirban.roy@adasawards.org',
      password: 'Roy@ADAS26',
      fullName: 'Dr. Anirban Roy',
      organization: 'Wadhwani School, IIT Kanpur',
      designation: 'Professor',
      expertise: 'AI, Autonomous Systems, Sensing & Intelligent Mobility Research',
      phone: '',
      categories: allCategoryNames,
    },
  ];

  // Import CSV first so categories exist
  const csvPath = path.join(DATA_DIR, 'Fillout My form results.csv');
  if (fs.existsSync(csvPath)) {
    const csvBuffer = fs.readFileSync(csvPath);
    const preview = previewCsvImport(csvBuffer, 'Fillout My form results.csv');

    // Auto-resolve any missing category using suggested block category (e.g. Row 9 KSEMAI -> Award 3)
    const resolutions: Record<string, { categoryName?: string; skip?: boolean }> = {};
    for (const r of preview.rows) {
      if (r.action === 'needs_review' && r.suggestedCategory) {
        resolutions[r.submissionId] = { categoryName: r.suggestedCategory };
      }
    }

    executeCsvImport({
      csvContent: csvBuffer,
      filename: 'Fillout My form results.csv',
      actorUserId: adminUser.id,
      actorEmail: 'admin@adasawards.org',
      actorRole: 'admin',
      resolutions,
    });
  }

  const allCategories = db.prepare('SELECT id, name FROM award_categories').all() as Array<{
    id: number;
    name: string;
  }>;

  for (const j of jurySeeds) {
    db.prepare(
      `INSERT OR IGNORE INTO users (email, password_hash, full_name, role, is_active)
       VALUES (?, ?, ?, 'jury', 1)`
    ).run(j.email, hashPassword(j.password), j.fullName);

    const u = db.prepare('SELECT id FROM users WHERE email = ?').get(j.email) as { id: number };
    db.prepare(
      `INSERT OR IGNORE INTO jury_members (user_id, organization, designation, expertise, phone)
       VALUES (?, ?, ?, ?, ?)`
    ).run(u.id, j.organization, j.designation, j.expertise, j.phone);

    const jm = db.prepare('SELECT id FROM jury_members WHERE user_id = ?').get(u.id) as { id: number };
    for (const catName of j.categories) {
      const cat = allCategories.find((c) => c.name.toLowerCase() === catName.toLowerCase());
      if (cat) {
        db.prepare(
          `INSERT OR IGNORE INTO jury_category_assignments (jury_member_id, category_id)
           VALUES (?, ?)`
        ).run(jm.id, cat.id);
      }
    }
  }

  logAudit({
    actorUserId: adminUser.id,
    actorEmail: 'admin@adasawards.org',
    actorRole: 'admin',
    action: 'DATABASE_SEEDED',
    entityType: 'system',
    entityId: 'init',
    details: { adminCreated: adminInsert.changes > 0 },
  });
}

// Allow running directly via `node server/seed.ts`
const isMain = process.argv[1] && path.resolve(process.argv[1]).endsWith('seed.ts');
if (isMain) {
  seedIfNeeded(false);
  const counts = {
    tracks: (db.prepare('SELECT COUNT(*) as c FROM award_tracks').get() as { c: number }).c,
    categories: (db.prepare('SELECT COUNT(*) as c FROM award_categories').get() as { c: number }).c,
    nominees: (db.prepare('SELECT COUNT(*) as c FROM nominees').get() as { c: number }).c,
    questions: (db.prepare('SELECT COUNT(*) as c FROM nomination_questions').get() as { c: number }).c,
    answers: (db.prepare('SELECT COUNT(*) as c FROM nomination_answers').get() as { c: number }).c,
    evidence: (db.prepare('SELECT COUNT(*) as c FROM evidence_attachments').get() as { c: number }).c,
    jury: (db.prepare('SELECT COUNT(*) as c FROM jury_members').get() as { c: number }).c,
  };
  console.log('Seed completed:', counts);
}
