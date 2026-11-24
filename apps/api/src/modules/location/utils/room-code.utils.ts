import { createHmac } from 'crypto'

export const ROOM_CODE_PERIOD_SECONDS = 60


export function generateRoomCode(secret: string, timestampMs: number = Date.now()): string | undefined
{
    if (!secret) return undefined
    const seconds = (timestampMs / 1000);
    const minutes = Math.floor(seconds / ROOM_CODE_PERIOD_SECONDS)
    const buffer = Buffer.alloc(8)

    buffer.writeBigInt64BE(BigInt(minutes))

    const hmac = createHmac('sha256',  secret).update(buffer).digest() // digest() the HMAC calculation and returns the result.

    const start = hmac[hmac.length - 1] & 0x0f

    const binary = hmac.readUInt32BE(start) & 0x7fffffff // force the first sign bit to 0 (we only need unsigned integer)

    const res = String(binary % 1_000_000)


    return res.padStart(6, '0') // auto check the lenght then pad if < 6
}


export function verifyRoomCode(submittedCode: string, secret: string): boolean
{
  if (!secret) return false
  
  const cleanCode = submittedCode.replace(/\s+/g, '') // \s match space chars
  if (!cleanCode)
        return false

  const now = Date.now()

  const currentCode = generateRoomCode(secret, now)

  const previousCode = generateRoomCode(secret, now - 60 * 1000)

  return cleanCode === currentCode || cleanCode === previousCode
}
