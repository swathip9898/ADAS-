import { parse } from 'csv-parse/sync';
import { db, ensureDefaultCriteriaForCategory, logAudit, withTransaction } from './db.ts';

export interface ParsedQuestionDef {
  questionCode: string;
  questionTitle: string;
  questionPrompt: string;
  evidenceGuidance: string;
  rawHeader: string;
  sortOrder: number;
  colIndex: number;
}

export interface CsvBlockDef {
  blockKey: string;
  trackName: string;
  defaultCategoryName: string | null;
  questionPrefix: string;
  startIndex: number;
  questions: ParsedQuestionDef[];
  evidenceColIndex: number;
  declarationColIndices: number[];
  criterionColIndices: number[];
}

export interface ImportIssue {
  severity: 'error' | 'warning' | 'info';
  code: string;
  message: string;
}

export interface PreviewRow {
  rowIndex: number;
  submissionId: string;
  nominationReferenceId: string;
  companyName: string;
  nomineeName: string;
  trackName: string;
  categoryName: string;
  suggestedCategory: string | null;
  suggestedBlockKey: string | null;
  action: 'insert' | 'update_existing' | 'needs_review' | 'error';
  answeredCount: number;
  totalQuestions: number;
  evidenceCount: number;
  issues: ImportIssue[];
}

export interface ImportPreviewResult {
  filename: string;
  headersValid: boolean;
  headerErrors: string[];
  totalRows: number;
  summary: {
    insertCount: number;
    updateCount: number;
    needsReviewCount: number;
    errorCount: number;
    duplicateCompanyNotes: number;
  };
  availableCategoriesByTrack: Record<string, string[]>;
  rows: PreviewRow[];
}

const KNOWN_QUESTION_TITLES = [
  'Recognition Case',
  'Indian Engineering Challenge',
  'Engineering Challenge',
  'Innovation & Differentiation',
  'Innovation & Cost Optimisation',
  'Innovation',
  'Safety & Performance',
  'Safety Impact',
  'Safety Validation',
  'Real-world Validation & Deployment',
  'Indian Validation',
  'Validation',
  'Scale & Indian Impact',
  'Scalability and Industry Impact',
  'Production & Scalability',
  'Deployment & Scalability',
  'Deployment at Scale',
  'Mass-Market Impact',
  'Scalability',
  'Measurable Performance',
  'Measurable Benefit',
  'Cost & Performance',
  'Cost Optimization',
  'Localization',
  'Indian Engineering Contribution',
  'Learning & Improvement',
  'Category-Specific',
];

export function parseQuestionHeader(rawHeader: string, colIndex: number, sortOrder: number): ParsedQuestionDef {
  const cleaned = rawHeader.trim();
  const codeMatch = cleaned.match(/^(\d+\.\d+)\s+(.+)$/s);
  if (!codeMatch) {
    return {
      questionCode: String(sortOrder + 1),
      questionTitle: cleaned,
      questionPrompt: cleaned,
      evidenceGuidance: '',
      rawHeader,
      sortOrder,
      colIndex,
    };
  }

  const questionCode = codeMatch[1];
  let rest = codeMatch[2];

  // Extract trailing Evidence: ... guidance if present
  let evidenceGuidance = '';
  const evIdx = rest.lastIndexOf('Evidence:');
  if (evIdx !== -1) {
    evidenceGuidance = rest.slice(evIdx).trim();
    rest = rest.slice(0, evIdx).trim();
  }

  // Match known question title prefix without altering prompt text
  let shortTitle = '';
  let prompt = rest;
  for (const candidate of KNOWN_QUESTION_TITLES) {
    if (rest.startsWith(candidate)) {
      shortTitle = candidate;
      prompt = rest.slice(candidate.length).trim();
      break;
    }
  }

  // Fallback split if a future question has a new title concatenated with What/Why/Which/How/Describe/Across
  if (!shortTitle) {
    const splitMatch = rest.match(/^([A-Za-z0-9 &\-/]+?)(?=(?:What|Why|Which|How|Describe|Explain|Across)\b)(.+)$/s);
    if (splitMatch) {
      shortTitle = splitMatch[1].trim();
      prompt = splitMatch[2].trim();
    } else {
      shortTitle = `Question ${questionCode}`;
      prompt = rest;
    }
  }

  return {
    questionCode,
    questionTitle: `${questionCode} ${shortTitle}`,
    questionPrompt: prompt || rest,
    evidenceGuidance,
    rawHeader,
    sortOrder,
    colIndex,
  };
}

// Known Fillout block metadata mapped by declaration suffix / position
function identifyBlockMeta(
  headers: string[],
  startIdx: number,
  blockOrdinal: number
): { blockKey: string; trackName: string; defaultCategoryName: string | null; questionPrefix: string } {
  const firstHeader = headers[startIdx] || '';
  const prefixMatch = firstHeader.match(/^(\d+)\.1\s+/);
  const questionPrefix = prefixMatch ? prefixMatch[1] : String(blockOrdinal + 1);

  const declHeader = headers[startIdx + 8] || '';
  const suffixMatch = declHeader.match(/\((\d+)\)\s*$/);
  const suffix = suffixMatch ? suffixMatch[1] : '';

  if (suffix === '1' || blockOrdinal === 0) {
    return {
      blockKey: 'OEM-1',
      trackName: 'OEM / Vehicle Excellence Awards',
      defaultCategoryName: 'Award 1 - Excellence in Safety Innovation',
      questionPrefix,
    };
  }
  if (suffix === '3' || blockOrdinal === 1) {
    return {
      blockKey: 'OEM-2',
      trackName: 'OEM / Vehicle Excellence Awards',
      defaultCategoryName: null,
      questionPrefix,
    };
  }
  if (suffix === '7' || blockOrdinal === 2) {
    return {
      blockKey: 'OEM-3',
      trackName: 'OEM / Vehicle Excellence Awards',
      defaultCategoryName: null,
      questionPrefix,
    };
  }
  if (suffix === '6' || (questionPrefix === '3' && blockOrdinal === 3)) {
    return {
      blockKey: 'TECH-3',
      trackName: 'Technology & Tier-1 Excellence Awards',
      defaultCategoryName: 'Award 3 - Excellence in Software-Defined ADAS',
      questionPrefix,
    };
  }
  if (suffix === '4' || (questionPrefix === '1' && blockOrdinal === 4)) {
    return {
      blockKey: 'TECH-1',
      trackName: 'Technology & Tier-1 Excellence Awards',
      defaultCategoryName: 'Award 1 - Excellence in ADAS Sensing Technology',
      questionPrefix,
    };
  }
  if (suffix === '2' || (questionPrefix === '2' && blockOrdinal === 5)) {
    return {
      blockKey: 'TECH-2',
      trackName: 'Technology & Tier-1 Excellence Awards',
      defaultCategoryName: 'Award 2 - Excellence in Beyond-Compliance Safety Innovation',
      questionPrefix,
    };
  }
  if (suffix === '5' || (questionPrefix === '4' && blockOrdinal === 6)) {
    return {
      blockKey: 'TECH-4',
      trackName: 'Technology & Tier-1 Excellence Awards',
      defaultCategoryName: 'Award 4 - Excellence in Sensor-Minimal/Sensorless ADAS',
      questionPrefix,
    };
  }
  return {
    blockKey: `TECH-${questionPrefix}`,
    trackName: 'Technology & Tier-1 Excellence Awards',
    defaultCategoryName:
      questionPrefix === '5'
        ? 'Award 5 - Excellence in ADAS Localization & Cost Optimization'
        : null,
    questionPrefix,
  };
}

export function discoverBlocks(headers: string[]): CsvBlockDef[] {
  const blocks: CsvBlockDef[] = [];
  let ordinal = 0;

  for (let i = 0; i < headers.length; i++) {
    if (/^\d+\.1\s+Recognition Case/i.test(headers[i].trim())) {
      const meta = identifyBlockMeta(headers, i, ordinal);
      const questions: ParsedQuestionDef[] = [];
      for (let q = 0; q < 7; q++) {
        if (i + q < headers.length) {
          questions.push(parseQuestionHeader(headers[i + q], i + q, q + 1));
        }
      }
      const evidenceColIndex = i + 7;
      const declarationColIndices = [i + 8, i + 9, i + 10, i + 11].filter((idx) => idx < headers.length);
      const criterionColIndices = [i + 12, i + 13, i + 14, i + 15, i + 16, i + 17].filter(
        (idx) => idx < headers.length
      );

      blocks.push({
        blockKey: meta.blockKey,
        trackName: meta.trackName,
        defaultCategoryName: meta.defaultCategoryName,
        questionPrefix: meta.questionPrefix,
        startIndex: i,
        questions,
        evidenceColIndex,
        declarationColIndices,
        criterionColIndices,
      });
      ordinal++;
      i += 18;
    }
  }
  return blocks;
}

export function normalizeCategoryName(name: string): string {
  return name.replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();
}

function getHeaderIndexMap(headers: string[]) {
  const findCol = (exactName: string) => headers.findIndex((h) => h.trim() === exactName);
  return {
    submissionId: findCol('Submission ID'),
    lastUpdated: findCol('Last updated'),
    submissionStarted: findCol('Submission started'),
    status: findCol('Status'),
    loginEmail: findCol('Login email'),
    nominationRefId: findCol('Nomination Reference ID'),
    awardTrack: findCol('Choose your award track.'),
    oemCompany: findCol('Company Name (1)'),
    oemFirstName: findCol('First Name (1)'),
    oemLastName: findCol('Last Name (1)'),
    oemEmail: findCol('Company Email Id (1)'),
    oemPhone: findCol('Contact Number (1)'),
    oemDesignation: findCol('Designation (1)'),
    oemCountry: findCol('Select Country (1)'),
    oemCategory: findCol('OEM / Vehicle Excellence Awards'),
    techCompany: findCol('Company Name'),
    techFirstName: findCol('First Name'),
    techLastName: findCol('Last Name'),
    techEmail: findCol('Company Email Id'),
    techPhone: findCol('Contact Number'),
    techDesignation: findCol('Designation'),
    techCountry: findCol('Select Country'),
    techCategory: findCol('Technology & Tier-1 Excellence Awards'),
    filloutUrl: findCol('Url'),
    networkId: findCol('Network ID'),
  };
}

function detectPopulatedBlockForRow(row: string[], blocks: CsvBlockDef[], trackName: string): CsvBlockDef | null {
  let bestBlock: CsvBlockDef | null = null;
  let bestScore = 0;

  for (const block of blocks) {
    if (trackName && block.trackName !== trackName) continue;
    let answered = 0;
    for (const q of block.questions) {
      if ((row[q.colIndex] || '').trim().length > 0) answered++;
    }
    const declTrue = block.declarationColIndices.filter((idx) => (row[idx] || '').trim().toLowerCase() === 'true').length;
    const score = answered * 10 + declTrue;
    if (answered > 0 && score > bestScore) {
      bestScore = score;
      bestBlock = block;
    }
  }
  return bestBlock;
}

function resolveBlockForCategory(
  trackName: string,
  categoryName: string,
  blocks: CsvBlockDef[],
  row: string[]
): CsvBlockDef | null {
  const normCat = normalizeCategoryName(categoryName);

  // 1. Exact match against known defaultCategoryName
  const byDefault = blocks.find(
    (b) =>
      b.trackName === trackName &&
      b.defaultCategoryName &&
      normalizeCategoryName(b.defaultCategoryName) === normCat
  );
  if (byDefault) return byDefault;

  // 2. Match by "Award N" number prefix against track + questionPrefix
  const awardNumMatch = categoryName.match(/Award\s+(\d+)/i);
  if (awardNumMatch) {
    const num = awardNumMatch[1];
    const byNum = blocks.find((b) => b.trackName === trackName && b.questionPrefix === num);
    if (byNum) return byNum;
  }

  // 3. Fallback: whichever block under this track has answers
  return detectPopulatedBlockForRow(row, blocks, trackName);
}

export function parseEvidenceUrls(rawEvidence: string): Array<{ fileName: string; fileUrl: string; fileType: string }> {
  if (!rawEvidence || !rawEvidence.trim()) return [];
  const parts = rawEvidence
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  return parts.map((url) => {
    let fileName = 'Supporting Document';
    try {
      const u = new URL(url);
      const lastSeg = u.pathname.split('/').filter(Boolean).pop();
      if (lastSeg) fileName = decodeURIComponent(lastSeg);
    } catch {
      const seg = url.split('/').filter(Boolean).pop();
      if (seg) fileName = seg;
    }
    const extMatch = fileName.match(/\.([a-zA-Z0-9]+)$/);
    const ext = extMatch ? extMatch[1].toLowerCase() : 'link';
    return {
      fileName,
      fileUrl: url,
      fileType: ext,
    };
  });
}

function parseDeclarationText(rawHeader: string): string {
  let cleaned = rawHeader.trim();
  if (cleaned.startsWith('Declaration')) {
    cleaned = cleaned.slice('Declaration'.length).trim();
  }
  // Remove trailing Fillout disambiguation suffix like " (1)"
  cleaned = cleaned.replace(/\s*\(\d+\)\s*$/, '').trim();
  return cleaned;
}

export function previewCsvImport(
  csvContent: string | Buffer,
  filename: string,
  resolutions: Record<string, { categoryName?: string; skip?: boolean }> = {}
): ImportPreviewResult {
  const records = parse(csvContent, {
    bom: true,
    relax_quotes: true,
    relax_column_count: true,
    skip_empty_lines: true,
  }) as string[][];

  if (records.length < 2) {
    return {
      filename,
      headersValid: false,
      headerErrors: ['CSV file must contain a header row and at least one nomination row.'],
      totalRows: 0,
      summary: { insertCount: 0, updateCount: 0, needsReviewCount: 0, errorCount: 1, duplicateCompanyNotes: 0 },
      availableCategoriesByTrack: {},
      rows: [],
    };
  }

  const headers = records[0];
  const dataRows = records.slice(1);
  const idxMap = getHeaderIndexMap(headers);
  const blocks = discoverBlocks(headers);

  const headerErrors: string[] = [];
  if (idxMap.submissionId === -1) headerErrors.push('Missing required header: "Submission ID"');
  if (idxMap.nominationRefId === -1) headerErrors.push('Missing required header: "Nomination Reference ID"');
  if (idxMap.awardTrack === -1) headerErrors.push('Missing required header: "Choose your award track."');
  if (blocks.length === 0) headerErrors.push('No category question blocks (e.g. "1.1 Recognition Case...") found.');

  if (headerErrors.length > 0) {
    return {
      filename,
      headersValid: false,
      headerErrors,
      totalRows: dataRows.length,
      summary: { insertCount: 0, updateCount: 0, needsReviewCount: 0, errorCount: 1, duplicateCompanyNotes: 0 },
      availableCategoriesByTrack: {},
      rows: [],
    };
  }

  // Build list of available categories per track from blocks + DB
  const availableCategoriesByTrack: Record<string, string[]> = {
    'OEM / Vehicle Excellence Awards': ['Award 1 - Excellence in Safety Innovation'],
    'Technology & Tier-1 Excellence Awards': [
      'Award 1 - Excellence in ADAS Sensing Technology',
      'Award 2 - Excellence in Beyond-Compliance Safety Innovation',
      'Award 3 - Excellence in Software-Defined ADAS',
      'Award 4 - Excellence in Sensor-Minimal/Sensorless ADAS',
      'Award 5 - Excellence in ADAS Localization & Cost Optimization',
    ],
  };

  for (const row of dataRows) {
    const t = (row[idxMap.awardTrack] || '').trim();
    const c =
      t === 'OEM / Vehicle Excellence Awards'
        ? (row[idxMap.oemCategory] || '').trim()
        : (row[idxMap.techCategory] || '').trim();
    if (t && c) {
      if (!availableCategoriesByTrack[t]) availableCategoriesByTrack[t] = [];
      if (!availableCategoriesByTrack[t].some((x) => normalizeCategoryName(x) === normalizeCategoryName(c))) {
        availableCategoriesByTrack[t].push(c);
      }
    }
  }

  const existingSubmissionIds = new Set(
    (db.prepare('SELECT submission_id FROM nominees').all() as Array<{ submission_id: string }>).map(
      (r) => r.submission_id
    )
  );

  const seenSubmissionIds = new Set<string>();
  const seenCompanies = new Map<string, number>();

  const previewRows: PreviewRow[] = [];
  let insertCount = 0;
  let updateCount = 0;
  let needsReviewCount = 0;
  let errorCount = 0;
  let duplicateCompanyNotes = 0;

  dataRows.forEach((row, idx) => {
    const rowIndex = idx + 1;
    const submissionId = (row[idxMap.submissionId] || '').trim();
    const nominationReferenceId = (row[idxMap.nominationRefId] || '').trim();
    const trackName = (row[idxMap.awardTrack] || '').trim();
    const isOem = trackName === 'OEM / Vehicle Excellence Awards';

    const companyName = ((isOem ? row[idxMap.oemCompany] : row[idxMap.techCompany]) || row[idxMap.techCompany] || row[idxMap.oemCompany] || '').trim();
    const firstName = ((isOem ? row[idxMap.oemFirstName] : row[idxMap.techFirstName]) || row[idxMap.techFirstName] || row[idxMap.oemFirstName] || '').trim();
    const lastName = ((isOem ? row[idxMap.oemLastName] : row[idxMap.techLastName]) || row[idxMap.techLastName] || row[idxMap.oemLastName] || '').trim();
    const nomineeName = `${firstName} ${lastName}`.trim();

    let categoryName = ((isOem ? row[idxMap.oemCategory] : row[idxMap.techCategory]) || '').trim();
    const issues: ImportIssue[] = [];

    if (!submissionId) {
      issues.push({ severity: 'error', code: 'MISSING_SUBMISSION_ID', message: 'Missing Submission ID.' });
    } else if (seenSubmissionIds.has(submissionId)) {
      issues.push({
        severity: 'error',
        code: 'DUPLICATE_SUBMISSION_IN_CSV',
        message: `Duplicate Submission ID "${submissionId}" found within this CSV file.`,
      });
    }
    if (submissionId) seenSubmissionIds.add(submissionId);

    if (!nominationReferenceId) {
      issues.push({
        severity: 'warning',
        code: 'MISSING_REFERENCE_ID',
        message: 'Missing Nomination Reference ID.',
      });
    }

    if (!trackName) {
      issues.push({
        severity: 'error',
        code: 'MISSING_TRACK',
        message: 'Missing Award Track.',
      });
    }

    if (companyName) {
      const normComp = companyName.toLowerCase().replace(/\s+/g, ' ');
      if (seenCompanies.has(normComp)) {
        duplicateCompanyNotes++;
        issues.push({
          severity: 'info',
          code: 'MULTIPLE_SUBMISSIONS_SAME_COMPANY',
          message: `Company "${companyName}" has multiple submissions (kept separate by Submission ID).`,
        });
      }
      seenCompanies.set(normComp, (seenCompanies.get(normComp) ?? 0) + 1);
    }

    const resolution = resolutions[submissionId];
    let suggestedCategory: string | null = null;
    let suggestedBlockKey: string | null = null;
    let resolvedBlock: CsvBlockDef | null = null;

    if (!categoryName) {
      const inferredBlock = detectPopulatedBlockForRow(row, blocks, trackName);
      if (inferredBlock) {
        suggestedBlockKey = inferredBlock.blockKey;
        suggestedCategory = inferredBlock.defaultCategoryName;
      }

      if (resolution?.categoryName) {
        categoryName = resolution.categoryName;
        resolvedBlock = resolveBlockForCategory(trackName, categoryName, blocks, row);
        issues.push({
          severity: 'info',
          code: 'CATEGORY_RESOLVED_BY_ADMIN',
          message: `Missing category in CSV resolved by Admin to "${categoryName}".`,
        });
      } else {
        issues.push({
          severity: 'warning',
          code: 'MISSING_CATEGORY',
          message: suggestedCategory
            ? `Award Category column is blank. Auto-detected answered block (${inferredBlock?.blockKey}): "${suggestedCategory}". Admin confirmation required.`
            : 'Award Category column is blank and could not be auto-detected. Manual category assignment required.',
        });
      }
    } else {
      resolvedBlock = resolveBlockForCategory(trackName, categoryName, blocks, row);
    }

    const blockForCount =
      resolvedBlock || (suggestedBlockKey ? blocks.find((b) => b.blockKey === suggestedBlockKey) || null : null);

    const answeredCount = blockForCount
      ? blockForCount.questions.filter((q) => (row[q.colIndex] || '').trim().length > 0).length
      : 0;
    const evidenceCount = blockForCount
      ? parseEvidenceUrls(row[blockForCount.evidenceColIndex] || '').length
      : 0;

    let action: PreviewRow['action'] = 'insert';
    if (issues.some((i) => i.severity === 'error')) {
      action = 'error';
      errorCount++;
    } else if (!categoryName) {
      action = 'needs_review';
      needsReviewCount++;
    } else if (existingSubmissionIds.has(submissionId)) {
      action = 'update_existing';
      updateCount++;
      issues.push({
        severity: 'info',
        code: 'EXISTING_SUBMISSION',
        message: 'Existing Submission ID found in portal; will update nominee record without creating duplicates.',
      });
    } else {
      action = 'insert';
      insertCount++;
    }

    previewRows.push({
      rowIndex,
      submissionId,
      nominationReferenceId,
      companyName,
      nomineeName,
      trackName,
      categoryName,
      suggestedCategory,
      suggestedBlockKey,
      action,
      answeredCount,
      totalQuestions: blockForCount ? blockForCount.questions.length : 7,
      evidenceCount,
      issues,
    });
  });

  return {
    filename,
    headersValid: true,
    headerErrors: [],
    totalRows: dataRows.length,
    summary: {
      insertCount,
      updateCount,
      needsReviewCount,
      errorCount,
      duplicateCompanyNotes,
    },
    availableCategoriesByTrack,
    rows: previewRows,
  };
}

export function executeCsvImport(params: {
  csvContent: string | Buffer;
  filename: string;
  actorUserId?: number | null;
  actorEmail?: string;
  actorRole?: string;
  resolutions?: Record<string, { categoryName?: string; skip?: boolean }>;
}) {
  const { csvContent, filename, actorUserId = null, actorEmail = 'system', actorRole = 'admin', resolutions = {} } = params;

  const records = parse(csvContent, {
    bom: true,
    relax_quotes: true,
    relax_column_count: true,
    skip_empty_lines: true,
  }) as string[][];

  const headers = records[0];
  const dataRows = records.slice(1);
  const idxMap = getHeaderIndexMap(headers);
  const blocks = discoverBlocks(headers);

  const preview = previewCsvImport(csvContent, filename, resolutions);
  if (!preview.headersValid) {
    throw new Error(preview.headerErrors.join('; '));
  }

  return withTransaction(() => {
    const batchRes = db
      .prepare(
        `INSERT INTO import_batches (filename, imported_by_user_id, total_rows, summary_json)
         VALUES (?, ?, ?, ?)`
      )
      .run(filename, actorUserId, dataRows.length, JSON.stringify(preview.summary));
    const batchId = Number(batchRes.lastInsertRowid);

    let insertedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    let warningCount = 0;
    let errorCount = 0;

    const trackUpsert = db.prepare(
      `INSERT INTO award_tracks (name, slug, sort_order) VALUES (?, ?, ?)
       ON CONFLICT(name) DO UPDATE SET name = excluded.name`
    );
    const getTrack = db.prepare('SELECT id FROM award_tracks WHERE name = ?');

    const getCategory = db.prepare('SELECT id FROM award_categories WHERE track_id = ? AND name = ?');
    const insertCategory = db.prepare(
      `INSERT INTO award_categories (track_id, code, name, block_key, question_prefix, sort_order)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    const upsertQuestion = db.prepare(
      `INSERT INTO nomination_questions (category_id, question_code, question_title, question_prompt, evidence_guidance, raw_header, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(category_id, question_code) DO UPDATE SET
         question_title = excluded.question_title,
         question_prompt = excluded.question_prompt,
         evidence_guidance = excluded.evidence_guidance,
         raw_header = excluded.raw_header,
         sort_order = excluded.sort_order`
    );
    const getQuestion = db.prepare(
      'SELECT id FROM nomination_questions WHERE category_id = ? AND question_code = ?'
    );

    const seenInBatch = new Set<string>();

    for (let i = 0; i < dataRows.length; i++) {
      const row = dataRows[i];
      const submissionId = (row[idxMap.submissionId] || '').trim();
      const resChoice = resolutions[submissionId];
      if (!submissionId || seenInBatch.has(submissionId) || resChoice?.skip) {
        if (!submissionId || seenInBatch.has(submissionId)) errorCount++;
        else skippedCount++;
        continue;
      }
      seenInBatch.add(submissionId);

      const trackName = (row[idxMap.awardTrack] || '').trim();
      const isOem = trackName === 'OEM / Vehicle Excellence Awards';
      let categoryName = ((isOem ? row[idxMap.oemCategory] : row[idxMap.techCategory]) || '').trim();

      if (!categoryName && resChoice?.categoryName) {
        categoryName = resChoice.categoryName.trim();
        warningCount++;
      }

      if (!trackName || !categoryName) {
        skippedCount++;
        warningCount++;
        continue;
      }

      const block = resolveBlockForCategory(trackName, categoryName, blocks, row);
      if (!block) {
        skippedCount++;
        errorCount++;
        continue;
      }

      const trackSlug = trackName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const trackSort = trackName.startsWith('OEM') ? 1 : 2;
      trackUpsert.run(trackName, trackSlug, trackSort);
      const trackRow = getTrack.get(trackName) as { id: number };

      // Match existing category case/dash-insensitively first
      const existingCats = db
        .prepare('SELECT id, name FROM award_categories WHERE track_id = ?')
        .all(trackRow.id) as Array<{ id: number; name: string }>;
      let matchedCat = existingCats.find(
        (c) => normalizeCategoryName(c.name) === normalizeCategoryName(categoryName)
      );

      let categoryId: number;
      if (!matchedCat) {
        const codeMatch = categoryName.match(/Award\s+\d+/i);
        const catCode = codeMatch ? codeMatch[0] : block.blockKey;
        const sortNum = parseInt(block.questionPrefix, 10) || 1;
        const catRes = insertCategory.run(
          trackRow.id,
          catCode,
          categoryName,
          block.blockKey,
          block.questionPrefix,
          sortNum
        );
        categoryId = Number(catRes.lastInsertRowid);
        ensureDefaultCriteriaForCategory(categoryId);
      } else {
        categoryId = matchedCat.id;
        ensureDefaultCriteriaForCategory(categoryId);
      }

      // Ensure questions for this category exist in nomination_questions
      const questionIdMap = new Map<string, number>();
      for (const q of block.questions) {
        upsertQuestion.run(
          categoryId,
          q.questionCode,
          q.questionTitle,
          q.questionPrompt,
          q.evidenceGuidance,
          q.rawHeader,
          q.sortOrder
        );
        const qRow = getQuestion.get(categoryId, q.questionCode) as { id: number };
        questionIdMap.set(q.questionCode, qRow.id);
      }

      const nominationRefId = (row[idxMap.nominationRefId] || '').trim();
      const companyName = (
        (isOem ? row[idxMap.oemCompany] : row[idxMap.techCompany]) ||
        row[idxMap.techCompany] ||
        row[idxMap.oemCompany] ||
        ''
      ).trim();
      const firstName = (
        (isOem ? row[idxMap.oemFirstName] : row[idxMap.techFirstName]) ||
        row[idxMap.techFirstName] ||
        row[idxMap.oemFirstName] ||
        ''
      ).trim();
      const lastName = (
        (isOem ? row[idxMap.oemLastName] : row[idxMap.techLastName]) ||
        row[idxMap.techLastName] ||
        row[idxMap.oemLastName] ||
        ''
      ).trim();
      const email = (
        (isOem ? row[idxMap.oemEmail] : row[idxMap.techEmail]) ||
        row[idxMap.techEmail] ||
        row[idxMap.oemEmail] ||
        row[idxMap.loginEmail] ||
        ''
      ).trim();
      const contactNumber = (
        (isOem ? row[idxMap.oemPhone] : row[idxMap.techPhone]) ||
        row[idxMap.techPhone] ||
        row[idxMap.oemPhone] ||
        ''
      ).trim();
      const designation = (
        (isOem ? row[idxMap.oemDesignation] : row[idxMap.techDesignation]) ||
        row[idxMap.techDesignation] ||
        row[idxMap.oemDesignation] ||
        ''
      ).trim();
      const country = (
        (isOem ? row[idxMap.oemCountry] : row[idxMap.techCountry]) ||
        row[idxMap.techCountry] ||
        row[idxMap.oemCountry] ||
        ''
      ).trim();

      const rawObj: Record<string, string> = {};
      headers.forEach((h, hIdx) => {
        rawObj[h] = row[hIdx] ?? '';
      });

      const existingNominee = db
        .prepare('SELECT id FROM nominees WHERE submission_id = ?')
        .get(submissionId) as { id: number } | undefined;

      let nomineeId: number;
      if (existingNominee) {
        nomineeId = existingNominee.id;
        db.prepare(
          `UPDATE nominees SET
             nomination_reference_id = ?, track_id = ?, category_id = ?,
             company_name = ?, first_name = ?, last_name = ?,
             email = ?, contact_number = ?, designation = ?, country = ?,
             submitted_at = ?, last_updated_at = ?, fillout_status = ?,
             fillout_url = ?, network_id = ?, raw_csv_json = ?, import_batch_id = ?
           WHERE id = ?`
        ).run(
          nominationRefId,
          trackRow.id,
          categoryId,
          companyName,
          firstName,
          lastName,
          email,
          contactNumber,
          designation,
          country,
          (row[idxMap.submissionStarted] || '').trim(),
          (row[idxMap.lastUpdated] || '').trim(),
          (row[idxMap.status] || '').trim(),
          (row[idxMap.filloutUrl] || '').trim(),
          (row[idxMap.networkId] || '').trim(),
          JSON.stringify(rawObj),
          batchId,
          nomineeId
        );
        updatedCount++;
      } else {
        const ins = db
          .prepare(
            `INSERT INTO nominees (
               submission_id, nomination_reference_id, track_id, category_id,
               company_name, first_name, last_name, email, contact_number,
               designation, country, submitted_at, last_updated_at, fillout_status,
               fillout_url, network_id, raw_csv_json, import_batch_id
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            submissionId,
            nominationRefId,
            trackRow.id,
            categoryId,
            companyName,
            firstName,
            lastName,
            email,
            contactNumber,
            designation,
            country,
            (row[idxMap.submissionStarted] || '').trim(),
            (row[idxMap.lastUpdated] || '').trim(),
            (row[idxMap.status] || '').trim(),
            (row[idxMap.filloutUrl] || '').trim(),
            (row[idxMap.networkId] || '').trim(),
            JSON.stringify(rawObj),
            batchId
          );
        nomineeId = Number(ins.lastInsertRowid);
        insertedCount++;
      }

      // Store answers ONLY for this nominee's category questions (preserving original text verbatim)
      const upsertAns = db.prepare(
        `INSERT INTO nomination_answers (nominee_id, question_id, answer_text)
         VALUES (?, ?, ?)
         ON CONFLICT(nominee_id, question_id) DO UPDATE SET answer_text = excluded.answer_text`
      );
      for (const q of block.questions) {
        const qId = questionIdMap.get(q.questionCode)!;
        const ans = row[q.colIndex] ?? '';
        upsertAns.run(nomineeId, qId, ans);
      }

      // Store declarations (replace for nominee on re-import)
      db.prepare('DELETE FROM nomination_declarations WHERE nominee_id = ?').run(nomineeId);
      const insertDecl = db.prepare(
        `INSERT INTO nomination_declarations (nominee_id, declaration_text, accepted, sort_order)
         VALUES (?, ?, ?, ?)`
      );
      block.declarationColIndices.forEach((dIdx, dOrder) => {
        const accepted = (row[dIdx] || '').trim().toLowerCase() === 'true' ? 1 : 0;
        insertDecl.run(nomineeId, parseDeclarationText(headers[dIdx] || ''), accepted, dOrder + 1);
      });

      // Store evidence attachments (replace for nominee on re-import)
      db.prepare('DELETE FROM evidence_attachments WHERE nominee_id = ?').run(nomineeId);
      const rawEv = row[block.evidenceColIndex] || '';
      const evItems = parseEvidenceUrls(rawEv);
      const insertEv = db.prepare(
        `INSERT INTO evidence_attachments (nominee_id, label, file_name, file_url, file_type, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      evItems.forEach((item, evOrder) => {
        insertEv.run(nomineeId, `Attachment ${evOrder + 1}`, item.fileName, item.fileUrl, item.fileType, evOrder + 1);
      });
    }

    db.prepare(
      `UPDATE import_batches SET
         inserted_count = ?, updated_count = ?, skipped_count = ?,
         warning_count = ?, error_count = ?
       WHERE id = ?`
    ).run(insertedCount, updatedCount, skippedCount, warningCount, errorCount, batchId);

    logAudit({
      actorUserId,
      actorEmail,
      actorRole,
      action: 'CSV_IMPORT_EXECUTED',
      entityType: 'import_batch',
      entityId: batchId,
      details: { filename, insertedCount, updatedCount, skippedCount, warningCount, errorCount },
    });

    return {
      batchId,
      filename,
      totalRows: dataRows.length,
      insertedCount,
      updatedCount,
      skippedCount,
      warningCount,
      errorCount,
    };
  });
}
