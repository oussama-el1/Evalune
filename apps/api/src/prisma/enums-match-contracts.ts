// Fails `pnpm typecheck` when a Prisma enum and its copy in @evalune/contracts differ, so the web
// app and the API can never disagree on a status name (docs/database.md#enumerations).
// Nothing here runs: it only holds types.
import type * as Contracts from '@evalune/contracts'
import type { $Enums } from '../generated/prisma/client'

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false

type EnumsMatchContracts = {
  PlatformRole: Same<$Enums.PlatformRole, Contracts.PlatformRole>
  UserStatus: Same<$Enums.UserStatus, Contracts.UserStatus>
  AuthTokenType: Same<$Enums.AuthTokenType, Contracts.AuthTokenType>
  OAuthProvider: Same<$Enums.OAuthProvider, Contracts.OAuthProvider>
  OrganizationStatus: Same<$Enums.OrganizationStatus, Contracts.OrganizationStatus>
  MembershipRole: Same<$Enums.MembershipRole, Contracts.MembershipRole>
  OrganizationInvitationStatus: Same<$Enums.OrganizationInvitationStatus, Contracts.OrganizationInvitationStatus>
  InvitationSource: Same<$Enums.InvitationSource, Contracts.InvitationSource>
  ExamInvitationStatus: Same<$Enums.ExamInvitationStatus, Contracts.ExamInvitationStatus>
  NotificationCategory: Same<$Enums.NotificationCategory, Contracts.NotificationCategory>
  FilePurpose: Same<$Enums.FilePurpose, Contracts.FilePurpose>
  QuestionType: Same<$Enums.QuestionType, Contracts.QuestionType>
  Difficulty: Same<$Enums.Difficulty, Contracts.Difficulty>
  ExamType: Same<$Enums.ExamType, Contracts.ExamType>
  ExamStatus: Same<$Enums.ExamStatus, Contracts.ExamStatus>
  ResultsVisibility: Same<$Enums.ResultsVisibility, Contracts.ResultsVisibility>
  AttemptStatus: Same<$Enums.AttemptStatus, Contracts.AttemptStatus>
  SubmitReason: Same<$Enums.SubmitReason, Contracts.SubmitReason>
  ImportFormat: Same<$Enums.ImportFormat, Contracts.ImportFormat>
  ImportStatus: Same<$Enums.ImportStatus, Contracts.ImportStatus>
  ImportParser: Same<$Enums.ImportParser, Contracts.ImportParser>
  ImportRowStatus: Same<$Enums.ImportRowStatus, Contracts.ImportRowStatus>
  AiSuggestionStatus: Same<$Enums.AiSuggestionStatus, Contracts.AiSuggestionStatus>
  SimilarityStatus: Same<$Enums.SimilarityStatus, Contracts.SimilarityStatus>
  ExportFormat: Same<$Enums.ExportFormat, Contracts.ExportFormat>
  ExportStatus: Same<$Enums.ExportStatus, Contracts.ExportStatus>
  SecurityLevel: Same<$Enums.SecurityLevel, Contracts.SecurityLevel>
  ViolationRule: Same<$Enums.ViolationRule, Contracts.ViolationRule>
  IntegrityEventType: Same<$Enums.IntegrityEventType, Contracts.IntegrityEventType>
  IntegritySeverity: Same<$Enums.IntegritySeverity, Contracts.IntegritySeverity>
  IntegrityDecisionType: Same<$Enums.IntegrityDecisionType, Contracts.IntegrityDecisionType>
  IntegrityCaseSource: Same<$Enums.IntegrityCaseSource, Contracts.IntegrityCaseSource>
  IntegrityCaseStatus: Same<$Enums.IntegrityCaseStatus, Contracts.IntegrityCaseStatus>
  LocationMethod: Same<$Enums.LocationMethod, Contracts.LocationMethod>
  LocationCheckKind: Same<$Enums.LocationCheckKind, Contracts.LocationCheckKind>
}

// On an error, the line of the enum that differs reports "'true' is not assignable to 'false'".
export const enumsMatchContracts: EnumsMatchContracts = {
  PlatformRole: true,
  UserStatus: true,
  AuthTokenType: true,
  OAuthProvider: true,
  OrganizationStatus: true,
  MembershipRole: true,
  OrganizationInvitationStatus: true,
  InvitationSource: true,
  ExamInvitationStatus: true,
  NotificationCategory: true,
  FilePurpose: true,
  QuestionType: true,
  Difficulty: true,
  ExamType: true,
  ExamStatus: true,
  ResultsVisibility: true,
  AttemptStatus: true,
  SubmitReason: true,
  ImportFormat: true,
  ImportStatus: true,
  ImportParser: true,
  ImportRowStatus: true,
  AiSuggestionStatus: true,
  SimilarityStatus: true,
  ExportFormat: true,
  ExportStatus: true,
  SecurityLevel: true,
  ViolationRule: true,
  IntegrityEventType: true,
  IntegritySeverity: true,
  IntegrityDecisionType: true,
  IntegrityCaseSource: true,
  IntegrityCaseStatus: true,
  LocationMethod: true,
  LocationCheckKind: true,
}
