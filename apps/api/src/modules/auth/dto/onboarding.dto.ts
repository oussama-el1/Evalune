import { IsIn, IsOptional } from 'class-validator'
import type { OnboardingRequest } from '@evalune/contracts'
import { IsNameField } from './is-name-field.decorator'

export class OnboardingDto implements OnboardingRequest {
  @IsIn(['teacher', 'student'], { message: 'Choose teacher or student.' })
  role!: 'teacher' | 'student'

  @IsOptional()
  @IsNameField()
  name?: string
}
