import { AttemptStatus, ExamType } from "@evalune/contracts";
import { LocationCheck, LocationRule } from "../../../generated/prisma/client";

export interface LocationCheckAttempt {
  id: string;
  examId: string;
  exam: {
    locationRule: {
      mapEnabled: boolean;
      centerLat: unknown;
      centerLng: unknown;
      radiusM: number | null;
      networkEnabled: boolean;
      ipRanges: string[];
      roomCodeEnabled: boolean;
      roomCodeSecret: string | null;
    } | null;
  };
}
