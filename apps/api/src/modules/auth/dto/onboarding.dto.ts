import { Transform } from 'class-transformer'
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator'
import type { OnboardingRequest } from '@evalune/contracts'

export class OnboardingDto implements OnboardingRequest {
  @IsIn(['teacher', 'student'], { message: 'Choose teacher or student.' })
  role!: 'teacher' | 'student'

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Enter your full name.' })
  @IsNotEmpty({ message: 'Enter your full name.' })
  @MaxLength(100, { message: 'Use 100 characters at most.' })
  name?: string
}
