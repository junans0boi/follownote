import { Unzip, UnzipInflate } from 'fflate'
import { parseExport } from '../parse/export'
import { fixDeep } from '../parse/text'
import { FACEBOOK_TOP, NEEDS_PATH } from './classify'

export type Progress = (readBytes: number, totalBytes: number) => void

/** 입력에서 꺼낸 JSON 묶음. names는 모든 항목 경로, json은 .json 항목만(복원된 값). */
export interface JsonBundle {
  names: string[]
  json: Map<string, unknown>
}

/** ZIP 끝이 잘렸거나 ZIP이 아니어서 읽을 수 없다. 다른 브라우저로 다시 받으라고 안내한다. */
export class CorruptZipError extends Error {
  name = 'CorruptZipError'
}

/** 서로 다른 계정의 내 정보 파일이 섞였다. 분석하지 않는다. */
export class MixedAccountsError extends Error {
  name = 'MixedAccountsError'
}

/**
 * ZIP을 File.stream() 조각으로 읽어 .json 항목만 압축을 푼다.
 * 사진·영상 항목은 start()를 부르지 않으므로 풀지도, 메모리에 모으지도 않는다.
 * 끝 표시(EOCD)가 없거나, 읽다가 오류가 나거나, 항목이 0개면 CorruptZipError를 던진다.
 */
export async function readJsonEntries(file: Blob, onProgress?: Progress): Promise<JsonBundle> {
  // 스트림을 다 읽기 전에 끝이 잘린 파일을 잡는다. EOCD는 마지막 22바이트 + 주석(최대 65535) 안에 있다.
  if (!hasEocd(new Uint8Array(await file.slice(-65557).arrayBuffer()))) throw new CorruptZipError('ZIP 끝 표시 없음')
  const names: string[] = []
  const json = new Map<string, unknown>()
  const pending: Promise<void>[] = []
  try {
    const unzip = new Unzip()
    unzip.register(UnzipInflate) // 무압축(stored) 항목은 fflate가 기본으로 처리한다. 실데이터는 전부 stored다.
    unzip.onfile = (entry) => {
      names.push(entry.name)
      if (!entry.name.toLowerCase().endsWith('.json')) return
      const p = new Promise<void>((resolve, reject) => {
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
      })
      p.catch(() => {}) // 거부는 아래 Promise.all에서 받는다. 그 전까지 미처리 거부 경고를 막는다.
      pending.push(p)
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
  } catch (e) {
    throw new CorruptZipError('ZIP을 읽는 중 오류', { cause: e })
  }
  if (names.length === 0) throw new CorruptZipError('항목 없음')
  return { names, json }
}

/**
 * ZIP을 풀어 받은 낱개 JSON 파일을 읽는다. 경로가 없으니 키는 파일 이름이다.
 * 대화 파일(message_N.json)은 경로 없이 구분할 수 없어 names에만 넣고 읽지 않는다.
 * 읽을 수 없는 JSON도 names에만 남긴다.
 */
export async function readLooseFiles(files: File[]): Promise<JsonBundle> {
  const out: JsonBundle = { names: [], json: new Map() }
  for (const f of files) {
    out.names.push(f.name)
    if (NEEDS_PATH.test(f.name) || out.json.has(f.name)) continue
    try {
      out.json.set(f.name, fixDeep(JSON.parse(await f.text())))
    } catch {
      // 판별은 이름으로 하고, 내용이 없으면 "정보를 찾지 못했어요" 안내로 이어진다.
    }
  }
  return out
}

/**
 * 올린 파일들을 하나의 JSON 묶음으로 합친다. 진행률은 전체 파일 크기 합 기준이다.
 * - .zip은 readJsonEntries, .json은 readLooseFiles로 읽는다. 그 밖의 파일은 판별용으로 이름만 남긴다.
 * - 같은 경로가 두 번 나오면 먼저 읽은 것을 쓴다. Facebook 폴더의 JSON은 버린다(통합 내보내기).
 * - 파일마다 내 정보의 아이디가 다르면 MixedAccountsError를 던진다.
 */
export async function readInputs(files: File[], onProgress?: Progress): Promise<JsonBundle> {
  const total = files.reduce((n, f) => n + f.size, 0)
  const out: JsonBundle = { names: [], json: new Map() }
  const accounts = new Set<string>()
  let done = 0
  for (const f of files) {
    const part = /\.zip$/i.test(f.name) || /zip/.test(f.type)
      ? await readJsonEntries(f, onProgress && ((r) => onProgress(done + r, total)))
      : /\.json$/i.test(f.name)
        ? await readLooseFiles([f])
        : { names: [f.name], json: new Map<string, unknown>() }
    done += f.size
    onProgress?.(done, total)
    const me = parseExport(new Map([...part.json].filter(([k]) => k.endsWith('personal_information.json')))).me.username
    if (me) accounts.add(me)
    if (accounts.size > 1) throw new MixedAccountsError()
    out.names.push(...part.names)
    for (const [k, v] of part.json) if (!out.json.has(k) && !FACEBOOK_TOP.test(k)) out.json.set(k, v)
  }
  return out
}

/** 끝에서부터 EOCD 시그니처(50 4B 05 06)를 찾는다. */
function hasEocd(tail: Uint8Array): boolean {
  for (let i = tail.length - 22; i >= 0; i--)
    if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 0x05 && tail[i + 3] === 0x06) return true
  return false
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
