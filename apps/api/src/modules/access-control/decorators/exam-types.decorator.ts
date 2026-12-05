import type { ExamType } from "@evalune/contracts";
import { SetMetadata } from '@nestjs/common'



export const EXAM_TYPES_KEY = 'exam_types'


export const TypeOfExam = (...types : ExamType[]) => {
    
    return SetMetadata(EXAM_TYPES_KEY , types) 
}


