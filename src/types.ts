export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  role: 'admin' | 'jury';
  juryMemberId: number | null;
  organization?: string;
  designation?: string;
  expertise?: string;
  phone?: string;
  bio?: string;
}

export interface JuryCategorySummary {
  id: number;
  code: string;
  name: string;
  trackName: string;
  totalNominees: number;
  evaluatedNominees: number;
  inProgressNominees: number;
  pendingEvaluations: number;
  completionPercentage: number;
}

export interface JuryDashboardData {
  evaluationPeriodOpen: boolean;
  summary: {
    assignedCategoriesCount: number;
    totalAssignedNominees: number;
    evaluatedNominees: number;
    inProgressNominees: number;
    pendingEvaluations: number;
    overallProgressPercentage: number;
  };
  assignedCategories: JuryCategorySummary[];
}

export interface JuryNomineeListItem {
  id: number;
  submissionId: string;
  nominationReferenceId: string;
  companyName: string;
  nomineeName: string;
  designation: string;
  country: string;
  submittedAt: string;
  categoryId: number;
  categoryName: string;
  trackName: string;
  evaluationStatus: 'not_started' | 'in_progress' | 'completed';
  totalScore: number | null;
  averageScore: number | null;
  isLocked: boolean;
  evidenceCount: number;
  evaluationUpdatedAt: string | null;
  evaluationSubmittedAt: string | null;
}

export interface QuestionAnswer {
  questionId: number;
  questionCode: string;
  questionTitle: string;
  questionPrompt: string;
  evidenceGuidance: string;
  answerText: string;
}

export interface EvidenceAttachment {
  id: number;
  label: string;
  fileName: string;
  fileUrl: string;
  fileType: string;
}

export interface DeclarationItem {
  id: number;
  declarationText: string;
  accepted: boolean;
}

export interface EvaluationCriterion {
  criterionNumber: number;
  name: string;
  description: string;
  maxScore: number;
}

export interface QuestionScore {
  questionId: number;
  questionCode: string;
  questionTitle: string;
  score: number | null;
  comment: string;
}

export interface JuryNomineeDetail {
  evaluationPeriodOpen: boolean;
  nominee: {
    id: number;
    submissionId: string;
    nominationReferenceId: string;
    trackName: string;
    categoryId: number;
    categoryName: string;
    companyName: string;
    nomineeName: string;
    designation: string;
    companyEmail: string;
    country: string;
    submittedAt: string;
  };
  questionsAndAnswers: QuestionAnswer[];
  evidenceAttachments: EvidenceAttachment[];
  declarations: DeclarationItem[];
  criteria: EvaluationCriterion[];
  evaluation: {
    status: 'not_started' | 'in_progress' | 'completed';
    totalScore: number | null;
    averageScore: number | null;
    overallComment: string;
    isLocked: boolean;
    reopenedByAdmin: boolean;
    submittedAt: string | null;
    updatedAt: string | null;
    scores: QuestionScore[];
  };
  categoryNavigation: {
    currentPosition: number;
    totalInCategory: number;
    prevNomineeId: number | null;
    nextNomineeId: number | null;
    nextPendingNomineeId: number | null;
  };
}

export interface AdminDashboardData {
  evaluationPeriodOpen: boolean;
  summary: {
    totalNominations: number;
    totalCategories: number;
    totalJuryMembers: number;
    evaluationsCompleted: number;
    evaluationsPending: number;
    totalExpectedEvaluations: number;
    overallCompletionPercentage: number;
  };
  categoryOverview: Array<{
    categoryId: number;
    categoryName: string;
    trackName: string;
    totalNominees: number;
    assignedJuryCount: number;
    evaluatedNominees: number;
    completedEvaluations: number;
    pendingEvaluations: number;
    expectedEvaluations: number;
    completionPercentage: number;
  }>;
  nomineeOverview: Array<{
    id: number;
    submissionId: string;
    nominationReferenceId: string;
    companyName: string;
    nomineeName: string;
    designation: string;
    trackName: string;
    categoryId: number;
    categoryName: string;
    country: string;
    submissionDate: string;
    assignedJuryCount: number;
    completedEvaluationsCount: number;
    evaluationStatus: 'Completed' | 'In Progress' | 'Pending' | 'Unassigned';
  }>;
}

export interface AdminCategoryItem {
  id: number;
  code: string;
  name: string;
  trackId: number;
  trackName: string;
  nomineeCount: number;
  juryCount: number;
  criteria: EvaluationCriterion[];
  questions: Array<{
    id: number;
    question_code: string;
    question_title: string;
    question_prompt: string;
    evidence_guidance: string;
  }>;
}

export interface AdminJuryMember {
  juryMemberId: number;
  userId: number;
  email: string;
  fullName: string;
  isActive: boolean;
  organization: string;
  designation: string;
  expertise: string;
  phone: string;
  assignedCategoryIds: number[];
  assignedCategories: Array<{
    id: number;
    name: string;
    trackName: string;
    nomineeCount: number;
  }>;
  totalAssignedNominees: number;
  completedEvaluations: number;
  pendingEvaluations: number;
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
  questions: Array<{ questionId: number; questionCode: string; questionTitle: string }>;
  nominees: Array<{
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
    juryEvaluations: Array<{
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
      questionScores: QuestionScore[];
    }>;
  }>;
}

export interface CsvPreviewResponse {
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
  rows: Array<{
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
    issues: Array<{ severity: 'error' | 'warning' | 'info'; code: string; message: string }>;
  }>;
}
