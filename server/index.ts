import express from 'express';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import {
  db,
  ensureDefaultCriteriaForCategory,
  getSetting,
  logAudit,
  ROOT_DIR,
  setSetting,
  withTransaction,
} from './db.ts';
import {
  hashPassword,
  requireAdmin,
  requireAuth,
  requireJury,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from './auth.ts';
import { seedIfNeeded } from './seed.ts';
import { executeCsvImport, previewCsvImport } from './csvImporter.ts';
import { buildExportBuffer, computeConsolidatedResults, type ReportType } from './scoring.ts';

seedIfNeeded(false);

const app = express();
const PORT = Number(process.env.PORT || 3001);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// ========================
// AUTH ROUTES
// ========================
app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const user = db
    .prepare(
      `SELECT u.id, u.email, u.password_hash, u.full_name, u.role, u.is_active,
              jm.id as jury_member_id, jm.organization, jm.designation, jm.expertise
       FROM users u
       LEFT JOIN jury_members jm ON jm.user_id = u.id
       WHERE lower(u.email) = ?`
    )
    .get(email) as
    | {
        id: number;
        email: string;
        password_hash: string;
        full_name: string;
        role: 'admin' | 'jury';
        is_active: number;
        jury_member_id: number | null;
        organization: string | null;
        designation: string | null;
        expertise: string | null;
      }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (user.is_active !== 1) {
    res.status(403).json({ error: 'Account is deactivated. Please contact the Administrator.' });
    return;
  }

  const token = signSessionToken(user.id, user.role);
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 * 24 * 7,
    path: '/',
  });

  logAudit({
    actorUserId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action: 'USER_LOGIN',
    entityType: 'user',
    entityId: user.id,
  });

  res.json({
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      juryMemberId: user.jury_member_id,
      organization: user.organization,
      designation: user.designation,
      expertise: user.expertise,
    },
  });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const u = req.authUser!;
  const extra = u.juryMemberId
    ? (db
        .prepare('SELECT organization, designation, expertise, phone, bio FROM jury_members WHERE id = ?')
        .get(u.juryMemberId) as Record<string, string> | undefined)
    : undefined;

  res.json({
    user: {
      ...u,
      ...(extra ?? {}),
    },
    evaluationPeriodOpen: getSetting('evaluation_period_open', 'true') === 'true',
    portalTitle: getSetting('portal_title', 'ADAS Excellence Awards 2026'),
  });
});

// ========================
// JURY ROUTES (Strictly scoped to assigned categories & own evaluations)
// ========================
app.get('/api/jury/dashboard', requireJury, (req, res) => {
  const juryMemberId = req.authUser!.juryMemberId!;
  const evaluationPeriodOpen = getSetting('evaluation_period_open', 'true') === 'true';

  const categories = db
    .prepare(
      `SELECT c.id, c.code, c.name, t.name as track_name,
              (SELECT COUNT(*) FROM nominees n WHERE n.category_id = c.id) as total_nominees,
              (SELECT COUNT(*) FROM nominees n
               JOIN jury_evaluations je ON je.nominee_id = n.id AND je.jury_member_id = ?
               WHERE n.category_id = c.id AND je.status = 'completed') as evaluated_nominees,
              (SELECT COUNT(*) FROM nominees n
               JOIN jury_evaluations je ON je.nominee_id = n.id AND je.jury_member_id = ?
               WHERE n.category_id = c.id AND je.status = 'in_progress') as in_progress_nominees
       FROM jury_category_assignments jca
       JOIN award_categories c ON c.id = jca.category_id
       JOIN award_tracks t ON t.id = c.track_id
       WHERE jca.jury_member_id = ?
       ORDER BY t.sort_order, c.sort_order`
    )
    .all(juryMemberId, juryMemberId, juryMemberId) as Array<{
    id: number;
    code: string;
    name: string;
    track_name: string;
    total_nominees: number;
    evaluated_nominees: number;
    in_progress_nominees: number;
  }>;

  const assignedCategories = categories.map((c) => {
    const pending = c.total_nominees - c.evaluated_nominees;
    const pct = c.total_nominees > 0 ? Math.round((c.evaluated_nominees / c.total_nominees) * 100) : 0;
    return {
      id: c.id,
      code: c.code,
      name: c.name,
      trackName: c.track_name,
      totalNominees: c.total_nominees,
      evaluatedNominees: c.evaluated_nominees,
      inProgressNominees: c.in_progress_nominees,
      pendingEvaluations: pending,
      completionPercentage: pct,
    };
  });

  const totalAssignedNominees = assignedCategories.reduce((a, c) => a + c.totalNominees, 0);
  const evaluatedNominees = assignedCategories.reduce((a, c) => a + c.evaluatedNominees, 0);
  const inProgressNominees = assignedCategories.reduce((a, c) => a + c.inProgressNominees, 0);
  const pendingEvaluations = totalAssignedNominees - evaluatedNominees;
  const overallProgressPercentage =
    totalAssignedNominees > 0 ? Math.round((evaluatedNominees / totalAssignedNominees) * 100) : 0;

  res.json({
    evaluationPeriodOpen,
    summary: {
      assignedCategoriesCount: assignedCategories.length,
      totalAssignedNominees,
      evaluatedNominees,
      inProgressNominees,
      pendingEvaluations,
      overallProgressPercentage,
    },
    assignedCategories,
  });
});

app.get('/api/jury/nominees', requireJury, (req, res) => {
  const juryMemberId = req.authUser!.juryMemberId!;
  const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
  const statusFilter = String(req.query.status || '').trim();
  const search = String(req.query.search || '').trim().toLowerCase();

  // Verify category assignment if filtering by categoryId
  if (categoryId) {
    const assigned = db
      .prepare(
        'SELECT 1 FROM jury_category_assignments WHERE jury_member_id = ? AND category_id = ?'
      )
      .get(juryMemberId, categoryId);
    if (!assigned) {
      res.status(403).json({ error: 'You are not assigned to this award category.' });
      return;
    }
  }

  let sql = `
    SELECT n.id, n.submission_id, n.nomination_reference_id, n.company_name,
           n.first_name, n.last_name, n.designation, n.country, n.submitted_at,
           c.id as category_id, c.name as category_name, t.name as track_name,
           COALESCE(je.status, 'not_started') as evaluation_status,
           je.total_score, je.average_score, COALESCE(je.is_locked, 0) as is_locked,
           je.updated_at as evaluation_updated_at, je.submitted_at as evaluation_submitted_at,
           (SELECT COUNT(*) FROM evidence_attachments ea WHERE ea.nominee_id = n.id) as evidence_count
    FROM nominees n
    JOIN jury_category_assignments jca ON jca.category_id = n.category_id AND jca.jury_member_id = ?
    JOIN award_categories c ON c.id = n.category_id
    JOIN award_tracks t ON t.id = n.track_id
    LEFT JOIN jury_evaluations je ON je.nominee_id = n.id AND je.jury_member_id = ?
    WHERE 1=1
  `;
  const params: Array<string | number> = [juryMemberId, juryMemberId];

  if (categoryId) {
    sql += ' AND n.category_id = ?';
    params.push(categoryId);
  }

  sql += ' ORDER BY t.sort_order, c.sort_order, n.id';

  let rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

  if (statusFilter === 'pending') {
    rows = rows.filter((r) => r.evaluation_status !== 'completed');
  } else if (statusFilter === 'completed') {
    rows = rows.filter((r) => r.evaluation_status === 'completed');
  } else if (statusFilter === 'in_progress') {
    rows = rows.filter((r) => r.evaluation_status === 'in_progress');
  } else if (statusFilter === 'not_started') {
    rows = rows.filter((r) => r.evaluation_status === 'not_started');
  }

  if (search) {
    rows = rows.filter((r) => {
      const hay = `${r.company_name} ${r.first_name} ${r.last_name} ${r.nomination_reference_id} ${r.submission_id}`.toLowerCase();
      return hay.includes(search);
    });
  }

  res.json({
    nominees: rows.map((r) => ({
      id: r.id,
      submissionId: r.submission_id,
      nominationReferenceId: r.nomination_reference_id,
      companyName: r.company_name,
      nomineeName: `${r.first_name} ${r.last_name}`.trim(),
      designation: r.designation,
      country: r.country,
      submittedAt: r.submitted_at,
      categoryId: r.category_id,
      categoryName: r.category_name,
      trackName: r.track_name,
      evaluationStatus: r.evaluation_status,
      totalScore: r.evaluation_status === 'completed' ? r.total_score : null,
      averageScore: r.evaluation_status === 'completed' ? r.average_score : null,
      isLocked: r.is_locked === 1,
      evidenceCount: r.evidence_count,
      evaluationUpdatedAt: r.evaluation_updated_at,
      evaluationSubmittedAt: r.evaluation_submitted_at,
    })),
  });
});

app.get('/api/jury/nominees/:nomineeId', requireJury, (req, res) => {
  const juryMemberId = req.authUser!.juryMemberId!;
  const nomineeId = Number(req.params.nomineeId);

  const nominee = db
    .prepare(
      `SELECT n.id, n.submission_id, n.nomination_reference_id, n.track_id, n.category_id,
              n.company_name, n.first_name, n.last_name, n.email, n.designation, n.country, n.submitted_at,
              t.name as track_name, c.name as category_name
       FROM nominees n
       JOIN award_tracks t ON t.id = n.track_id
       JOIN award_categories c ON c.id = n.category_id
       WHERE n.id = ?`
    )
    .get(nomineeId) as Record<string, unknown> | undefined;

  if (!nominee) {
    res.status(404).json({ error: 'Nominee not found.' });
    return;
  }

  // Row-level security check: Jury must be assigned to this nominee's category
  const assignment = db
    .prepare(
      'SELECT 1 FROM jury_category_assignments WHERE jury_member_id = ? AND category_id = ?'
    )
    .get(juryMemberId, nominee.category_id as number);

  if (!assignment) {
    res.status(403).json({ error: 'Access denied: nominee belongs to an unassigned category.' });
    return;
  }

  // Questions & answers strictly for this nominee's award category
  const questionsAndAnswers = db
    .prepare(
      `SELECT q.id as question_id, q.question_code, q.question_title, q.question_prompt,
              q.evidence_guidance, q.sort_order, a.answer_text
       FROM nomination_questions q
       LEFT JOIN nomination_answers a ON a.question_id = q.id AND a.nominee_id = ?
       WHERE q.category_id = ?
       ORDER BY q.sort_order`
    )
    .all(nomineeId, nominee.category_id as number) as Array<{
    question_id: number;
    question_code: string;
    question_title: string;
    question_prompt: string;
    evidence_guidance: string;
    sort_order: number;
    answer_text: string | null;
  }>;

  const evidenceAttachments = db
    .prepare(
      `SELECT id, label, file_name, file_url, file_type, sort_order
       FROM evidence_attachments
       WHERE nominee_id = ?
       ORDER BY sort_order`
    )
    .all(nomineeId) as Array<{
    id: number;
    label: string;
    file_name: string;
    file_url: string;
    file_type: string;
    sort_order: number;
  }>;

  const declarations = db
    .prepare(
      `SELECT id, declaration_text, accepted, sort_order
       FROM nomination_declarations
       WHERE nominee_id = ?
       ORDER BY sort_order`
    )
    .all(nomineeId) as Array<{
    id: number;
    declaration_text: string;
    accepted: number;
    sort_order: number;
  }>;

  const criteria = db
    .prepare(
      `SELECT criterion_number, name, description, max_score
       FROM evaluation_criteria
       WHERE category_id = ?
       ORDER BY criterion_number`
    )
    .all(nominee.category_id as number) as Array<{
    criterion_number: number;
    name: string;
    description: string;
    max_score: number;
  }>;

  // Fetch ONLY this jury member's own evaluation
  const evaluation = db
    .prepare(
      `SELECT id, status, total_score, average_score, overall_comment, is_locked, reopened_by_admin, submitted_at, updated_at
       FROM jury_evaluations
       WHERE nominee_id = ? AND jury_member_id = ?`
    )
    .get(nomineeId, juryMemberId) as
    | {
        id: number;
        status: 'not_started' | 'in_progress' | 'completed';
        total_score: number | null;
        average_score: number | null;
        overall_comment: string;
        is_locked: number;
        reopened_by_admin: number;
        submitted_at: string | null;
        updated_at: string;
      }
    | undefined;

  const savedScores = evaluation
    ? (db
        .prepare(
          'SELECT question_id, score, comment FROM jury_evaluation_scores WHERE evaluation_id = ?'
        )
        .all(evaluation.id) as Array<{
        question_id: number;
        score: number | null;
        comment: string;
      }>)
    : [];

  // Category-scoped navigation (never moves automatically to another category)
  const categoryNominees = db
    .prepare(
      `SELECT n.id, COALESCE(je.status, 'not_started') as status
       FROM nominees n
       LEFT JOIN jury_evaluations je ON je.nominee_id = n.id AND je.jury_member_id = ?
       WHERE n.category_id = ?
       ORDER BY n.id`
    )
    .all(juryMemberId, nominee.category_id as number) as Array<{ id: number; status: string }>;

  const curIdx = categoryNominees.findIndex((x) => x.id === nomineeId);
  const prevNomineeId = curIdx > 0 ? categoryNominees[curIdx - 1].id : null;
  const nextNomineeId =
    curIdx >= 0 && curIdx < categoryNominees.length - 1 ? categoryNominees[curIdx + 1].id : null;

  // Next pending nominee within the same category (preferring after current index, then wrapping within category)
  const afterPending = categoryNominees.slice(curIdx + 1).find((x) => x.status !== 'completed');
  const beforePending = categoryNominees.slice(0, curIdx).find((x) => x.status !== 'completed');
  const nextPendingNomineeId = afterPending?.id ?? beforePending?.id ?? null;

  res.json({
    evaluationPeriodOpen: getSetting('evaluation_period_open', 'true') === 'true',
    nominee: {
      id: nominee.id,
      submissionId: nominee.submission_id,
      nominationReferenceId: nominee.nomination_reference_id,
      trackName: nominee.track_name,
      categoryId: nominee.category_id,
      categoryName: nominee.category_name,
      companyName: nominee.company_name,
      nomineeName: `${nominee.first_name} ${nominee.last_name}`.trim(),
      designation: nominee.designation,
      companyEmail: nominee.email,
      country: nominee.country,
      submittedAt: nominee.submitted_at,
    },
    questionsAndAnswers: questionsAndAnswers.map((qa) => ({
      questionId: qa.question_id,
      questionCode: qa.question_code,
      questionTitle: qa.question_title,
      questionPrompt: qa.question_prompt,
      evidenceGuidance: qa.evidence_guidance,
      answerText: qa.answer_text ?? '',
    })),
    evidenceAttachments: evidenceAttachments.map((ev) => ({
      id: ev.id,
      label: ev.label,
      fileName: ev.file_name,
      fileUrl: ev.file_url,
      fileType: ev.file_type,
    })),
    declarations: declarations.map((d) => ({
      id: d.id,
      declarationText: d.declaration_text,
      accepted: d.accepted === 1,
    })),
    criteria: criteria.map((c) => ({
      criterionNumber: c.criterion_number,
      name: c.name,
      description: c.description,
      maxScore: c.max_score,
    })),
    evaluation: {
      status: evaluation?.status ?? 'not_started',
      totalScore: evaluation?.status === 'completed' ? evaluation.total_score : null,
      averageScore: evaluation?.status === 'completed' ? evaluation.average_score : null,
      overallComment: evaluation?.overall_comment ?? '',
      isLocked: evaluation ? evaluation.is_locked === 1 : false,
      reopenedByAdmin: evaluation ? evaluation.reopened_by_admin === 1 : false,
      submittedAt: evaluation?.submitted_at ?? null,
      updatedAt: evaluation?.updated_at ?? null,
      scores: questionsAndAnswers.map((qa) => {
        const s = savedScores.find((x) => x.question_id === qa.question_id);
        return {
          questionId: qa.question_id,
          questionCode: qa.question_code,
          questionTitle: qa.question_title,
          score: s?.score ?? null,
          comment: s?.comment ?? '',
        };
      }),
    },
    categoryNavigation: {
      currentPosition: curIdx + 1,
      totalInCategory: categoryNominees.length,
      prevNomineeId,
      nextNomineeId,
      nextPendingNomineeId,
    },
  });
});

app.put('/api/jury/evaluations/:nomineeId', requireJury, (req, res) => {
  const juryMemberId = req.authUser!.juryMemberId!;
  const nomineeId = Number(req.params.nomineeId);
  const action = req.body?.action === 'submit' ? 'submit' : 'save';
  const overallComment = String(req.body?.overallComment ?? '');
  const scoresInput = Array.isArray(req.body?.scores) ? req.body.scores : [];

  if (getSetting('evaluation_period_open', 'true') !== 'true') {
    res.status(403).json({ error: 'The evaluation period has been closed by the Administrator.' });
    return;
  }

  const nominee = db
    .prepare('SELECT id, category_id FROM nominees WHERE id = ?')
    .get(nomineeId) as { id: number; category_id: number } | undefined;

  if (!nominee) {
    res.status(404).json({ error: 'Nominee not found.' });
    return;
  }

  const assigned = db
    .prepare(
      'SELECT 1 FROM jury_category_assignments WHERE jury_member_id = ? AND category_id = ?'
    )
    .get(juryMemberId, nominee.category_id);
  if (!assigned) {
    res.status(403).json({ error: 'Access denied: nominee is not in your assigned categories.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, is_locked FROM jury_evaluations WHERE nominee_id = ? AND jury_member_id = ?')
    .get(nomineeId, juryMemberId) as { id: number; is_locked: number } | undefined;

  if (existing && existing.is_locked === 1) {
    res.status(403).json({
      error: 'This evaluation has already been submitted and locked. Contact the Administrator to reopen it.',
    });
    return;
  }

  const categoryQuestions = db
    .prepare(
      'SELECT id, question_code, question_title FROM nomination_questions WHERE category_id = ? ORDER BY sort_order'
    )
    .all(nominee.category_id) as Array<{ id: number; question_code: string; question_title: string }>;

  let normalizedScores: Array<{
    questionId: number;
    questionCode: string;
    questionTitle: string;
    score: number | null;
    comment: string;
  }> = [];

  try {
    normalizedScores = categoryQuestions.map((q) => {
      const found = scoresInput.find((x: { questionId?: number }) => Number(x.questionId) === q.id);
      const rawScore = found?.score;
      let validScore: number | null = null;
      if (rawScore !== null && rawScore !== undefined && rawScore !== '') {
        const parsed = Number(rawScore);
        if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5) {
          throw new Error(`Invalid score for Question ${q.question_title}. Must be an integer from 1 to 5.`);
        }
        validScore = parsed;
      }
      return {
        questionId: q.id,
        questionCode: q.question_code,
        questionTitle: q.question_title,
        score: validScore,
        comment: String(found?.comment ?? ''),
      };
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid score input.' });
    return;
  }

  if (action === 'submit') {
    const missing = normalizedScores.filter((s) => s.score === null).map((s) => s.questionCode);
    if (missing.length > 0) {
      res.status(400).json({
        error: `All ${categoryQuestions.length} question ratings (1–5) are required before submitting. Missing: Question ${missing.join(', ')}.`,
      });
      return;
    }
  }

  const ratedCount = normalizedScores.filter((s) => s.score !== null).length;
  const hasAnyContent =
    ratedCount > 0 ||
    overallComment.trim().length > 0 ||
    normalizedScores.some((s) => s.comment.trim().length > 0);

  const status: 'not_started' | 'in_progress' | 'completed' =
    action === 'submit' ? 'completed' : hasAnyContent ? 'in_progress' : 'not_started';

  // Final score = average across all category questions (calculated only when all ratings are submitted)
  const totalScore =
    action === 'submit' ? normalizedScores.reduce((acc, s) => acc + (s.score ?? 0), 0) : null;
  const averageScore =
    totalScore !== null && categoryQuestions.length > 0
      ? Number((totalScore / categoryQuestions.length).toFixed(2))
      : null;
  const isLocked = action === 'submit' ? 1 : 0;

  const evalId = withTransaction(() => {
    let id: number;
    if (existing) {
      id = existing.id;
      db.prepare(
        `UPDATE jury_evaluations SET
           status = ?, total_score = ?, average_score = ?, overall_comment = ?,
           is_locked = ?, reopened_by_admin = CASE WHEN ? = 1 THEN 0 ELSE reopened_by_admin END,
           submitted_at = CASE WHEN ? = 1 THEN datetime('now') ELSE submitted_at END,
           updated_at = datetime('now')
         WHERE id = ?`
      ).run(status, totalScore, averageScore, overallComment, isLocked, isLocked, isLocked, id);
    } else {
      const ins = db
        .prepare(
          `INSERT INTO jury_evaluations (
             nominee_id, jury_member_id, status, total_score, average_score, overall_comment,
             is_locked, submitted_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END, datetime('now'))`
        )
        .run(nomineeId, juryMemberId, status, totalScore, averageScore, overallComment, isLocked, isLocked);
      id = Number(ins.lastInsertRowid);
    }

    const upsertScore = db.prepare(
      `INSERT INTO jury_evaluation_scores (evaluation_id, question_id, score, comment)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(evaluation_id, question_id) DO UPDATE SET
         score = excluded.score,
         comment = excluded.comment`
    );
    for (const s of normalizedScores) {
      upsertScore.run(id, s.questionId, s.score, s.comment);
    }

    if (overallComment.trim().length > 0) {
      db.prepare(
        `INSERT INTO evaluation_comments (evaluation_id, author_user_id, comment_text, comment_type)
         VALUES (?, ?, ?, 'overall')`
      ).run(id, req.authUser!.id, overallComment.trim());
    }

    logAudit({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: action === 'submit' ? 'EVALUATION_SUBMITTED' : 'EVALUATION_SAVED',
      entityType: 'jury_evaluation',
      entityId: id,
      details: { nomineeId, status, averageScore, totalScore },
    });

    return id;
  });

  res.json({
    ok: true,
    evaluationId: evalId,
    status,
    totalScore,
    averageScore,
    isLocked: isLocked === 1,
  });
});

app.put('/api/jury/profile', requireJury, (req, res) => {
  const userId = req.authUser!.id;
  const juryMemberId = req.authUser!.juryMemberId!;
  const fullName = String(req.body?.fullName || '').trim();
  const organization = String(req.body?.organization || '').trim();
  const designation = String(req.body?.designation || '').trim();
  const expertise = String(req.body?.expertise || '').trim();
  const bio = String(req.body?.bio || '').trim();
  const newPassword = String(req.body?.newPassword || '');

  if (fullName) {
    db.prepare(`UPDATE users SET full_name = ?, updated_at = datetime('now') WHERE id = ?`).run(
      fullName,
      userId
    );
  }
  if (newPassword) {
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
      hashPassword(newPassword),
      userId
    );
  }
  db.prepare(
    `UPDATE jury_members SET organization = ?, designation = ?, expertise = ?, bio = ? WHERE id = ?`
  ).run(organization, designation, expertise, bio, juryMemberId);

  res.json({ ok: true });
});

// ========================
// ADMIN ROUTES
// ========================
app.get('/api/admin/dashboard', requireAdmin, (req, res) => {
  const consolidated = computeConsolidatedResults();

  const totalNominations = (db.prepare('SELECT COUNT(*) as c FROM nominees').get() as { c: number }).c;
  const totalCategories = (
    db.prepare('SELECT COUNT(*) as c FROM award_categories').get() as { c: number }
  ).c;
  const totalJuryMembers = (
    db.prepare('SELECT COUNT(*) as c FROM jury_members').get() as { c: number }
  ).c;

  let totalExpected = 0;
  let totalCompleted = 0;

  const categoryOverview = consolidated.map((cat) => {
    totalExpected += cat.expectedEvaluationsCount;
    totalCompleted += cat.completedEvaluationsCount;
    const pendingEvals = cat.expectedEvaluationsCount - cat.completedEvaluationsCount;
    const evaluatedNominees = cat.nominees.filter((n) => n.completedEvaluationsCount > 0).length;
    const completionPct =
      cat.expectedEvaluationsCount > 0
        ? Math.round((cat.completedEvaluationsCount / cat.expectedEvaluationsCount) * 100)
        : 0;
    return {
      categoryId: cat.categoryId,
      categoryName: cat.categoryName,
      trackName: cat.trackName,
      totalNominees: cat.nomineeCount,
      assignedJuryCount: cat.assignedJuryCount,
      evaluatedNominees,
      completedEvaluations: cat.completedEvaluationsCount,
      pendingEvaluations: pendingEvals,
      expectedEvaluations: cat.expectedEvaluationsCount,
      completionPercentage: completionPct,
    };
  });

  const evaluationsPending = totalExpected - totalCompleted;
  const overallCompletionPercentage =
    totalExpected > 0 ? Math.round((totalCompleted / totalExpected) * 100) : 0;

  const nomineesRaw = db
    .prepare(
      `SELECT n.id, n.submission_id, n.nomination_reference_id, n.company_name,
              n.first_name, n.last_name, n.designation, n.country, n.submitted_at,
              t.name as track_name, c.id as category_id, c.name as category_name
       FROM nominees n
       JOIN award_tracks t ON t.id = n.track_id
       JOIN award_categories c ON c.id = n.category_id
       ORDER BY t.sort_order, c.sort_order, n.id`
    )
    .all() as Array<Record<string, unknown>>;

  const nomineeOverview = nomineesRaw.map((n) => {
    const cat = consolidated.find((c) => c.categoryId === n.category_id);
    const nomRes = cat?.nominees.find((nr) => nr.nomineeId === n.id);
    const assigned = nomRes?.assignedJuryCount ?? 0;
    const completed = nomRes?.completedEvaluationsCount ?? 0;
    const inProgress = nomRes?.juryEvaluations.filter((j) => j.status === 'in_progress').length ?? 0;

    let evaluationStatus: 'Completed' | 'In Progress' | 'Pending' | 'Unassigned' = 'Pending';
    if (assigned === 0) evaluationStatus = 'Unassigned';
    else if (completed === assigned) evaluationStatus = 'Completed';
    else if (completed > 0 || inProgress > 0) evaluationStatus = 'In Progress';

    return {
      id: n.id,
      submissionId: n.submission_id,
      nominationReferenceId: n.nomination_reference_id,
      companyName: n.company_name,
      nomineeName: `${n.first_name} ${n.last_name}`.trim(),
      designation: n.designation,
      trackName: n.track_name,
      categoryId: n.category_id,
      categoryName: n.category_name,
      country: n.country,
      submissionDate: n.submitted_at,
      assignedJuryCount: assigned,
      completedEvaluationsCount: completed,
      evaluationStatus,
    };
  });

  res.json({
    evaluationPeriodOpen: getSetting('evaluation_period_open', 'true') === 'true',
    summary: {
      totalNominations,
      totalCategories,
      totalJuryMembers,
      evaluationsCompleted: totalCompleted,
      evaluationsPending,
      totalExpectedEvaluations: totalExpected,
      overallCompletionPercentage,
    },
    categoryOverview,
    nomineeOverview,
  });
});

app.get('/api/admin/categories', requireAdmin, (_req, res) => {
  const categories = db
    .prepare(
      `SELECT c.id, c.code, c.name, c.block_key, t.id as track_id, t.name as track_name,
              (SELECT COUNT(*) FROM nominees n WHERE n.category_id = c.id) as nominee_count,
              (SELECT COUNT(*) FROM jury_category_assignments jca
               JOIN jury_members jm ON jm.id = jca.jury_member_id
               JOIN users u ON u.id = jm.user_id
               WHERE jca.category_id = c.id AND u.is_active = 1) as jury_count
       FROM award_categories c
       JOIN award_tracks t ON t.id = c.track_id
       ORDER BY t.sort_order, c.sort_order`
    )
    .all() as Array<Record<string, unknown>>;

  const enriched = categories.map((cat) => {
    const criteria = db
      .prepare(
        `SELECT criterion_number, name, description, max_score
         FROM evaluation_criteria
         WHERE category_id = ?
         ORDER BY criterion_number`
      )
      .all(cat.id as number) as Array<{
      criterion_number: number;
      name: string;
      description: string;
      max_score: number;
    }>;

    const questions = db
      .prepare(
        `SELECT id, question_code, question_title, question_prompt, evidence_guidance
         FROM nomination_questions
         WHERE category_id = ?
         ORDER BY sort_order`
      )
      .all(cat.id as number);

    return {
      id: cat.id,
      code: cat.code,
      name: cat.name,
      trackId: cat.track_id,
      trackName: cat.track_name,
      nomineeCount: cat.nominee_count,
      juryCount: cat.jury_count,
      criteria: criteria.map((cr) => ({
        criterionNumber: cr.criterion_number,
        name: cr.name,
        description: cr.description,
        maxScore: cr.max_score,
      })),
      questions,
    };
  });

  res.json({ categories: enriched });
});

app.put('/api/admin/categories/:id/criteria', requireAdmin, (req, res) => {
  const categoryId = Number(req.params.id);
  const criteriaInput = Array.isArray(req.body?.criteria) ? req.body.criteria : [];

  const cat = db.prepare('SELECT id FROM award_categories WHERE id = ?').get(categoryId);
  if (!cat) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }

  ensureDefaultCriteriaForCategory(categoryId);

  withTransaction(() => {
    const stmt = db.prepare(
      `UPDATE evaluation_criteria
       SET name = ?, description = ?, updated_at = datetime('now')
       WHERE category_id = ? AND criterion_number = ?`
    );
    for (let i = 1; i <= 6; i++) {
      const item = criteriaInput.find((x: { criterionNumber?: number }) => Number(x.criterionNumber) === i);
      const name = String(item?.name || '').trim() || `Criterion ${i}`;
      const description = String(item?.description || '').trim();
      stmt.run(name, description, categoryId, i);
    }

    logAudit({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'CRITERIA_UPDATED',
      entityType: 'award_category',
      entityId: categoryId,
    });
  });

  res.json({ ok: true });
});

app.get('/api/admin/nominees/:id', requireAdmin, (req, res) => {
  const nomineeId = Number(req.params.id);
  const nominee = db
    .prepare(
      `SELECT n.*, t.name as track_name, c.name as category_name
       FROM nominees n
       JOIN award_tracks t ON t.id = n.track_id
       JOIN award_categories c ON c.id = n.category_id
       WHERE n.id = ?`
    )
    .get(nomineeId) as Record<string, unknown> | undefined;

  if (!nominee) {
    res.status(404).json({ error: 'Nominee not found.' });
    return;
  }

  const questionsAndAnswers = db
    .prepare(
      `SELECT q.id as question_id, q.question_code, q.question_title, q.question_prompt,
              q.evidence_guidance, a.answer_text
       FROM nomination_questions q
       LEFT JOIN nomination_answers a ON a.question_id = q.id AND a.nominee_id = ?
       WHERE q.category_id = ?
       ORDER BY q.sort_order`
    )
    .all(nomineeId, nominee.category_id as number);

  const evidenceAttachments = db
    .prepare('SELECT id, label, file_name, file_url, file_type FROM evidence_attachments WHERE nominee_id = ? ORDER BY sort_order')
    .all(nomineeId);

  const declarations = db
    .prepare('SELECT id, declaration_text, accepted FROM nomination_declarations WHERE nominee_id = ? ORDER BY sort_order')
    .all(nomineeId) as Array<{ id: number; declaration_text: string; accepted: number }>;

  res.json({
    nominee: {
      id: nominee.id,
      submissionId: nominee.submission_id,
      nominationReferenceId: nominee.nomination_reference_id,
      trackName: nominee.track_name,
      categoryId: nominee.category_id,
      categoryName: nominee.category_name,
      companyName: nominee.company_name,
      nomineeName: `${nominee.first_name} ${nominee.last_name}`.trim(),
      designation: nominee.designation,
      email: nominee.email,
      contactNumber: nominee.contact_number,
      country: nominee.country,
      submittedAt: nominee.submitted_at,
      lastUpdatedAt: nominee.last_updated_at,
      filloutUrl: nominee.fillout_url,
    },
    questionsAndAnswers: (questionsAndAnswers as Array<Record<string, unknown>>).map((qa) => ({
      questionId: qa.question_id,
      questionCode: qa.question_code,
      questionTitle: qa.question_title,
      questionPrompt: qa.question_prompt,
      evidenceGuidance: qa.evidence_guidance,
      answerText: qa.answer_text ?? '',
    })),
    evidenceAttachments: (evidenceAttachments as Array<Record<string, unknown>>).map((ev) => ({
      id: ev.id,
      label: ev.label,
      fileName: ev.file_name,
      fileUrl: ev.file_url,
      fileType: ev.file_type,
    })),
    declarations: declarations.map((d) => ({
      id: d.id,
      declarationText: d.declaration_text,
      accepted: d.accepted === 1,
    })),
  });
});

app.get('/api/admin/jury', requireAdmin, (_req, res) => {
  const juryRows = db
    .prepare(
      `SELECT jm.id as jury_member_id, u.id as user_id, u.email, u.full_name, u.is_active,
              jm.organization, jm.designation, jm.expertise, jm.phone, jm.created_at
       FROM jury_members jm
       JOIN users u ON u.id = jm.user_id
       ORDER BY u.full_name`
    )
    .all() as Array<Record<string, unknown>>;

  const juryMembers = juryRows.map((j) => {
    const assignedCategories = db
      .prepare(
        `SELECT c.id, c.name, t.name as track_name,
                (SELECT COUNT(*) FROM nominees n WHERE n.category_id = c.id) as nominee_count
         FROM jury_category_assignments jca
         JOIN award_categories c ON c.id = jca.category_id
         JOIN award_tracks t ON t.id = c.track_id
         WHERE jca.jury_member_id = ?
         ORDER BY t.sort_order, c.sort_order`
      )
      .all(j.jury_member_id as number) as Array<{
      id: number;
      name: string;
      track_name: string;
      nominee_count: number;
    }>;

    const totalAssignedNominees = assignedCategories.reduce((acc, c) => acc + c.nominee_count, 0);
    const completedCount = (
      db
        .prepare(
          `SELECT COUNT(*) as c FROM jury_evaluations je
           JOIN nominees n ON n.id = je.nominee_id
           JOIN jury_category_assignments jca ON jca.category_id = n.category_id AND jca.jury_member_id = je.jury_member_id
           WHERE je.jury_member_id = ? AND je.status = 'completed'`
        )
        .get(j.jury_member_id as number) as { c: number }
    ).c;

    return {
      juryMemberId: j.jury_member_id,
      userId: j.user_id,
      email: j.email,
      fullName: j.full_name,
      isActive: j.is_active === 1,
      organization: j.organization,
      designation: j.designation,
      expertise: j.expertise,
      phone: j.phone,
      assignedCategoryIds: assignedCategories.map((c) => c.id),
      assignedCategories: assignedCategories.map((c) => ({
        id: c.id,
        name: c.name,
        trackName: c.track_name,
        nomineeCount: c.nominee_count,
      })),
      totalAssignedNominees,
      completedEvaluations: completedCount,
      pendingEvaluations: Math.max(0, totalAssignedNominees - completedCount),
    };
  });

  res.json({ juryMembers });
});

app.post('/api/admin/jury', requireAdmin, (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const fullName = String(req.body?.fullName || '').trim();
  const password = String(req.body?.password || '').trim() || 'Jury@2026';
  const organization = String(req.body?.organization || '').trim();
  const designation = String(req.body?.designation || '').trim();
  const expertise = String(req.body?.expertise || '').trim();
  const phone = String(req.body?.phone || '').trim();
  const categoryIds: number[] = Array.isArray(req.body?.categoryIds)
    ? req.body.categoryIds.map(Number).filter(Boolean)
    : [];

  if (!email || !fullName) {
    res.status(400).json({ error: 'Full name and email are required.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'A user with this email already exists.' });
    return;
  }

  const juryMemberId = withTransaction(() => {
    const uRes = db
      .prepare(
        `INSERT INTO users (email, password_hash, full_name, role, is_active)
         VALUES (?, ?, ?, 'jury', 1)`
      )
      .run(email, hashPassword(password), fullName);
    const userId = Number(uRes.lastInsertRowid);

    const jmRes = db
      .prepare(
        `INSERT INTO jury_members (user_id, organization, designation, expertise, phone)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(userId, organization, designation, expertise, phone);
    const jmId = Number(jmRes.lastInsertRowid);

    const assignStmt = db.prepare(
      'INSERT OR IGNORE INTO jury_category_assignments (jury_member_id, category_id) VALUES (?, ?)'
    );
    for (const cid of categoryIds) {
      assignStmt.run(jmId, cid);
    }

    logAudit({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'JURY_CREATED',
      entityType: 'jury_member',
      entityId: jmId,
      details: { email, fullName, categoryIds },
    });

    return jmId;
  });

  res.status(201).json({ ok: true, juryMemberId });
});

app.put('/api/admin/jury/:juryMemberId', requireAdmin, (req, res) => {
  const juryMemberId = Number(req.params.juryMemberId);
  const jm = db
    .prepare('SELECT id, user_id FROM jury_members WHERE id = ?')
    .get(juryMemberId) as { id: number; user_id: number } | undefined;

  if (!jm) {
    res.status(404).json({ error: 'Jury member not found.' });
    return;
  }

  const fullName = req.body?.fullName !== undefined ? String(req.body.fullName).trim() : null;
  const email = req.body?.email !== undefined ? String(req.body.email).trim().toLowerCase() : null;
  const isActive = req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : null;
  const organization = req.body?.organization !== undefined ? String(req.body.organization).trim() : null;
  const designation = req.body?.designation !== undefined ? String(req.body.designation).trim() : null;
  const expertise = req.body?.expertise !== undefined ? String(req.body.expertise).trim() : null;
  const phone = req.body?.phone !== undefined ? String(req.body.phone).trim() : null;
  const password = req.body?.password ? String(req.body.password) : null;
  const categoryIds: number[] | null = Array.isArray(req.body?.categoryIds)
    ? req.body.categoryIds.map(Number).filter(Boolean)
    : null;

  withTransaction(() => {
    if (fullName !== null) {
      db.prepare(`UPDATE users SET full_name = ?, updated_at = datetime('now') WHERE id = ?`).run(
        fullName,
        jm.user_id
      );
    }
    if (email !== null) {
      db.prepare(`UPDATE users SET email = ?, updated_at = datetime('now') WHERE id = ?`).run(
        email,
        jm.user_id
      );
    }
    if (isActive !== null) {
      db.prepare(`UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?`).run(
        isActive,
        jm.user_id
      );
    }
    if (password) {
      db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
        hashPassword(password),
        jm.user_id
      );
    }
    if (organization !== null || designation !== null || expertise !== null || phone !== null) {
      const cur = db
        .prepare('SELECT organization, designation, expertise, phone FROM jury_members WHERE id = ?')
        .get(juryMemberId) as Record<string, string>;
      db.prepare(
        'UPDATE jury_members SET organization = ?, designation = ?, expertise = ?, phone = ? WHERE id = ?'
      ).run(
        organization ?? cur.organization,
        designation ?? cur.designation,
        expertise ?? cur.expertise,
        phone ?? cur.phone,
        juryMemberId
      );
    }
    if (categoryIds !== null) {
      db.prepare('DELETE FROM jury_category_assignments WHERE jury_member_id = ?').run(juryMemberId);
      const stmt = db.prepare(
        'INSERT OR IGNORE INTO jury_category_assignments (jury_member_id, category_id) VALUES (?, ?)'
      );
      for (const cid of categoryIds) {
        stmt.run(juryMemberId, cid);
      }
    }

    logAudit({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'JURY_UPDATED',
      entityType: 'jury_member',
      entityId: juryMemberId,
      details: { isActive, categoryIds },
    });
  });

  res.json({ ok: true });
});

app.get('/api/admin/results', requireAdmin, (_req, res) => {
  const categories = computeConsolidatedResults();
  res.json({
    evaluationPeriodOpen: getSetting('evaluation_period_open', 'true') === 'true',
    categories,
  });
});

app.get('/api/admin/evaluations', requireAdmin, (_req, res) => {
  const consolidated = computeConsolidatedResults();
  const rows: Array<Record<string, unknown>> = [];

  for (const cat of consolidated) {
    for (const nom of cat.nominees) {
      for (const je of nom.juryEvaluations) {
        rows.push({
          evaluationId: je.evaluationId,
          nomineeId: nom.nomineeId,
          nominationReferenceId: nom.nominationReferenceId,
          submissionId: nom.submissionId,
          companyName: nom.companyName,
          nomineeName: nom.nomineeName,
          categoryId: cat.categoryId,
          categoryName: cat.categoryName,
          trackName: cat.trackName,
          juryMemberId: je.juryMemberId,
          juryName: je.juryName,
          juryEmail: je.juryEmail,
          status: je.status,
          totalScore: je.totalScore,
          averageScore: je.averageScore,
          overallComment: je.overallComment,
          isLocked: je.isLocked,
          submittedAt: je.submittedAt,
          questionScores: je.questionScores,
        });
      }
    }
  }

  res.json({ evaluations: rows });
});

app.post('/api/admin/evaluations/:evaluationId/reopen', requireAdmin, (req, res) => {
  const evaluationId = Number(req.params.evaluationId);
  const existing = db.prepare('SELECT id, nominee_id, jury_member_id FROM jury_evaluations WHERE id = ?').get(evaluationId);
  if (!existing) {
    res.status(404).json({ error: 'Evaluation not found.' });
    return;
  }

  db.prepare(
    `UPDATE jury_evaluations
     SET is_locked = 0, reopened_by_admin = 1, status = 'in_progress',
         total_score = NULL, average_score = NULL, updated_at = datetime('now')
     WHERE id = ?`
  ).run(evaluationId);

  logAudit({
    actorUserId: req.authUser!.id,
    actorEmail: req.authUser!.email,
    actorRole: req.authUser!.role,
    action: 'EVALUATION_REOPENED',
    entityType: 'jury_evaluation',
    entityId: evaluationId,
  });

  res.json({ ok: true });
});

// ========================
// CSV IMPORT & VALIDATION ROUTES (Admin Only)
// ========================
app.post('/api/admin/import/preview', requireAdmin, upload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Please upload a CSV file.' });
    return;
  }
  let resolutions = {};
  if (req.body?.resolutions) {
    try {
      resolutions = JSON.parse(String(req.body.resolutions));
    } catch {
      res.status(400).json({ error: 'Invalid resolutions JSON.' });
      return;
    }
  }

  try {
    const preview = previewCsvImport(req.file.buffer, req.file.originalname, resolutions);
    res.json(preview);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to parse CSV.' });
  }
});

app.post('/api/admin/import/confirm', requireAdmin, upload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Please upload a CSV file.' });
    return;
  }
  let resolutions = {};
  if (req.body?.resolutions) {
    try {
      resolutions = JSON.parse(String(req.body.resolutions));
    } catch {
      res.status(400).json({ error: 'Invalid resolutions JSON.' });
      return;
    }
  }

  try {
    const result = executeCsvImport({
      csvContent: req.file.buffer,
      filename: req.file.originalname,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      resolutions,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Import failed.' });
  }
});

app.get('/api/admin/import/batches', requireAdmin, (_req, res) => {
  const batches = db
    .prepare(
      `SELECT b.*, u.email as imported_by_email
       FROM import_batches b
       LEFT JOIN users u ON u.id = b.imported_by_user_id
       ORDER BY b.id DESC
       LIMIT 25`
    )
    .all();
  res.json({ batches });
});

// ========================
// REPORTS & EXPORTS (Admin Only)
// ========================
app.get('/api/admin/exports/:reportType', requireAdmin, (req, res) => {
  const reportType = String(req.params.reportType) as ReportType;
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  const allowed: ReportType[] = [
    'complete-nominees',
    'category-nominations',
    'individual-evaluations',
    'consolidated-scoring',
    'category-rankings',
    'pending-evaluations',
  ];

  if (!allowed.includes(reportType)) {
    res.status(400).json({ error: 'Unsupported report type.' });
    return;
  }

  const result = buildExportBuffer(reportType, format);

  logAudit({
    actorUserId: req.authUser!.id,
    actorEmail: req.authUser!.email,
    actorRole: req.authUser!.role,
    action: 'REPORT_EXPORTED',
    entityType: 'export',
    entityId: reportType,
    details: { format, filename: result.filename },
  });

  res.setHeader('Content-Type', result.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
  res.send(result.buffer);
});

// ========================
// SETTINGS & AUDIT TRAIL (Admin Only)
// ========================
app.get('/api/admin/settings', requireAdmin, (_req, res) => {
  const auditLogs = db
    .prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100')
    .all() as Array<Record<string, unknown>>;

  res.json({
    settings: {
      evaluationPeriodOpen: getSetting('evaluation_period_open', 'true') === 'true',
      portalTitle: getSetting('portal_title', 'ADAS Excellence Awards 2026'),
    },
    auditLogs: auditLogs.map((l) => ({
      id: l.id,
      actorEmail: l.actor_email,
      actorRole: l.actor_role,
      action: l.action,
      entityType: l.entity_type,
      entityId: l.entity_id,
      details: l.details_json,
      createdAt: l.created_at,
    })),
  });
});

app.put('/api/admin/settings', requireAdmin, (req, res) => {
  if (req.body?.evaluationPeriodOpen !== undefined) {
    const val = req.body.evaluationPeriodOpen ? 'true' : 'false';
    setSetting('evaluation_period_open', val);
    logAudit({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: val === 'true' ? 'EVALUATION_PERIOD_OPENED' : 'EVALUATION_PERIOD_CLOSED',
      entityType: 'settings',
      entityId: 'evaluation_period_open',
    });
  }
  if (req.body?.portalTitle !== undefined) {
    setSetting('portal_title', String(req.body.portalTitle).trim() || 'ADAS Excellence Awards 2026');
  }
  res.json({
    ok: true,
    settings: {
      evaluationPeriodOpen: getSetting('evaluation_period_open', 'true') === 'true',
      portalTitle: getSetting('portal_title', 'ADAS Excellence Awards 2026'),
    },
  });
});

// Serve built frontend in production (when running standalone Node server)
if (!process.env.VERCEL) {
  const distDir = path.join(ROOT_DIR, 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, () => {
    console.log(`ADAS Excellence Awards API running on http://localhost:${PORT}`);
  });
}

export { app };
export default app;
