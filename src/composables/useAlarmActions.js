import { computed, ref } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useAlarmBulkAction, useAlarms } from '@/queries/useAlarmQueries'
import { useServerInfo } from '@/queries/useServerQueries'
import {
  alarmActionAvailability,
  alarmsAllowing,
  countSubordinateAlarms,
  normalizeState,
} from '@/utils/alarmDisplay'
import { notify } from '@/utils/notify'

export const ALARM_ACTIONS = {
  acknowledge: {
    label: 'Acknowledge',
    doing: 'Acknowledging',
    done: 'Acknowledged',
    icon: 'pi pi-check',
  },
  resolve: {
    label: 'Resolve',
    doing: 'Resolving',
    done: 'Resolved',
    icon: 'pi pi-check-circle',
  },
  terminate: {
    label: 'Terminate',
    doing: 'Terminating',
    done: 'Terminated',
    icon: 'pi pi-trash',
    danger: true,
  },
}

/**
 * Why the server refused one alarm: as a sentence for one alarm, as a phrase after a count for
 * several. A 409 on acknowledge means the alarm is no longer outstanding; on resolve and
 * terminate, that its helpdesk ticket is open (`AlarmActionResponseCode`, webapi/alarms.cpp).
 *
 * @param {'acknowledge'|'resolve'|'terminate'} action
 * @param {{ status?: number, message?: string }} error
 * @returns {{ key: string, sentence: string, phrase: string }}
 */
export function alarmActionRefusal(action, error) {
  switch (error?.status) {
    case 409:
      return action === 'acknowledge'
        ? {
            key: 'taken',
            sentence: 'Someone else acknowledged or resolved it first.',
            phrase: 'acknowledged or resolved by someone else first',
          }
        : {
            key: 'helpdesk',
            sentence: 'Its helpdesk ticket is still open.',
            phrase: 'helpdesk ticket still open',
          }
    case 404:
      return { key: 'gone', sentence: 'It no longer exists.', phrase: 'no longer exists' }
    case 403: {
      const right = action === 'terminate' ? 'Terminate alarms' : 'Update alarms'
      return {
        key: 'forbidden',
        sentence: `You need ${right} on its source object.`,
        phrase: `needs ${right} on the source object`,
      }
    }
    default: {
      const message = error?.message || 'Unknown error'
      return { key: `other:${message}`, sentence: message, phrase: message }
    }
  }
}

/**
 * The toast for an action's outcome, or null when the screen already shows it (one alarm that
 * changed). Refusals are counted per reason.
 *
 * @param {'acknowledge'|'resolve'|'terminate'} action
 * @param {number} total
 * @param {Array<{ error: object }>} failed
 */
export function alarmActionReport(action, total, failed) {
  const { label, done } = ALARM_ACTIONS[action]
  const verb = label.toLowerCase()
  if (!failed.length) {
    return total > 1 ? { severity: 'success', summary: `${done} ${total} alarms` } : null
  }
  if (total === 1) {
    return {
      severity: 'error',
      summary: `Could not ${verb} the alarm`,
      detail: alarmActionRefusal(action, failed[0].error).sentence,
      life: 6000,
    }
  }

  const groups = new Map()
  for (const { error } of failed) {
    const { key, phrase } = alarmActionRefusal(action, error)
    const group = groups.get(key) ?? { phrase, count: 0 }
    group.count++
    groups.set(key, group)
  }
  const changed = total - failed.length
  return {
    severity: changed ? 'warn' : 'error',
    summary: changed
      ? `${done} ${changed} of ${total} alarms`
      : `Could not ${verb} ${total} alarms`,
    detail: [...groups.values()]
      .sort((a, b) => b.count - a.count || a.phrase.localeCompare(b.phrase))
      .map(({ count, phrase }) => `${count}: ${phrase}`)
      .join('; '),
    life: 6000,
  }
}

/**
 * Acknowledge, resolve and terminate on any number of alarms, each applied only to the alarms it
 * fits. The rules follow the server's settings; one alarm at a time reports only failures.
 *
 * @param {object} [options]
 * @param {(ids: number[]) => void} [options.onSucceeded] - the alarms that changed
 */
export function useAlarmActions({ onSucceeded } = {}) {
  const confirm = useConfirm()
  const { data: serverInfo } = useServerInfo()
  const { mutateAsync } = useAlarmBulkAction()
  // Never fetches: follows the full list the layout's alarm feed polls, which subordinates need.
  const { data: allAlarms } = useAlarms(undefined, { enabled: false })

  const strictFlow = computed(() => serverInfo.value?.options?.strictAlarmStatusFlow === true)
  const timedAckEnabled = computed(() => serverInfo.value?.options?.timedAlarmAckEnabled === true)

  /** @type {import('vue').Ref<{ action: string, done: number, total: number }|null>} */
  const running = ref(null)
  const isRunning = computed(() => running.value != null)

  /** Null for one alarm: it is over too soon to read. */
  const progressText = computed(() => {
    if (!running.value || running.value.total < 2) return null
    const { action, done, total } = running.value
    return `${ALARM_ACTIONS[action].doing} ${done} of ${total}...`
  })

  function allowing(action, alarms) {
    return alarmsAllowing(action, alarms, { strictFlow: strictFlow.value })
  }

  /** What one alarm's own buttons offer. */
  function availabilityOf(alarm) {
    return alarmActionAvailability(normalizeState(alarm.state), { strictFlow: strictFlow.value })
  }

  async function execute(action, alarms) {
    if (isRunning.value) return
    running.value = { action, done: 0, total: alarms.length }
    try {
      const { succeeded, failed } = await mutateAsync({
        action,
        ids: alarms.map((alarm) => alarm.id),
        onProgress: (done) => {
          running.value = { action, done, total: alarms.length }
        },
      })
      const toast = alarmActionReport(action, alarms.length, failed)
      if (toast) notify(toast)
      if (succeeded.length) onSucceeded?.(succeeded)
    } finally {
      running.value = null
    }
  }

  /**
   * @param {'acknowledge'|'resolve'|'terminate'} action
   * @param {object[]} alarms
   */
  function run(action, alarms) {
    const targets = allowing(action, alarms)
    if (!targets.length) return undefined

    // Terminating takes alarms off the list for good. One at a time stays a single click, unless
    // it takes subordinate alarms along.
    const subordinates =
      action === 'terminate'
        ? countSubordinateAlarms(
            targets.map((alarm) => alarm.id),
            allAlarms.value,
          )
        : 0
    if (action === 'terminate' && (targets.length > 1 || subordinates > 0)) {
      const several = targets.length > 1
      confirm.require({
        header: 'Confirm Terminate',
        message: several ? `Terminate ${targets.length} alarms?` : 'Terminate alarm',
        ...(several ? {} : { subject: targets[0].message }),
        details: [
          ...(subordinates
            ? [
                subordinates === 1
                  ? '1 subordinate alarm will be terminated as well.'
                  : `${subordinates} subordinate alarms will be terminated as well.`,
              ]
            : []),
          'This cannot be undone.',
        ],
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: 'Terminate',
        rejectLabel: 'Cancel',
        acceptClass: 'p-button-danger',
        accept: () => execute(action, targets),
      })
      return undefined
    }
    return execute(action, targets)
  }

  return { allowing, availabilityOf, run, isRunning, progressText, timedAckEnabled }
}
