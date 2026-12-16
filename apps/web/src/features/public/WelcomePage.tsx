import { Navigate } from 'react-router'
import { useSession } from '@/lib/session'
import { landingPath } from '@/features/auth/landing'
import { AudienceSection } from './landing/AudienceSection'
import { FeatureGrid } from './landing/FeatureGrid'
import { HeroSection } from './landing/HeroSection'
import { HowItWorks } from './landing/HowItWorks'
import { FinalCallToAction, PrivacySection } from './landing/PrivacySection'

/* PublicWelcome, route / (US-43). Signed-in users go to their home page (A51).
   Every promise on this page must match docs/features.md. */

export function WelcomePage() {
  const { state } = useSession()
  if (state.status === 'loading') return null
  if (state.status === 'signed-in') return <Navigate to={landingPath(state.session.user)} replace />

  return (
    <div className="lp-page">
      <title>Evalune · Online exams for schools and universities</title>
      <HeroSection />
      <HowItWorks />
      <FeatureGrid />
      <AudienceSection />
      <PrivacySection />
      <FinalCallToAction />
    </div>
  )
}
