import { useEffect, useState } from 'react'
import { Button, Field, Icon, Input, Notice, Panel, Switch, cx } from '@evalune/ui'
import { MapRadius } from '@/features/location'
import { useToast } from '@/components/toast/ToastProvider'
import { ApiError } from '@/lib/api'
import { getLocationRule, updateLocationRule } from './api'
import { getCurrentLocation, isValidCidr } from '../location/api'
import { useParams } from 'react-router'

export interface TeacherExamWizardLocationProps {
  examId: string
  onNext?: () => void
  onBack?: () => void
  readOnly?: boolean
}

export function TeacherExamLocationPage() {
  const { examId } = useParams()
  if (!examId) return null

  return <TeacherExamWizardLocation examId={examId} />
}

export function TeacherExamWizardLocation({
  examId,
  onNext,
  onBack,
  readOnly = false,
}: TeacherExamWizardLocationProps) {
  const toast = useToast()

  // Layer 1: Geofence Map State
  const [mapEnabled, setMapEnabled] = useState(true)
  const [locationName, setLocationName] = useState('')
  const [radiusM, setRadiusM] = useState(150)
  const [centerLat, setCenterLat] = useState<number | null>(null)
  const [centerLng, setCenterLng] = useState<number | null>(null)
  const [locPermissionDenied, setLocPermissionDenied] = useState(false)
  const [isLocating, setIsLocating] = useState(false)
  // Layer 2: School Network State
  const [networkEnabled, setNetworkEnabled] = useState(false)
  const [ipRange, setIpRange] = useState('')

  // Layer 3: Rotating Room Code State
  const [roomCodeEnabled, setRoomCodeEnabled] = useState(true)

  // Async States
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

   useEffect(() => {
        let cancelled = false;
        async function fetchRules()
        {
            try
            {
                setIsLoading(true)
                setErrorMessage(null)
                const rules = await getLocationRule(examId);
                if (rules)
                {
                    if (rules.centerLat != null) setCenterLat(rules.centerLat)
                    if (rules.centerLng != null) setCenterLng(rules.centerLng)
                    setMapEnabled(Boolean(rules.mapEnabled))
                    if (rules.radiusM != null) setRadiusM(rules.radiusM)
                    setNetworkEnabled(Boolean(rules.networkEnabled))
                    if (rules.ipRanges && rules.ipRanges.length > 0) setIpRange(rules.ipRanges.join(', '))
                    setRoomCodeEnabled(Boolean(rules.roomCodeEnabled))
                }
            }
            catch (err)
            {
                if (!cancelled && err instanceof ApiError && err.status !== 404)
                        setErrorMessage(err.message || 'Could not load location settings')
            }
            finally
            {
                if (!cancelled)
                    setIsLoading(false)
            }
        }
        if (examId)
            fetchRules()
        else
            setIsLoading(false)
        return () => {cancelled = true}

    }, [examId])

  // Multi-issue validation
  const parsedIps = ipRange.split(/[\s,]+/).map((it) => it.trim()).filter(Boolean)
  const isIpValid = parsedIps.length > 0 && parsedIps.every((cidr) => isValidCidr(cidr))
  const validationErrors: string[] = []

  // at least one rule
  if (!mapEnabled && !networkEnabled && !roomCodeEnabled)
    validationErrors.push('Choose at least one location method.')

  if (mapEnabled && (centerLat == null || centerLng == null))
      validationErrors.push('Please capture the exam location coordinates.')

  // valid ip
  if (networkEnabled && !isIpValid)
    validationErrors.push('Enter the school IP as an address or CIDR range, for example 193.62.18.0/24.')


  const nextDisabled = validationErrors.length > 0 || isLoading || isSaving

  // Geolocation detector

  async function handleUseCurrentLocation()
  {
    setIsLocating(true)
    setLocPermissionDenied(false)

    try
    {

        const pos = await getCurrentLocation()
            setCenterLat(pos.coords.latitude)
            setCenterLng(pos.coords.longitude)
            setLocPermissionDenied(false)
            toast.show({
              tone: 'info',
              title: 'Coordinates captured',
              body: `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`,
            })
    }
    catch (err)
    {
        setLocPermissionDenied(true)
    }
    setIsLocating(false)
  }

  // Save handler
  async function handleSave() {
    if (readOnly) {
      onNext?.()
      return
    }

    if (validationErrors.length > 0) return

    setIsSaving(true)
    setErrorMessage(null)

    try {
      await updateLocationRule(examId, {
        mapEnabled,
        centerLat: mapEnabled ? centerLat : null,
        centerLng: mapEnabled ? centerLng : null,
        radiusM: mapEnabled ? radiusM : null,
        networkEnabled,
        ipRanges: networkEnabled ?  parsedIps : [],
        roomCodeEnabled,
      })

      toast.show({
        tone: 'success',
        title: 'Location rule saved',
        body: 'On-site verification settings have been updated.',
      })

      onNext?.()
    }
    catch (err)
    {
      const msg = err instanceof ApiError ? err.message : 'Failed to save location rule'
      setErrorMessage(msg)
      toast.show({ tone: 'error', title: 'Save failed', body: msg })
    }
    setIsSaving(false)
  }

  return (
    <div className="max-w-4xl space-y-6">
      {/* Top Recommendation Notice */}
      <Notice tone="info" title="Recommended: map area plus room code">
        The map check confirms students are near the building; the rotating code confirms they are in the room. Exact positions are never stored, only pass/fail and distance.
      </Notice>

      {/* Validation Issues Alert */}
      {validationErrors.length > 0 && (
        <Notice tone="error" title={`${validationErrors.length} issue${validationErrors.length > 1 ? 's' : ''} to fix before continuing`}>
          <ul className="list-disc pl-5 space-y-1">
            {validationErrors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </Notice>
      )}

      {/* Global API Error */}
      {errorMessage && (
        <Notice tone="error" title="Unable to save location settings">
          {errorMessage}
        </Notice>
      )}

      {/* Panel 1: Map Area */}
      <Panel
        title="Map area"
        actions={
          <Switch
            checked={mapEnabled}
            disabled={readOnly || isLoading}
            onChange={setMapEnabled}
            label="Use map area"
          />
        }
      >
        <div className={cx('grid gap-6 lg:grid-cols-[1fr_260px]', !mapEnabled && 'opacity-40 pointer-events-none')}>
          <MapRadius radius={radiusM} locationName={locationName} />

          <div className="space-y-4">
            <Field label="Location">
              <Input
                id="ad"
                value={locationName}
                disabled={readOnly || isLoading}
                placeholder="e.g. Hartley Building, Campus"
                onChange={(e) => setLocationName(e.target.value)}
              />
            </Field>

            <Button
              size="sm"
              icon="target"
              loading={isLocating}
              disabled={readOnly || isLoading}
              onClick={handleUseCurrentLocation}
            >
              {isLocating ? 'Detecting position...' : 'Use my current location'}
            </Button>

            {locPermissionDenied && (
              <p className="flex gap-1 text-meta text-oxide">
                <Icon name="alert" size={13} className="mt-0.5 shrink-0" />
                Location permission was denied in your browser. Search for the address instead.
              </p>
            )}

            <Field
              label={`Radius · ${radiusM} m`}
              hint="50–500 m. Larger radii tolerate poor indoor GPS."
            >
              <input
                type="range"
                min={50}
                max={500}
                step={10}
                value={radiusM}
                disabled={readOnly || isLoading}
                onChange={(e) => setRadiusM(Number(e.target.value))}
                className="w-full accent-[var(--evergreen)]"
                aria-label="Radius in metres"
              />
            </Field>
          </div>
        </div>
      </Panel>

      {/* Panel 2: School Network */}
      <Panel
        title="School network"
        actions={
          <Switch
            checked={networkEnabled}
            disabled={readOnly || isLoading}
            onChange={setNetworkEnabled}
            label="Use school network"
          />
        }
      >
        <div className={cx('max-w-md', !networkEnabled && 'opacity-40 pointer-events-none')}>
          <Field
            label="Allowed public IP or range"
            hint="Ask IT for the campus egress range."
            error={networkEnabled && !isIpValid ? 'Each entry must be a valid IPv4 CIDR block.' : undefined}
          >
            <Input
              id="ip"
              placeholder="e.g. 193.62.18.0/24, 10.0.0.0/16"
              value={ipRange}
              disabled={readOnly || isLoading}
              invalid={networkEnabled && !isIpValid}
              onChange={(e) => setIpRange(e.target.value)}
              className="font-mono"
            />
          </Field>
        </div>
      </Panel>

      {/* Panel 3: Rotating Room Code */}
      <Panel
        title="Rotating room code"
        actions={
          <Switch
            checked={roomCodeEnabled}
            disabled={readOnly || isLoading}
            onChange={setRoomCodeEnabled}
            label="Use room code"
          />
        }
      >
        <p className="text-[14px] text-muted">
          A 6-digit code shown on the projector changes every 60 seconds. Students type it in the lobby.
        </p>
      </Panel>

      {/* Footer Navigation Bar */}
      <div className="flex items-center justify-between border-t border-line pt-5">
        <Button
          icon="chevronL"
          disabled={!onBack || isSaving}
          onClick={onBack}
        >
          Back
        </Button>
        <span className="text-meta text-muted tnum font-mono">Step 9 of 11</span>
        <Button
          variant="primary"
          iconRight="chevronR"
          loading={isSaving}
          disabled={nextDisabled}
          onClick={handleSave}
        >
          Next
        </Button>
      </div>
    </div>
  )
}
