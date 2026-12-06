const MAX_CSV_BYTES = 1024 * 1024

export type CsvImport =
  | { kind: 'added'; addresses: string[]; fileName: string }
  | { kind: 'problem'; message: string }

/** Every cell that contains `@`, from any column; headers, names and ids are left out. */
export function addressesFromCsv(text: string): string[] {
  return text
    .split(/[,;\t\r\n]+/)
    .map(cleanCell)
    .filter((cell) => cell.includes('@'))
}

export async function readCsvFile(file: File): Promise<CsvImport> {
  if (!file.name.toLowerCase().endsWith('.csv')) return problem('Choose a .csv file.')
  if (file.size > MAX_CSV_BYTES) return problem('This file is larger than 1 MB.')

  let text: string
  try {
    text = await file.text()
  } catch {
    return problem("This file couldn't be read.")
  }

  const addresses = addressesFromCsv(text)
  if (addresses.length === 0) return problem('No email addresses found in this file.')
  return { kind: 'added', addresses, fileName: file.name }
}

export function addedMessage(result: { addresses: string[]; fileName: string }): string {
  const count = result.addresses.length
  return `${count} ${count === 1 ? 'address' : 'addresses'} added from ${result.fileName}.`
}

function cleanCell(cell: string): string {
  return cell.trim().replace(/^"+|"+$/g, '').trim()
}

function problem(message: string): CsvImport {
  return { kind: 'problem', message }
}
