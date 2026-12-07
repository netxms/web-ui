import { ref, watch, onScopeDispose } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import {
  createObjectChangeStream,
  getObjectChanges,
  openObjectChangeSocket,
} from '@/api/objectChangesApi'
import { applyObjectChanges, reloadObjectCaches } from '@/queries/objectCaches'
import { useAuthStore } from '@/stores/authStore'

// Server-pushed object changes (status, renames, moves, creation, deletion, lost access) applied
// to the cached objects as they arrive. Mounted once, from DefaultLayout; one socket per tab.

/** The server answers these when it has no change stream. */
const UNSUPPORTED_STATUSES = new Set([404, 405, 501])

const RETRY_DELAYS_MS = [1000, 2000, 5000, 10_000, 30_000, 60_000]

/** The server sends a frame at least every 30 s; this long without one means a dead connection. */
export const SILENCE_LIMIT_MS = 75_000

/**
 * After a gap up to this long, `GET /v1/objects/changes?since=` catches up; after a longer one the
 * caches are reread. That read does not report deletions, so a short gap can leave an object
 * that was deleted in it on screen.
 */
export const RESYNC_WINDOW_MS = 5 * 60_000

/**
 * @returns {{ isOpen: import('vue').Ref<boolean> }} `isOpen` while changes arrive
 */
export function useObjectChangeStream() {
  const queryClient = useQueryClient()
  const authStore = useAuthStore()
  const isOpen = ref(false)

  let running = false
  /** @type {WebSocket|null} */
  let socket = null
  /** Token of the `POST` in flight; a newer attempt or a stop discards its answer. */
  let connecting = null
  let retryTimer = null
  let watchdogTimer = null
  let failures = 0
  /** Server time of the last `connected`, `changes` or `sync` frame: changes up to it are in. */
  let lastTime = null
  /** `Date.now()` when `lastTime` arrived. */
  let lastTimeAt = 0
  /** `Date.now()` of the last frame, or of the connection attempt before the first one. */
  let lastHeardAt = 0
  /** Changes may have been missed since `lastTime`, so the next `connected` catches up. */
  let catchUp = false
  /** Catch-ups started; only the latest one hands over the frames queued behind it. */
  let resyncRuns = 0
  let resyncing = false
  let queued = []

  async function connect() {
    if (!running || socket || connecting) return
    clearTimeout(retryTimer)
    retryTimer = null
    const attempt = (connecting = {})
    let wsUrl
    try {
      ;({ wsUrl } = await createObjectChangeStream())
    } catch (error) {
      if (connecting !== attempt) return
      connecting = null
      // Retried only when the server comes back from an outage (`app:reconnected`).
      if (!UNSUPPORTED_STATUSES.has(error?.status)) scheduleRetry()
      return
    }
    if (connecting !== attempt) return
    connecting = null
    const ws = openObjectChangeSocket(wsUrl, {
      onFrame: (frame) => {
        if (socket === ws) onFrame(frame)
      },
      onClose: () => {
        if (socket === ws) dropSocket()
      },
    })
    socket = ws
    lastHeardAt = Date.now()
    armWatchdog(SILENCE_LIMIT_MS)
  }

  function scheduleRetry() {
    catchUp = true
    if (!running) return
    const delay = RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length - 1)]
    failures++
    retryTimer = setTimeout(connect, delay)
  }

  /** Also for a socket gone silent: its `close` can take minutes, so it is not waited for. */
  function dropSocket() {
    socket?.close()
    socket = null
    isOpen.value = false
    clearTimeout(watchdogTimer)
    scheduleRetry()
  }

  function armWatchdog(delay) {
    clearTimeout(watchdogTimer)
    watchdogTimer = setTimeout(checkSilence, delay)
  }

  // Background tabs fire timers late, never early, so the silence is measured, not assumed.
  function checkSilence() {
    if (!socket) return
    const silent = Date.now() - lastHeardAt
    if (silent >= SILENCE_LIMIT_MS) dropSocket()
    else armWatchdog(SILENCE_LIMIT_MS - silent)
  }

  function onFrame(frame) {
    lastHeardAt = Date.now()
    switch (frame.type) {
      case 'connected': {
        const since = lastTime
        const gapStartedAt = lastTimeAt
        noteTime(frame.time)
        isOpen.value = true
        failures = 0
        if (catchUp) {
          catchUp = false
          if (since && Date.now() - gapStartedAt <= RESYNC_WINDOW_MS) resync(since)
          else reloadObjectCaches(queryClient)
        }
        break
      }
      case 'changes':
        noteTime(frame.time)
        if (resyncing) queued.push(frame)
        else applyObjectChanges(queryClient, frame.objects ?? [], frame.removed ?? [])
        break
      case 'sync':
        noteTime(frame.time)
        break
      case 'outOfSync':
        reloadObjectCaches(queryClient)
        break
    }
  }

  function noteTime(time) {
    if (!time) return
    lastTime = time
    lastTimeAt = Date.now()
  }

  // Frames that arrive meanwhile are newer than the answer, so they are applied after it.
  async function resync(since) {
    const run = ++resyncRuns
    resyncing = true
    try {
      const { objects } = await getObjectChanges(since)
      if (running) applyObjectChanges(queryClient, objects ?? [])
    } catch {
      if (running) reloadObjectCaches(queryClient)
    } finally {
      if (run === resyncRuns) flushQueued()
    }
  }

  function flushQueued() {
    resyncing = false
    const frames = queued
    queued = []
    if (!running) return
    for (const frame of frames) {
      applyObjectChanges(queryClient, frame.objects ?? [], frame.removed ?? [])
    }
  }

  function start() {
    if (running) return
    running = true
    failures = 0
    lastTime = null
    catchUp = false
    connect()
  }

  function stop() {
    running = false
    clearTimeout(retryTimer)
    clearTimeout(watchdogTimer)
    retryTimer = null
    connecting = null
    socket?.close()
    socket = null
    isOpen.value = false
    queued = []
  }

  // The server is back after an outage, possibly upgraded: retry now instead of after the backoff.
  function onServerBack() {
    if (!running || socket || connecting) return
    failures = 0
    connect()
  }

  watch(
    () => authStore.sessionGuid,
    (session) => (session ? start() : stop()),
    { immediate: true },
  )
  window.addEventListener('app:reconnected', onServerBack)
  onScopeDispose(() => {
    window.removeEventListener('app:reconnected', onServerBack)
    stop()
  })

  return { isOpen }
}
