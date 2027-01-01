<script setup>
/**
 * Dialogs behind the agent token actions of mobile devices, mounted once at app level. The
 * actions only dispatch `mobileDevice:*` document events.
 */
import { onMounted, onUnmounted, ref } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import { useConfirm } from 'primevue/useconfirm'
import { useQueryClient } from '@tanstack/vue-query'
import { adaptObject } from '@/api/objectAdapters'
import { getObject, issueMobileDeviceToken, revokeMobileDeviceToken } from '@/api/objectsApi'
import { objectKeys } from '@/queries/useObjectQueries'
import { notify } from '@/utils/notify'
import { formatDateTime } from '@/utils/timeFormat'

const confirm = useConfirm()
const queryClient = useQueryClient()

const tokenDevice = ref(null)
const tokenValue = ref('')
const tokenDialogVisible = ref(false)

/** The token field is not on tree rows, and may have changed. */
async function fetchFresh(id) {
  const raw = await queryClient.fetchQuery({
    queryKey: objectKeys.detail(id),
    queryFn: () => getObject(id),
    staleTime: 0,
  })
  return adaptObject(raw)
}

function confirmAsync(options) {
  return new Promise((resolve) => {
    confirm.require({
      icon: 'pi pi-exclamation-triangle',
      rejectProps: { label: 'Cancel', severity: 'secondary', outlined: true },
      ...options,
      accept: () => resolve(true),
      reject: () => resolve(false),
      onHide: () => resolve(false),
    })
  })
}

function reportError(err, summary) {
  // 403 is already toasted by api/client.js.
  if (err?.status === 403) return
  notify({ severity: 'error', summary, detail: err?.message, life: 5000 })
}

async function onIssueToken(event) {
  const object = event.detail?.object
  if (!object) return
  try {
    const device = await fetchFresh(object.id)
    if (device.tokenIssueTime) {
      const proceed = await confirmAsync({
        header: 'Replace Agent Token',
        message: 'Issue a new agent token for',
        subject: device.name,
        subjectObject: device,
        details: [
          `The token issued on ${formatDateTime(device.tokenIssueTime)} stops working.`,
          'The agent cannot report until it is configured with the new token.',
        ],
        acceptProps: { label: 'Replace', severity: 'danger' },
      })
      if (!proceed) return
    }
    const result = await issueMobileDeviceToken(device.id)
    queryClient.invalidateQueries({ queryKey: objectKeys.detail(device.id) })
    tokenDevice.value = device
    tokenValue.value = result.token
    tokenDialogVisible.value = true
  } catch (err) {
    reportError(err, 'Could not issue agent token')
  }
}

async function onRevokeToken(event) {
  const object = event.detail?.object
  if (!object) return
  const proceed = await confirmAsync({
    header: 'Revoke Agent Token',
    message: 'Revoke the agent token of',
    subject: object.name,
    subjectObject: object,
    details: ['The agent cannot report until a new token is issued and configured on the device.'],
    acceptProps: { label: 'Revoke', severity: 'danger' },
  })
  if (!proceed) return
  try {
    await revokeMobileDeviceToken(object.id)
    queryClient.invalidateQueries({ queryKey: objectKeys.detail(object.id) })
    notify({ summary: 'Agent token revoked', detail: object.name })
  } catch (err) {
    reportError(err, 'Could not revoke agent token')
  }
}

function copyToken() {
  navigator.clipboard.writeText(tokenValue.value).then(() => {
    notify({ summary: 'Copied', detail: 'Agent token copied to clipboard.' })
  })
}

// The value lives only here; it is dropped as soon as the dialog closes.
function onTokenDialogVisible(visible) {
  tokenDialogVisible.value = visible
  if (!visible) tokenValue.value = ''
}

onMounted(() => {
  document.addEventListener('mobileDevice:issueToken', onIssueToken)
  document.addEventListener('mobileDevice:revokeToken', onRevokeToken)
})

onUnmounted(() => {
  document.removeEventListener('mobileDevice:issueToken', onIssueToken)
  document.removeEventListener('mobileDevice:revokeToken', onRevokeToken)
})
</script>

<template>
  <Dialog
    v-if="tokenDialogVisible"
    :visible="tokenDialogVisible"
    header="Agent Token"
    modal
    :style="{ width: '480px' }"
    @update:visible="onTokenDialogVisible"
  >
    <div class="agent-token-body">
      <p class="agent-token-hint">
        Agent token for <strong>{{ tokenDevice?.name }}</strong
        >. Copy it now and set it in the configuration of the agent on the device. The server does
        not keep the token, so it will not be shown again.
      </p>
      <div class="agent-token-row">
        <InputText
          :model-value="tokenValue"
          readonly
          aria-label="Agent token"
          class="agent-token-value"
        />
        <Button
          v-tooltip.bottom="'Copy to clipboard'"
          aria-label="Copy to clipboard"
          icon="pi pi-copy"
          severity="secondary"
          text
          @click="copyToken"
        />
      </div>
    </div>

    <template #footer>
      <Button label="Close" @click="onTokenDialogVisible(false)" />
    </template>
  </Dialog>
</template>

<style scoped>
.agent-token-body {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.agent-token-hint {
  margin: 0;
  font-size: 0.875rem;
}

.agent-token-row {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.agent-token-value {
  flex: 1;
  font-family: var(--font-mono, monospace);
}
</style>
