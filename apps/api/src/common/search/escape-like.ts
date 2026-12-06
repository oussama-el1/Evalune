/**
 * Makes `%`, `_` and `\` plain characters in a LIKE pattern.
 */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (character) => `\\${character}`)
}
