// Owner: Member 3
/**
 * Emitted after a commit that changes the scores of an exam: QCM grading after a submit, a teacher's final grade,
 * a QCM regrade, results published. Analytics listens to it to push live updates (AnalyticsLiveService).
 * Nothing else may depend on it being sent exactly once: it only means "these numbers may have changed".
 */
export const SCORES_CHANGED = 'grading.scores-changed'

export interface ScoresChanged {
  examId: string
}
