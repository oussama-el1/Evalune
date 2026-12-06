/** Options as students saw them in the design: A, B, C… in the frozen order (the ids are internal). */
export function optionLetter(index: number): string {
    return index >= 0 && index < 26 ? String.fromCharCode(65 + index) : String(index + 1)
}
