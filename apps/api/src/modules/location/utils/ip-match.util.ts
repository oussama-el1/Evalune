function normalizeIp(ip: string) : string
{
    let trimmed = ip.trim();

    if (trimmed.startsWith('::ffff:'))
        trimmed = trimmed.slice(7)

    else if (trimmed === '::1')
        trimmed = '127.0.0.1'
      
    return trimmed
}


function ipv4ToInt(ip : string) : number | null
{
    if (!ip) return null
    const cleanIp = normalizeIp(ip)

    const parts = cleanIp.split('.')
    if (parts.length !== 4)
        return null

    const octets: number[] = []
    
    for (const part of parts)
    {

        if (!part || !/^\d+$/.test(part)) return null
        const num = Number(part)
        if (num < 0 || num > 255) return null
        octets.push(num)
  }

  const [o0, o1, o2, o3] = octets
  return (((o0 << 24) | (o1 << 16) | (o2 << 8) | o3) >>> 0) //  >>> 0 to unsigned
}


export function isIpInCidr(candidateIp: string, cidr: string): boolean
{
  const [baseIpStr, prefixStr] = cidr.trim().split('/')

  const prefix = prefixStr !== undefined ? Number(prefixStr) : 32

  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32)
    return false

  const candidateInt = ipv4ToInt(candidateIp)

  const baseInt = ipv4ToInt(baseIpStr)

  if (candidateInt === null || baseInt === null)
    return false

  // Prefix 0 matches all addresses (mask 0); otherwise shift left by (32 - prefix)
  const mask = prefix === 0 ? 0 : ((0xFFFFFFFF << (32 - prefix)) >>> 0)

  return ((candidateInt & mask) >>> 0) === ((baseInt & mask) >>> 0)
}


export function evaluateNetworkCheck(clientIp: string | null | undefined, allowedRanges: string[],
): { passed: boolean; failureReason: string | null }
{
  if (!clientIp || clientIp.trim() === '')
    return { passed: false, failureReason: 'Client IP address could not be determined.', }

  if (!allowedRanges || allowedRanges.length === 0)
    return { passed: false, failureReason: 'No permitted network ranges configured for this exam.', }

  const cleanIp = normalizeIp(clientIp)

  const matches = allowedRanges.some((range) => isIpInCidr(cleanIp, range))
  if (matches)
    return { passed: true, failureReason: null }

  return { passed: false, failureReason: 'Your network IP is not within the permitted school network.', }
}
