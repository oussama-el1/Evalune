import { BlockList, isIP } from 'node:net'

type AddressFamily = 'ipv4' | 'ipv6'

type ParsedAddress = {
  address: string
  family: AddressFamily
}

type ParsedCidr = ParsedAddress & {
  prefix: number
}

const mappedIpv4Addresses = new BlockList()
mappedIpv4Addresses.addSubnet('::ffff:0.0.0.0', 96, 'ipv6')

export function isValidCidr(value: unknown): value is string {
  return parseCidr(value) !== null
}

export function isIpInCidr(candidateIp: string, cidr: string): boolean
{
  const candidate = parseCandidate(candidateIp)

  const range = parseCidr(cidr) // the cidr is the server-defined network range that we want to check against

  if (!candidate || !range || candidate.family !== range.family) return false

  const blockList = new BlockList()
  try {
    blockList.addSubnet(range.address, range.prefix, range.family)
    return blockList.check(candidate.address, candidate.family)
  } catch {
    return false
  }
}

export function evaluateNetworkCheck(clientIp: string | null | undefined, allowedRanges: string[],): { passed: boolean; failureReason: string | null }
{
  if (!clientIp || clientIp.trim() === '')
    return { passed: false, failureReason: 'Client IP address could not be determined.' }

  if (!allowedRanges || allowedRanges.length === 0)
    return { passed: false, failureReason: 'No permitted network ranges configured for this exam.' }


  const matches = allowedRanges.some((range) => isIpInCidr(clientIp, range))
  if (matches) return { passed: true, failureReason: null }

  return { passed: false, failureReason: 'Your network IP is not within the permitted school network.' }
}

function parseCandidate(value: unknown): ParsedAddress | null 
{
  if (typeof value !== 'string') return null

    const address = value.trim()

  if (address === '' || address.includes('%')) 
      return null

  const version = isIP(address)

  if (version === 4) return { address, family: 'ipv4' }
  if (version !== 6) return null

  const mapped = mappedIpv4ToEmbedded(address)

  return mapped ? { address: mapped, family: 'ipv4' } : { address, family: 'ipv6' }
}

function parseCidr(value: unknown): ParsedCidr | null
{
  if (typeof value !== 'string' || value.trim() !== value || value.includes('%'))
      return null

  const parts = value.split('/')
  if (parts.length !== 2)
      return null

  const [address, prefixText] = parts

  if (!address || !/^\d+$/.test(prefixText))
      return null

  if (prefixText.length > 1 && prefixText.startsWith('0'))
      return null

  const version = isIP(address)

  if (version !== 4 && version !== 6)
      return null
  if (version === 6 && mappedIpv4ToEmbedded(address)) // we don't support IPv6 CIDR ranges that are actually mapped IPv4 addresses
      return null

  const prefix = Number(prefixText)
  const family: AddressFamily = version === 4 ? 'ipv4' : 'ipv6'

  const maximumPrefix = family === 'ipv4' ? 32 : 128

  if (!Number.isInteger(prefix) || prefix < 0 || prefix > maximumPrefix)
      return null

  return { address, family, prefix }
}

function mappedIpv4ToEmbedded(address: string): string | null
{
  if (!mappedIpv4Addresses.check(address, 'ipv6'))
      return null

  const finalColon = address.lastIndexOf(':')

  const dottedSuffix = address.slice(finalColon + 1)

  if (isIP(dottedSuffix) === 4)
      return dottedSuffix

  const groups = address.split(':')

  const high = Number.parseInt(groups.at(-2) ?? '', 16)
  const low = Number.parseInt(groups.at(-1) ?? '', 16)
  if (!Number.isInteger(high) || !Number.isInteger(low))
    return null

  return [high >>> 8, high & 0xff, low >>> 8, low & 0xff].join('.') // 0xff is 255 which its binary representation is 11111111, so we can use it to get the last 8 bits of the number using bitwise AND operation
}
