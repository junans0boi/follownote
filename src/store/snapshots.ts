import type { Snapshot } from '../metrics/compare'

// IndexedDB의 얇은 래퍼. DB 'followNote', 저장소 'snapshots', 키 [username, takenAt(내보낸 시각)]. 같은 내보내기를 다시 올리면 덮어쓴다.
const DB = 'followNote'
const STORE = 'snapshots'

const done = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((ok, fail) => {
    r.onsuccess = () => ok(r.result)
    r.onerror = () => fail(r.error)
  })

async function withStore<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const open = indexedDB.open(DB, 1)
  open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: ['username', 'takenAt'] })
  const db = await done(open)
  try {
    const tx = db.transaction(STORE, mode)
    const result = await done(run(tx.objectStore(STORE)))
    await new Promise<void>((ok, fail) => {
      tx.oncomplete = () => ok()
      tx.onerror = tx.onabort = () => fail(tx.error)
    })
    return result
  } finally {
    db.close() // 열린 연결이 남아 있으면 다른 탭의 삭제·업그레이드가 막힌다
  }
}

/** 아이디가 비어 있으면(내 정보 파일 없음) 저장하지 않는다. 계정을 가릴 수 없는 기록은 비교에 쓸 수 없다. */
export async function saveSnapshot(s: Snapshot): Promise<void> {
  if (!s.username) return
  await withStore('readwrite', (st) => st.put(s))
}

/** 이번 내보내기(before)보다 앞선 기록 중 최신. 같은 시각의 기록은 같은 내보내기라 쓰지 않는다. */
export async function loadLatestSnapshot(username: string, before: number): Promise<Snapshot | null> {
  const all = await withStore('readonly', (st) => st.getAll(IDBKeyRange.bound([username, -Infinity], [username, before])))
  return pickLatest(all as Snapshot[], before)
}

export async function clearSnapshots(): Promise<void> {
  await withStore('readwrite', (st) => st.clear())
}

/** list는 takenAt 오름차순(IndexedDB 키 순서). */
export function pickLatest(list: Snapshot[], before: number): Snapshot | null {
  return list.filter((s) => s.takenAt < before).at(-1) ?? null
}

// 저장 설정. 기본은 켜짐이고, 끈 경우만 localStorage에 남긴다.
const SETTING = 'followNote.saveSnapshots'
export const savingEnabled = (): boolean => {
  try {
    return localStorage.getItem(SETTING) !== 'off'
  } catch {
    return true
  }
}
export function setSavingEnabled(on: boolean): void {
  try {
    if (on) localStorage.removeItem(SETTING)
    else localStorage.setItem(SETTING, 'off')
  } catch {
    // 저장소를 쓸 수 없는 브라우저(사생활 보호 모드 등). 이번 화면 동안만 체크 상태가 유지된다.
  }
}
