import { Document, Packer, Paragraph, TextRun } from 'docx'
import { downloadBlob } from './download'

/** The template of docs/features.md, with one multiple-choice example and the optional lines. */
export const DOCX_TEMPLATE_LINES = [
  '1. What is the capital of Morocco? [2 points]',
  'A) Casablanca',
  'B) Rabat',
  'C) Marrakech',
  'Answer: B',
  '',
  '2. Which of these are programming languages? [3 points]',
  'A) Python',
  'B) Java',
  'C) HTML',
  'D) TypeScript',
  'Answer: A;B;D',
  'Difficulty: medium',
  'Tags: programming',
  '',
  '3. Explain why the sky is blue. [4 points]',
  'Type: short',
  'Reference: Sunlight is scattered by air molecules; blue light is scattered the most.',
]

const GUIDE = [
  'Number every question yourself ("1.", "2.") and put its points in brackets.',
  'Options are lettered A) to F). "Answer:" gives the correct letters; separate several with ";".',
  'Short answers need "Type: short" and a "Reference:" line. "Difficulty:" and "Tags:" lines are optional.',
]

export async function downloadDocxTemplate(): Promise<void> {
  const title = new Paragraph({ children: [new TextRun({ text: 'Evalune question import template', bold: true, size: 32 })] })
  const lines = [...GUIDE, '', ...DOCX_TEMPLATE_LINES].map((text) => new Paragraph({ children: [new TextRun(text)] }))
  const document = new Document({ sections: [{ children: [title, ...lines] }] })
  downloadBlob(await Packer.toBlob(document), 'evalune-questions-template.docx')
}
