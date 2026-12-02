import {
    Document,
    Packer,
    Paragraph,
    TextRun,
} from 'docx'

function createLine(text: string): Paragraph {
    return new Paragraph({
        children: [
            new TextRun(text),
        ],
    })
}

export async function downloadDocxTemplate(): Promise<void> {
    const docxDocument = new Document({
        sections: [
            {
                children: [
                    new Paragraph({
                        children: [
                            new TextRun({
                                text: 'Evalune question import template',
                                bold: true,
                                size: 32,
                            }),
                        ],
                    }),

                    createLine(''),
                    createLine('1. What is the capital of Morocco? [2 points]'),
                    createLine('Type: qcm_single'),
                    createLine('A) Casablanca'),
                    createLine('B) Rabat'),
                    createLine('C) Marrakech'),
                    createLine('Answer: B'),
                    createLine('Difficulty: easy'),
                    createLine('Partial credit: false'),
                    createLine('Tag: geography'),

                    createLine(''),
                    createLine('2. Which of these are programming languages? [3 points]'),
                    createLine('Type: qcm_multiple'),
                    createLine('A) Python'),
                    createLine('B) Java'),
                    createLine('C) HTML'),
                    createLine('D) TypeScript'),
                    createLine('Answer: A|B|D'),
                    createLine('Difficulty: medium'),
                    createLine('Partial credit: true'),
                    createLine('Tag: programming'),

                    createLine(''),
                    createLine('3. Explain why the sky is blue. [4 points]'),
                    createLine('Type: short'),
                    createLine(
                        'Reference: Sunlight is scattered by air molecules; blue light is scattered the most.',
                    ),
                    createLine(
                        'Grading notes: Award full points when the answer explains that blue light is scattered more than other colours.',
                    ),
                    createLine('Difficulty: medium'),
                    createLine('Partial credit: false'),
                    createLine('Tag: science'),
                ],
            },
        ],
    })

    const blob = await Packer.toBlob(docxDocument)
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = 'evalune-questions-template.docx'
    document.body.append(link)

    try {
        link.click()
    } finally {
        link.remove()
        URL.revokeObjectURL(url)
    }
}
