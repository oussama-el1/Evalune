import { Icon, Panel } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import type { PublicationCheck } from '../results-types'

interface PublicationChecklistProps {
    checks: PublicationCheck[]
}

function itemClassName(check: PublicationCheck): string {
    if (check.complete) return 'publication-checklist__item'
    if (!check.blocking) return 'publication-checklist__item publication-checklist__item--warning'
    return 'publication-checklist__item publication-checklist__item--incomplete'
}

function iconName(check: PublicationCheck) {
    if (check.complete) return 'check' as const
    return check.blocking ? 'x' as const : 'alert' as const
}

export function PublicationChecklist({ checks }: PublicationChecklistProps) {
    // Fix the blockers first; a warning (similar answers) comes after.
    const firstAction =
        checks.find((check) => !check.complete && check.blocking && check.targetUrl) ??
        checks.find((check) => !check.complete && check.targetUrl)

    const fixLabel = firstAction ? `Fix: ${firstAction.label}` : ''

    return (
        <Panel
            title="Before publishing"
            actions={firstAction?.targetUrl && (
                <LinkButton size="sm" to={firstAction.targetUrl} className="publication-checklist__header-action">
                    {fixLabel}
                </LinkButton>
            )}
        >
            <ul className="publication-checklist">
                {checks.map((check) => (
                    <li
                        key={check.id}
                        className={itemClassName(check)}
                    >
                        <Icon
                            name={iconName(check)}
                            size={16}
                        />
                        <span>
                            {check.label}
                            {!check.complete && !check.blocking && ' (recommended, does not block)'}
                        </span>
                    </li>
                ))}
            </ul>

            {firstAction?.targetUrl && (
                <div className="publication-checklist__action">
                    <LinkButton
                        size="sm"
                        to={firstAction.targetUrl}
                    >
                        {fixLabel}
                    </LinkButton>
                </div>
            )}
        </Panel>
    )
}
