export type FileReadProgress = (progress: number) => void

export function readFileAsText(file: File, onProgress: FileReadProgress): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader()

        reader.onprogress = (event) => {
            if (event.lengthComputable) {
                onProgress(event.loaded / event.total)
            }
        }
        reader.onerror = () => reject(new Error('Unable to read the file.'))
        reader.onload = () => {
            onProgress(1)
            resolve(String(reader.result ?? ''))
        }
        reader.readAsText(file)
    })
}

export function readFileAsArrayBuffer(file: File, onProgress: FileReadProgress): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader()

        reader.onprogress = (event) => {
            if (event.lengthComputable) {
                onProgress(event.loaded / event.total)
            }
        }
        reader.onerror = () => reject(new Error('Unable to read the file.'))
        reader.onload = () => {
            if (!(reader.result instanceof ArrayBuffer)) {
                reject(new Error('Unable to read the file.'))
                return
            }

            onProgress(1)
            resolve(reader.result)
        }
        reader.readAsArrayBuffer(file)
    })
}
