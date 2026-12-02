const csvTemplate = `type,question,options,correct_options,reference_answer,grading_notes,points,difficulty,partial_credit,tags
qcm_single,What does HTML stand for?,HyperText Markup Language|HighText Machine Language|Hyperlink Text Method,A,,,2,easy,false,web
qcm_multiple,Which of these are programming languages?,Python|Java|HTML|TypeScript,A|B|D,,,3,medium,true,programming
short,What does CPU stand for?,,,Central Processing Unit,Award full points when the answer states Central Processing Unit.,2,easy,false,hardware`

export function downloadCsvTemplate(): void {
    const blob = new Blob([csvTemplate], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = 'evalune-questions-template.csv'
    document.body.append(link)

    try {
        link.click()
    } finally {
        link.remove()
        URL.revokeObjectURL(url)
    }
}
