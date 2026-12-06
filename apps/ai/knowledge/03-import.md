# Importing questions from a file

## Importing questions from DOCX or CSV

In an exam's Add questions step, choose Import DOCX or Import CSV and upload the file: up to 10 MB and at most 200 questions. A template for each format can be downloaded from the same page. The file is read in your browser and you see a preview. Nothing is saved until you press Save questions. PDF files are not accepted, and there is no AI reading of files: the file must follow the template.

## The import preview: OK, Check and Error

Each imported question is marked. OK: ready to save. Check: it can be saved, but something was filled in or looks odd, for example a DOCX question without points (counted as 1 point), two options with the same text, the same question twice, a gap in the numbering, or a reference answer on a choice question (left out). Error: it cannot be saved yet, for example no correct answer, an answer letter that is not an option, or a short answer without a reference answer. Each row says why.

## Fixing questions before saving an import

In the preview you can edit any question with the same form as the question editor, delete it, or add a question. Partial credit and grading notes are set here too. Save questions becomes possible when no question is in Error. Saving adds the questions to your question bank and to the end of the exam, all at once or not at all. The preview stays in the browser tab until you save, so leaving the step does not lose it. Publishing the exam is a separate step.

## CSV import columns

The first line names the columns, in any order and letter case. type and question are required; an unknown column refuses the file. type is qcm_single, qcm_multiple or short. option_a to option_f hold the options of a choice question. correct gives the correct letters, for example A or A;C. reference_answer is required for short answers. points is optional (default 1). tags are separated by semicolons. difficulty is easy, medium or hard (default medium).

## DOCX import format

Number each question yourself, for example "1. What is the capital of Morocco? [2 points]". Put options on their own lines as A), B), C), and the answer on a line "Answer: B" (use "Answer: A;C" for several answers). For a short answer, add "Type: short" and "Reference: ..." lines. Optional lines: Type:, Difficulty: and Tags: (separated by semicolons). Word's automatic list numbering is not read: type the numbers. Lines before question 1, such as a title, are skipped. A file in which no numbered question is found is refused with a link to the template.
