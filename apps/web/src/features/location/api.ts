export { getLocationRule, updateLocationRule } from '@/features/exam-settings/api'


export function isValidCidr(value: string): boolean
{
  if (typeof value !== 'string') return false

  const parts = value.split('/')

  if (parts.length !== 2) return false

  const [ip, prefixStr] = parts

  if (!/^\d+$/.test(prefixStr)) return false

  if (prefixStr.length > 1 && prefixStr.startsWith('0'))
      return false
  const prefix = Number(prefixStr)
  // Browser-safe version of isIP(ip)
  const isIpv4 =
    /^(\d{1,3}\.){3}\d{1,3}$/.test(ip) && ip.split('.').every((n) => Number(n) >= 0 && Number(n) <= 255)

  if (isIpv4) return prefix >= 0 && prefix <= 32 // IPv4: /0 to /32

  const isIpv6 = ip.includes(':') // or IPv6 format

  if (isIpv6) return prefix >= 0 && prefix <= 128 // IPv6: /0 to /128

  return false
}
export function getCurrentLocation() : Promise<GeolocationPosition>
{
    return new Promise((t , f) => {
        if (!navigator.geolocation)
            return f(new Error('Geolocation is not supported by your browser.'))
        navigator.geolocation.getCurrentPosition((pos) => t(pos) , (err) => f(err) , {enableHighAccuracy : true , timeout : 8000})
    })
}
