import { Notice, Panel } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import type { ChoiceQuestionIssue } from '../grading-types'

interface ChoiceQuestionsPanelProps {
    examId: string
    issue: ChoiceQuestionIssue | null
}

export function ChoiceQuestionsPanel({examId, issue}: ChoiceQuestionsPanelProps) {
    return (
        <Panel
            title="Choice questions"
            sub="Graded automatically against the answer key"
        >
            {issue ? (
                <Notice
                    tone="warning"
                    title={`Answer key may be wrong on Q${issue.questionNumber}`}
                    action={
                        <LinkButton
                            size="sm"
                            to={`/teacher/exams/${examId}/grading/qcm`}
                        >
                            Review
                        </LinkButton>
                    }
                >
                    {issue.message}
                </Notice>
            ) : (
                <p className="grading-panel-message">
                    No answer-key issues were detected.
                </p>
            )}
        </Panel>
    )
}