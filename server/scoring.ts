import * as XLSX from 'xlsx';
import { db } from './db.ts';

export interface QuestionScoreRow {
  questionId: number;
  questionCode: string;
  questionTitle: string;
  score: number | null;
  comment: string;
}

export interface JuryScoreRow {
  juryMemberId: number;
  juryName: string;
  juryEmail: string;
  status: 'not_started' | 'in_progress' | 'completed';
  totalScore: number | null;
  averageScore: number | null;
  overallComment: string;
  submittedAt: string | null;
  isLocked: boolean;
  evaluationId: number | null;
  questionScores: QuestionScoreRow[];
}

export interface ConsolidatedNomineeResult {
  nomineeId: number;
  submissionId: string;
  nominationReferenceId: string;
  companyName: string;
  nomineeName: string;
  designation: string;
  country: string;
  assignedJuryCount: number;
  completedEvaluationsCount: number;
  averageFinalScore: number | null;
  averageTotalScore: number | null;
  averageQuestionScores: Array<{
    questionId: number;
    questionCode: string;
    questionTitle: string;
    averageScore: number | null;
  }>;
  rank: number | null;
  isTie: boolean;
  tieLabel: string | null;
  juryEvaluations: JuryScoreRow[];
}

export interface CategoryConsolidatedResult {
  categoryId: number;
  categoryName: string;
  trackName: string;
  assignedJuryCount: number;
  nomineeCount: number;
  expectedEvaluationsCount: number;
  completedEvaluationsCount: number;
  allRequiredEvaluationsCompleted: boolean;
  questions: Array<{
    questionId: number;
    questionCode: string;
    questionTitle: string;
  }>;
  nominees: ConsolidatedNomineeResult[];
}

export function computeConsolidatedResults(): CategoryConsolidatedResult[] {
  const categories = db
    .prepare(
      `SELECT c.id, c.name, t.name as track_name
       FROM award_categories c
       JOIN award_tracks t ON t.id = c.track_id
       ORDER BY t.sort_order, c.sort_order`
    )
    .all() as Array<{ id: number; name: string; track_name: string }>;

  return categories.map((cat) => {
    const questions = db
      .prepare(
        `SELECT id, question_code, question_title
         FROM nomination_questions
         WHERE category_id = ?
         ORDER BY sort_order`
      )
      .all(cat.id) as Array<{ id: number; question_code: string; question_title: string }>;

    const assignedJury = db
      .prepare(
        `SELECT jm.id as jury_member_id, u.full_name, u.email
         FROM jury_category_assignments jca
         JOIN jury_members jm ON jm.id = jca.jury_member_id
         JOIN users u ON u.id = jm.user_id
         WHERE jca.category_id = ? AND u.is_active = 1
         ORDER BY u.full_name`
      )
      .all(cat.id) as Array<{ jury_member_id: number; full_name: string; email: string }>;

    const nominees = db
      .prepare(
        `SELECT id, submission_id, nomination_reference_id, company_name, first_name, last_name, designation, country
         FROM nominees
         WHERE category_id = ?
         ORDER BY id`
      )
      .all(cat.id) as Array<{
      id: number;
      submission_id: string;
      nomination_reference_id: string;
      company_name: string;
      first_name: string;
      last_name: string;
      designation: string;
      country: string;
    }>;

    const evals = db
      .prepare(
        `SELECT je.id, je.nominee_id, je.jury_member_id, je.status, je.total_score, je.average_score,
                je.overall_comment, je.submitted_at, je.is_locked
         FROM jury_evaluations je
         JOIN nominees n ON n.id = je.nominee_id
         WHERE n.category_id = ?`
      )
      .all(cat.id) as Array<{
      id: number;
      nominee_id: number;
      jury_member_id: number;
      status: 'not_started' | 'in_progress' | 'completed';
      total_score: number | null;
      average_score: number | null;
      overall_comment: string;
      submitted_at: string | null;
      is_locked: number;
    }>;

    const scoresByEvalId = new Map<
      number,
      Map<number, { score: number | null; comment: string }>
    >();

    if (evals.length > 0) {
      const scoreRows = db
        .prepare(
          `SELECT jes.evaluation_id, jes.question_id, jes.score, jes.comment
           FROM jury_evaluation_scores jes
           JOIN jury_evaluations je ON je.id = jes.evaluation_id
           JOIN nominees n ON n.id = je.nominee_id
           WHERE n.category_id = ?`
        )
        .all(cat.id) as Array<{
        evaluation_id: number;
        question_id: number;
        score: number | null;
        comment: string;
      }>;

      for (const sr of scoreRows) {
        if (!scoresByEvalId.has(sr.evaluation_id)) {
          scoresByEvalId.set(sr.evaluation_id, new Map());
        }
        scoresByEvalId.get(sr.evaluation_id)!.set(sr.question_id, {
          score: sr.score,
          comment: sr.comment,
        });
      }
    }

    let categoryCompletedCount = 0;

    const nomineeResults: ConsolidatedNomineeResult[] = nominees.map((nom) => {
      const juryEvaluations: JuryScoreRow[] = assignedJury.map((j) => {
        const ev = evals.find(
          (e) => e.nominee_id === nom.id && e.jury_member_id === j.jury_member_id
        );
        const evalMap = ev ? scoresByEvalId.get(ev.id) : undefined;

        const questionScores: QuestionScoreRow[] = questions.map((q) => {
          const found = evalMap?.get(q.id);
          return {
            questionId: q.id,
            questionCode: q.question_code,
            questionTitle: q.question_title,
            score: found?.score ?? null,
            comment: found?.comment ?? '',
          };
        });

        return {
          juryMemberId: j.jury_member_id,
          juryName: j.full_name,
          juryEmail: j.email,
          status: ev ? ev.status : 'not_started',
          totalScore: ev?.status === 'completed' ? ev.total_score : null,
          averageScore: ev?.status === 'completed' ? ev.average_score : null,
          overallComment: ev?.overall_comment ?? '',
          submittedAt: ev?.submitted_at ?? null,
          isLocked: ev ? ev.is_locked === 1 : false,
          evaluationId: ev?.id ?? null,
          questionScores,
        };
      });

      const completedRows = juryEvaluations.filter(
        (je) => je.status === 'completed' && je.averageScore !== null
      );
      categoryCompletedCount += completedRows.length;

      const averageFinalScore =
        completedRows.length > 0
          ? Number(
              (
                completedRows.reduce((acc, r) => acc + (r.averageScore ?? 0), 0) /
                completedRows.length
              ).toFixed(2)
            )
          : null;

      const averageTotalScore =
        completedRows.length > 0
          ? Number(
              (
                completedRows.reduce((acc, r) => acc + (r.totalScore ?? 0), 0) /
                completedRows.length
              ).toFixed(2)
            )
          : null;

      const averageQuestionScores = questions.map((q) => {
        const vals = completedRows
          .map((r) => r.questionScores.find((s) => s.questionId === q.id)?.score ?? null)
          .filter((v): v is number => v !== null);
        return {
          questionId: q.id,
          questionCode: q.question_code,
          questionTitle: q.question_title,
          averageScore:
            vals.length > 0
              ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2))
              : null,
        };
      });

      return {
        nomineeId: nom.id,
        submissionId: nom.submission_id,
        nominationReferenceId: nom.nomination_reference_id,
        companyName: nom.company_name,
        nomineeName: `${nom.first_name} ${nom.last_name}`.trim(),
        designation: nom.designation,
        country: nom.country,
        assignedJuryCount: assignedJury.length,
        completedEvaluationsCount: completedRows.length,
        averageFinalScore,
        averageTotalScore,
        averageQuestionScores,
        rank: null,
        isTie: false,
        tieLabel: null,
        juryEvaluations,
      };
    });

    const expectedEvaluationsCount = assignedJury.length * nominees.length;
    const allRequiredEvaluationsCompleted =
      assignedJury.length > 0 &&
      nominees.length > 0 &&
      categoryCompletedCount === expectedEvaluationsCount;

    // Only calculate final category ranking when ALL required jury evaluations are completed
    if (allRequiredEvaluationsCompleted) {
      nomineeResults.sort((a, b) => (b.averageFinalScore ?? -1) - (a.averageFinalScore ?? -1));
      let currentRank = 1;
      for (let i = 0; i < nomineeResults.length; i++) {
        if (i > 0 && nomineeResults[i].averageFinalScore !== nomineeResults[i - 1].averageFinalScore) {
          currentRank = i + 1;
        }
        nomineeResults[i].rank = currentRank;
      }
      const rankCounts = new Map<number, number>();
      for (const nr of nomineeResults) {
        if (nr.rank !== null) rankCounts.set(nr.rank, (rankCounts.get(nr.rank) ?? 0) + 1);
      }
      for (const nr of nomineeResults) {
        if (nr.rank !== null && (rankCounts.get(nr.rank) ?? 0) > 1) {
          nr.isTie = true;
          nr.tieLabel = `Tied (#${nr.rank})`;
        }
      }
    }

    return {
      categoryId: cat.id,
      categoryName: cat.name,
      trackName: cat.track_name,
      assignedJuryCount: assignedJury.length,
      nomineeCount: nominees.length,
      expectedEvaluationsCount,
      completedEvaluationsCount: categoryCompletedCount,
      allRequiredEvaluationsCompleted,
      questions: questions.map((q) => ({
        questionId: q.id,
        questionCode: q.question_code,
        questionTitle: q.question_title,
      })),
      nominees: nomineeResults,
    };
  });
}

export type ReportType =
  | 'complete-nominees'
  | 'category-nominations'
  | 'individual-evaluations'
  | 'consolidated-scoring'
  | 'category-rankings'
  | 'pending-evaluations';

export function buildExportBuffer(reportType: ReportType, format: 'xlsx' | 'csv'): {
  buffer: Buffer;
  filename: string;
  mimeType: string;
} {
  const wb = XLSX.utils.book_new();
  const dateStamp = new Date().toISOString().slice(0, 10);

  if (reportType === 'complete-nominees') {
    const nominees = db
      .prepare(
        `SELECT n.*, t.name as track_name, c.name as category_name
         FROM nominees n
         JOIN award_tracks t ON t.id = n.track_id
         JOIN award_categories c ON c.id = n.category_id
         ORDER BY t.sort_order, c.sort_order, n.id`
      )
      .all() as Array<Record<string, unknown>>;

    const rows = nominees.map((n) => {
      const qas = db
        .prepare(
          `SELECT q.question_code, q.question_title, a.answer_text
           FROM nomination_questions q
           LEFT JOIN nomination_answers a ON a.question_id = q.id AND a.nominee_id = ?
           WHERE q.category_id = ?
           ORDER BY q.sort_order`
        )
        .all(n.id as number, n.category_id as number) as Array<{
        question_code: string;
        question_title: string;
        answer_text: string | null;
      }>;

      const evs = db
        .prepare('SELECT file_url FROM evidence_attachments WHERE nominee_id = ? ORDER BY sort_order')
        .all(n.id as number) as Array<{ file_url: string }>;

      const decls = db
        .prepare(
          'SELECT declaration_text, accepted FROM nomination_declarations WHERE nominee_id = ? ORDER BY sort_order'
        )
        .all(n.id as number) as Array<{ declaration_text: string; accepted: number }>;

      const row: Record<string, unknown> = {
        'Nomination Reference ID': n.nomination_reference_id,
        'Submission ID': n.submission_id,
        'Award Track': n.track_name,
        'Award Category': n.category_name,
        'Company Name': n.company_name,
        'Nominee Name': `${n.first_name} ${n.last_name}`.trim(),
        Designation: n.designation,
        'Company Email': n.email,
        'Contact Number': n.contact_number,
        Country: n.country,
        'Submission Date': n.submitted_at,
        'Evidence Links': evs.length > 0 ? evs.map((e) => e.file_url).join(' | ') : 'No attachment provided',
        'Declarations Accepted': `${decls.filter((d) => d.accepted === 1).length} / ${decls.length}`,
      };
      qas.forEach((qa, idx) => {
        row[`Q${idx + 1} (${qa.question_title})`] =
          qa.answer_text && qa.answer_text.trim().length > 0 ? qa.answer_text : 'Not Provided';
      });
      return row;
    });

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Complete Nominees');
  } else if (reportType === 'category-nominations') {
    const rows = db
      .prepare(
        `SELECT t.name as "Award Track", c.name as "Award Category",
                n.nomination_reference_id as "Nomination Reference ID",
                n.submission_id as "Submission ID",
                n.company_name as "Company Name",
                (n.first_name || ' ' || n.last_name) as "Nominee Name",
                n.designation as "Designation",
                n.email as "Company Email",
                n.country as "Country",
                n.submitted_at as "Submission Date"
         FROM nominees n
         JOIN award_tracks t ON t.id = n.track_id
         JOIN award_categories c ON c.id = n.category_id
         ORDER BY t.sort_order, c.sort_order, n.company_name`
      )
      .all() as Array<Record<string, unknown>>;
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Category Nominations');
  } else if (reportType === 'individual-evaluations') {
    const consolidated = computeConsolidatedResults();
    const rows: Array<Record<string, unknown>> = [];

    for (const cat of consolidated) {
      for (const nom of cat.nominees) {
        for (const je of nom.juryEvaluations) {
          if (!je.evaluationId) continue;
          const obj: Record<string, unknown> = {
            'Nomination Reference ID': nom.nominationReferenceId,
            'Submission ID': nom.submissionId,
            'Award Track': cat.trackName,
            'Award Category': cat.categoryName,
            'Company Name': nom.companyName,
            'Nominee Name': nom.nomineeName,
            'Jury Member': je.juryName,
            'Jury Email': je.juryEmail,
            Status: je.status,
          };
          je.questionScores.forEach((qs, idx) => {
            obj[`Q${idx + 1} (${qs.questionTitle}) Score`] = qs.score ?? '';
            obj[`Q${idx + 1} Comment`] = qs.comment ?? '';
          });
          obj['Final Average Score (/5.00)'] = je.averageScore ?? '';
          obj['Total Points'] = je.totalScore ?? '';
          obj['Overall Comment'] = je.overallComment ?? '';
          obj['Submitted At'] = je.submittedAt ?? '';
          rows.push(obj);
        }
      }
    }

    if (rows.length === 0) {
      rows.push({
        'Nomination Reference ID': 'No jury evaluations recorded yet',
      });
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Individual Evaluations');
  } else if (reportType === 'consolidated-scoring') {
    const consolidated = computeConsolidatedResults();
    const rows: Array<Record<string, unknown>> = [];
    for (const cat of consolidated) {
      for (const nom of cat.nominees) {
        const base: Record<string, unknown> = {
          'Award Track': cat.trackName,
          'Award Category': cat.categoryName,
          'Nomination Reference ID': nom.nominationReferenceId,
          'Submission ID': nom.submissionId,
          'Company Name': nom.companyName,
          'Nominee Name': nom.nomineeName,
          'Assigned Jury Count': nom.assignedJuryCount,
          'Completed Evaluations': nom.completedEvaluationsCount,
          'Final Average Score (/5.00)': nom.averageFinalScore ?? 'Pending',
          'Jury Breakdown': nom.juryEvaluations
            .map((j) =>
              `${j.juryName}: ${j.averageScore !== null ? `${j.averageScore.toFixed(2)}/5.00` : j.status}`
            )
            .join(' | '),
          'Category Ranking': cat.allRequiredEvaluationsCompleted
            ? nom.tieLabel || `#${nom.rank}`
            : 'Pending category completion',
        };
        nom.averageQuestionScores.forEach((qs, idx) => {
          base[`Avg Q${idx + 1} (${qs.questionCode})`] = qs.averageScore ?? '';
        });
        rows.push(base);
      }
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Consolidated Scoring');
  } else if (reportType === 'category-rankings') {
    const consolidated = computeConsolidatedResults();
    const rows: Array<Record<string, unknown>> = [];
    for (const cat of consolidated) {
      for (const nom of cat.nominees) {
        rows.push({
          'Award Track': cat.trackName,
          'Award Category': cat.categoryName,
          'Category Completion': `${cat.completedEvaluationsCount}/${cat.expectedEvaluationsCount}`,
          'Rank Status': cat.allRequiredEvaluationsCompleted ? 'Finalized' : 'Pending',
          Rank: cat.allRequiredEvaluationsCompleted ? (nom.tieLabel || nom.rank) : 'Pending',
          'Tie Indicator': nom.isTie ? 'TIE' : 'No',
          'Nomination Reference ID': nom.nominationReferenceId,
          'Submission ID': nom.submissionId,
          'Company Name': nom.companyName,
          'Nominee Name': nom.nomineeName,
          'Final Average Score (/5.00)': nom.averageFinalScore ?? 'Pending',
        });
      }
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Category Rankings');
  } else {
    const consolidated = computeConsolidatedResults();
    const rows: Array<Record<string, unknown>> = [];
    for (const cat of consolidated) {
      for (const nom of cat.nominees) {
        for (const je of nom.juryEvaluations) {
          if (je.status !== 'completed') {
            rows.push({
              'Award Track': cat.trackName,
              'Award Category': cat.categoryName,
              'Nomination Reference ID': nom.nominationReferenceId,
              'Submission ID': nom.submissionId,
              'Company Name': nom.companyName,
              'Nominee Name': nom.nomineeName,
              'Assigned Jury Member': je.juryName,
              'Jury Email': je.juryEmail,
              'Evaluation Status': je.status,
            });
          }
        }
      }
    }
    if (rows.length === 0) {
      rows.push({ Message: 'All assigned evaluations are completed.' });
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Pending Evaluations');
  }

  if (format === 'csv') {
    const firstSheetName = wb.SheetNames[0];
    const csvStr = XLSX.utils.sheet_to_csv(wb.Sheets[firstSheetName]);
    return {
      buffer: Buffer.from(csvStr, 'utf8'),
      filename: `adas-awards-${reportType}-${dateStamp}.csv`,
      mimeType: 'text/csv; charset=utf-8',
    };
  }

  const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return {
    buffer: xlsxBuf,
    filename: `adas-awards-${reportType}-${dateStamp}.xlsx`,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
}
