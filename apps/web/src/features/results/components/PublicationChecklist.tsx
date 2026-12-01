import { Icon, Panel } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import type { PublicationCheck } from '../results-types'

interface PublicationChecklistProps {
    checks: PublicationCheck[]
}

export function PublicationChecklist({checks}: PublicationChecklistProps) {
    const firstIncompleteCheck = checks.find((check) => {
        return !check.complete && check.targetUrl
    })

    return (
        <Panel title="Before publishing">
            <ul className="publication-checklist">
                {checks.map((check) => (
                    <li
                        key={check.id}
                        className={
                            check.complete
                                ? 'publication-checklist__item'
                                : 'publication-checklist__item publication-checklist__item--incomplete'
                        }
                    >
                        <Icon
                            name={check.complete ? 'check' : 'x'}
                            size={16}
                        />
                        <span>{check.label}</span>
                    </li>
                ))}
            </ul>

            {firstIncompleteCheck?.targetUrl && (
                <div className="publication-checklist__action">
                    <LinkButton
                        size="sm"
                        to={firstIncompleteCheck.targetUrl}
                    >
                        Go to grading
                    </LinkButton>
                </div>
            )}
        </Panel>
    )
}
