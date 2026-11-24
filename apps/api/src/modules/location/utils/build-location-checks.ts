import { LocationCheckRequest } from "@evalune/contracts";
import { Attempt, LocationCheck, Prisma } from "../../../generated/prisma/client";
import { LocationCheckAttempt } from "../interface/interfaces";
import { evaluateGeofence } from "./geo-distance.util";
import { evaluateNetworkCheck } from "./ip-match.util";
import { verifyRoomCode } from "./room-code.utils";







export function buildLocationChecks(attempt : LocationCheckAttempt, dto: LocationCheckRequest, clientIp: string,): Prisma.LocationCheckUncheckedCreateInput[]
{
    const checks: Prisma.LocationCheckUncheckedCreateInput[] = [];

    const rule  = attempt.exam.locationRule!;
    const date = new Date(Date.now())

    if (rule.mapEnabled)
    {
        if (rule.mapEnabled && rule.centerLat !== null && rule.centerLng !== null && rule.radiusM !== null)
            {
                const  geoResult =  evaluateGeofence(dto.lat ?? null , dto.lng ?? null , dto.accuracyM ?? null, Number(rule.centerLat), Number(rule.centerLng), rule.radiusM!)
                 checks.push(
                        {
                            attemptId : attempt.id ,
                            examId : attempt.examId,
                            method  : 'map_area',
                            kind : 'initial',
                            passed : geoResult.passed,
                            distanceM : geoResult.distanceM,
                            accuracyM : dto.accuracyM != null ? Math.round(dto.accuracyM) : null,
                            failureReason: geoResult.failureReason,
                            checkedAt : date
                        })
                }
            }
            if (rule.networkEnabled)
            {
                const netResult = evaluateNetworkCheck(clientIp, rule.ipRanges)
                checks.push(
                    {
                            attemptId : attempt.id ,
                            examId : attempt.examId,
                            method  : 'school_network',
                            kind : 'initial',
                            passed : netResult.passed,
                            distanceM : null,
                            accuracyM : null,
                            failureReason: netResult.failureReason,
                            checkedAt : date
                    })
            }
            if (rule.roomCodeEnabled)
            {
                const secret = attempt.exam.locationRule?.roomCodeSecret
                let roomPassed = false
                let roomFailureReason: string | null = null
                 if (!dto.roomCode || dto.roomCode.trim() === '') {
                    roomPassed = false
                    roomFailureReason = 'Room code is required.'
                } else if (!secret) {
                    roomPassed = false
                    roomFailureReason = 'Room code is not configured on this exam.'
                } else {
                    roomPassed = verifyRoomCode(dto.roomCode, secret)
                    roomFailureReason = roomPassed ? null : 'Invalid or expired room code.'
                }
                checks.push(
                    {
                            attemptId : attempt.id ,
                            examId : attempt.examId,
                            method  : 'room_code',
                            kind : 'initial',
                            passed : roomPassed,
                            distanceM : null,
                            accuracyM : null,
                            failureReason: roomFailureReason,
                            checkedAt : date
                    })
            }
        return checks;
}
