import { Unzip, UnzipInflate } from 'fflate'
import { parseExport, PARSERS, wanted } from '../parse/export'
import { fixDeep } from '../parse/text'
import { FACEBOOK_TOP, NEEDS_PATH } from './classify'

export type Progress = (readBytes: number, totalBytes: number) => void

/** 입력에서 꺼낸 JSON 묶음. names는 모든 항목 경로(판별·진단용), json은 분석에 쓰는 .json 항목만(복원된 값). */
export interface JsonBundle {
  names: string[]
  json: Map<string, unknown>
  /** 내보낸 시각(ms): ZIP 항목 수정 시각의 최댓값, 낱개 파일이면 File.lastModified의 최댓값. 모르면 0 */
  fileAt: number
  /** 낱개로 올린 대화 파일(message_N.json)이 있어서 읽지 않았다 */
  looseMessages: boolean
  /** JSON으로 읽지 못해 건너뛴 항목 수(깨진 JSON, 너무 깊은 중첩) */
  skipped: number
}

/** ZIP 끝이 잘렸거나 ZIP이 아니어서 읽을 수 없다. 다른 브라우저로 다시 받으라고 안내한다. */
export class CorruptZipError extends Error {
  name = 'CorruptZipError'
}

/** 서로 다른 계정의 내 정보 파일이 섞였다. 분석하지 않는다. */
export class MixedAccountsError extends Error {
  name = 'MixedAccountsError'
}

/** 두 ZIP에 같은 JSON 경로가 있다. 한 내보내기가 나뉜 ZIP끼리는 겹치지 않으니 다른 날 받은 내보내기가 섞인 것이다. */
export class MixedExportsError extends Error {
  name = 'MixedExportsError'
}

const empty = (): JsonBundle => ({ names: [], json: new Map(), fileAt: 0, looseMessages: false, skipped: 0 })

/**
 * ZIP을 File.stream() 조각으로 읽어 want가 고른 .json 항목만 압축을 푼다(기본: 분석에 쓰는 파일).
 * start()를 부르지 않은 항목(사진·영상·안 쓰는 JSON)은 풀지 않는다. 다만 fflate는 다음 항목 머리를 읽을 때까지
 * 그 항목의 조각을 잠시 붙잡아 두므로, 항목 한두 개 분량의 원본 바이트가 잠깐 메모리에 머문다.
 * 끝 표시(EOCD)가 없거나, 압축 해제 중 오류가 나거나, 항목이 0개면 CorruptZipError를 던진다.
 * JSON으로 읽지 못한 항목은 그 항목만 건너뛰고 skipped에 센다.
 */
export async function readJsonEntries(file: Blob, onProgress?: Progress, want: (path: string) => boolean = wanted): Promise<JsonBundle> {
  // 스트림을 다 읽기 전에 끝이 잘린 파일을 잡는다. EOCD는 마지막 22바이트 + 주석(최대 65535) 안에 있다.
  if (!hasEocd(new Uint8Array(await file.slice(-65557).arrayBuffer()))) throw new CorruptZipError('ZIP 끝 표시 없음')
  const out = empty()
  const pending: Promise<void>[] = []
  try {
    const unzip = new Unzip()
    unzip.register(UnzipInflate) // 무압축(stored) 항목은 fflate가 기본으로 처리한다. 실데이터는 전부 stored다.
    unzip.onfile = (entry) => {
      out.names.push(entry.name)
      const t = entry.mtime ? entry.mtime.getTime() : 0 // 실데이터는 모든 항목이 내보낸 시각이다(잘못된 날짜는 NaN이라 지나간다)
      if (t > out.fileAt) out.fileAt = t
      if (!entry.name.toLowerCase().endsWith('.json') || !want(entry.name)) return
      const p = new Promise<void>((resolve, reject) => {
        const parts: Uint8Array[] = []
        entry.ondata = (err, data, final) => {
          if (err) return reject(err)
          parts.push(data)
          if (!final) return
          try {
            out.json.set(entry.name, fixDeep(JSON.parse(new TextDecoder().decode(concat(parts)))))
          } catch {
            out.skipped++ // 깨진 JSON이나 너무 깊은 중첩(RangeError). 이 항목 하나 때문에 전체를 버리지 않는다.
          }
          resolve()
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
  if (out.names.length === 0) throw new CorruptZipError('항목 없음')
  return out
}

const base = (path: string) => path.slice(path.lastIndexOf('/') + 1)
/** 그 파일 이름의 파서가 찾는 최상위 모양(키 또는 배열)이 맞는지. */
const fitsParser = (path: string, v: unknown): boolean =>
  PARSERS.some((p) => p.file.test(base(path)) && (p.key === undefined ? Array.isArray(v) : !!v && typeof v === 'object' && p.key in v))
/** 같은 키가 이미 있으면, 파서 모양이 맞는 쪽을 남긴다(낱개 업로드에서 Threads 앱의 같은 이름 파일이 먼저 온 경우). */
function put(json: Map<string, unknown>, key: string, v: unknown): void {
  if (!json.has(key) || (!fitsParser(key, json.get(key)) && fitsParser(key, v))) json.set(key, v)
}

/**
 * ZIP을 풀어 받은 낱개 JSON 파일을 읽는다. 경로가 없으니 키는 파일 이름이다.
 * 대화 파일(message_N.json)은 경로 없이 구분할 수 없어 names에만 넣고 읽지 않는다(looseMessages를 켠다).
 * 읽을 수 없는 JSON은 names에만 남기고 skipped에 센다.
 */
export async function readLooseFiles(files: File[]): Promise<JsonBundle> {
  const out = empty()
  for (const f of files) {
    out.names.push(f.name)
    if (f.lastModified > out.fileAt) out.fileAt = f.lastModified
    if (NEEDS_PATH.test(f.name)) {
      out.looseMessages = true
      continue
    }
    try {
      put(out.json, f.name, fixDeep(JSON.parse(await f.text())))
    } catch {
      out.skipped++ // 판별은 이름으로 하고, 내용이 없으면 "정보를 찾지 못했어요" 안내로 이어진다.
    }
  }
  return out
}

/** 확장자가 없어도 ZIP 로컬 헤더 시그니처(PK\x03\x04)로 ZIP을 알아본다. */
async function isZip(f: File): Promise<boolean> {
  if (/\.zip$/i.test(f.name) || /zip/.test(f.type)) return true
  if (/\.json$/i.test(f.name)) return false
  const b = new Uint8Array(await f.slice(0, 4).arrayBuffer())
  return b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04
}

/**
 * 올린 파일들을 하나의 JSON 묶음으로 합친다. 진행률은 전체 파일 크기 합 기준이다.
 * - ZIP(확장자나 첫 4바이트로 판별)은 readJsonEntries, .json은 readLooseFiles로 읽는다. 그 밖의 파일은 판별용으로 이름만 남긴다.
 * - want는 ZIP에서 풀 JSON 경로를 고른다. 이전 ZIP 비교는 wantedForCompare를 넘긴다.
 * - 같은 키가 두 번 나오면 먼저 읽은 것을 쓰되, 파서 모양이 맞는 쪽을 남긴다. Facebook 폴더의 JSON은 버린다(통합 내보내기).
 * - 파일마다 내 정보의 아이디가 다르면 MixedAccountsError, 두 ZIP에 같은 JSON 경로가 있으면 MixedExportsError를 던진다.
 */
export async function readInputs(files: File[], onProgress?: Progress, want: (path: string) => boolean = wanted): Promise<JsonBundle> {
  const total = files.reduce((n, f) => n + f.size, 0)
  const out = empty()
  const accounts = new Set<string>()
  const zipJson = new Set<string>()
  let done = 0
  for (const f of files) {
    const zip = await isZip(f)
    const part = zip
      ? await readJsonEntries(f, onProgress && ((r) => onProgress(done + r, total)), want)
      : /\.json$/i.test(f.name)
        ? await readLooseFiles([f])
        : { ...empty(), names: [f.name] }
    done += f.size
    onProgress?.(done, total)
    const me = parseExport(new Map([...part.json].filter(([k]) => k.endsWith('personal_information.json')))).me.username
    if (me) accounts.add(me)
    if (accounts.size > 1) throw new MixedAccountsError()
    if (zip) {
      const paths = part.names.filter((n) => /\.json$/i.test(n))
      if (paths.some((n) => zipJson.has(n))) throw new MixedExportsError()
      for (const n of paths) zipJson.add(n)
    }
    for (const n of part.names) out.names.push(n) // push(...큰 배열)은 RangeError를 낸다
    for (const [k, v] of part.json) if (!FACEBOOK_TOP.test(k)) put(out.json, k, v)
    out.fileAt = Math.max(out.fileAt, part.fileAt)
    out.looseMessages ||= part.looseMessages
    out.skipped += part.skipped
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
