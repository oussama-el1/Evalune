import { createHmac } from 'node:crypto'

export const ROOM_CODE_PERIOD_SECONDS = 60
export const ROOM_CODE_GRACE_SECONDS = 15


export function generateRoomCode(secret: string, timestampMs: number = Date.now()): string | undefined
{
    if (!secret) return undefined

    const seconds = (timestampMs / 1000); // convert ms to seconds

    const minutes = Math.floor(seconds / ROOM_CODE_PERIOD_SECONDS) // convert seconds to minutes, and round down to the nearest whole minute

    const buffer = Buffer.alloc(8)

    buffer.writeBigInt64BE(BigInt(minutes))

    const hmac = createHmac('sha256',  secret).update(buffer).digest() // digest() the HMAC calculation and returns the result.

    const start = hmac[hmac.length - 1] & 0x0f  // 0x0f in binary is 00001111, which is used to mask the last byte of the HMAC result. This ensures that we only use the last 4 bits of the last byte, which gives us a value between 0 and 15. This value is then used as an index to select a starting point in the HMAC result for generating the room code.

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
  if (cleanCode === generateRoomCode(secret, now))
    return true

  // The projector may have just changed: keep the previous code for a few seconds.
  const secondsIntoPeriod = (now / 1000) % ROOM_CODE_PERIOD_SECONDS
  if (secondsIntoPeriod >= ROOM_CODE_GRACE_SECONDS)
    return false

  return cleanCode === generateRoomCode(secret, now - ROOM_CODE_PERIOD_SECONDS * 1000)
}
