import { downloadBlob } from './download'

/** The columns and examples of docs/features.md. Lists inside a cell use ";". */
export const CSV_TEMPLATE = [
  'type,question,option_a,option_b,option_c,option_d,option_e,option_f,correct,reference_answer,points,tags,difficulty',
  'qcm_single,What is the capital of Morocco?,Casablanca,Rabat,Marrakech,,,,B,,2,geography;capitals,easy',
  'qcm_multiple,Which of these are programming languages?,Python,Java,HTML,TypeScript,,,A;B;D,,3,programming,medium',
  'short,Explain why the sky is blue.,,,,,,,,"Sunlight is scattered by air molecules; blue light is scattered the most.",4,physics,hard',
].join('\n')

export function downloadCsvTemplate(): void {
  downloadBlob(new Blob([CSV_TEMPLATE], { type: 'text/csv' }), 'evalune-questions-template.csv')
}
