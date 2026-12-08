import { Unzip, UnzipInflate } from 'fflate'
import { fixDeep } from '../parse/text'

export type Progress = (readBytes: number, totalBytes: number) => void

/** 입력에서 꺼낸 JSON 묶음. names는 모든 항목 경로, json은 .json 항목만(복원된 값). */
export interface JsonBundle {
  names: string[]
  json: Map<string, unknown>
}

/**
 * ZIP을 File.stream() 조각으로 읽어 .json 항목만 압축을 푼다.
 * 사진·영상 항목은 start()를 부르지 않으므로 풀지도, 메모리에 모으지도 않는다.
 */
export async function readJsonEntries(file: Blob, onProgress?: Progress): Promise<JsonBundle> {
  const names: string[] = []
  const json = new Map<string, unknown>()
  const pending: Promise<void>[] = []
  const unzip = new Unzip()
  unzip.register(UnzipInflate) // 무압축(stored) 항목은 fflate가 기본으로 처리한다. 실데이터는 전부 stored다.
  unzip.onfile = (entry) => {
    names.push(entry.name)
    if (!entry.name.toLowerCase().endsWith('.json')) return
    pending.push(
      new Promise((resolve, reject) => {
        const parts: Uint8Array[] = []
        entry.ondata = (err, data, final) => {
          if (err) return reject(err)
          parts.push(data)
          if (!final) return
          try {
            const text = new TextDecoder().decode(concat(parts))
            json.set(entry.name, fixDeep(JSON.parse(text)))
            resolve()
          } catch (e) {
            reject(e)
          }
        }
        entry.start()
      }),
    )
  }

  const reader = file.stream().getReader()
  let read = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    unzip.push(value)
    read += value.length
    onProgress?.(read, file.size)
  }
  unzip.push(new Uint8Array(0), true)
  await Promise.all(pending)
  return { names, json }
}

/**
 * 올린 파일들을 하나의 JSON 묶음으로 합친다. 진행률은 전체 파일 크기 합 기준이다.
 * 같은 경로가 두 번 나오면 먼저 읽은 것을 쓴다.
 * shortcut: ZIP만 읽는다. 낱개 JSON·계정 섞임·입력 오류 분류는 #14에서 붙인다.
 */
export async function readInputs(files: File[], onProgress?: Progress): Promise<JsonBundle> {
  const zips = files.filter((f) => f.name.toLowerCase().endsWith('.zip'))
  const total = zips.reduce((n, f) => n + f.size, 0)
  const out: JsonBundle = { names: [], json: new Map() }
  let done = 0
  for (const f of zips) {
    const { names, json } = await readJsonEntries(f, onProgress && ((r) => onProgress(done + r, total)))
    done += f.size
    out.names.push(...names)
    for (const [k, v] of json) if (!out.json.has(k)) out.json.set(k, v)
  }
  return out
}

function concat(parts: Uint8Array[]): Uint8Array {
  if (parts.length === 1) return parts[0]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}
