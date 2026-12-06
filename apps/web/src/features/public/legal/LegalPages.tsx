import { LegalDocument } from './LegalDocument'
import { privacyIntro, privacySections } from './privacyPolicy'
import { termsIntro, termsSections } from './termsOfService'

/** LegalPrivacyPolicy, route /privacy (US-43). */
export function PrivacyPolicyPage() {
  return <LegalDocument title="Privacy Policy" intro={privacyIntro} sections={privacySections} />
}

/** LegalTermsOfService, route /terms (US-43). */
export function TermsOfServicePage() {
  return <LegalDocument title="Terms of Service" intro={termsIntro} sections={termsSections} />
}
