<script setup>
import { ref, computed, watch } from 'vue'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Button from 'primevue/button'
import { useSetPassword } from '@/queries/useUserQueries'
import { useAuthStore } from '@/stores/authStore'

const props = defineProps({
  userId: {
    type: [Number, String],
    required: true,
  },
  visible: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['update:visible'])

const authStore = useAuthStore()
// The server verifies the current password only on your own account.
const isOwnAccount = computed(() => authStore.user?.id === Number(props.userId))

const currentPassword = ref('')
const serverError = ref(null)
const newPassword = ref('')
const confirmPassword = ref('')

const passwordError = computed(() => {
  if (newPassword.value && confirmPassword.value && newPassword.value !== confirmPassword.value) {
    return 'Passwords do not match'
  }
  return null
})

const { mutate: setPassword, isPending: isSettingPassword } = useSetPassword()

watch(
  () => props.visible,
  (visible) => {
    if (visible) {
      serverError.value = null
      currentPassword.value = ''
      newPassword.value = ''
      confirmPassword.value = ''
    }
  },
)

function close() {
  emit('update:visible', false)
}

function confirmChangePassword() {
  if (!newPassword.value || passwordError.value) return
  const request = { userId: props.userId, newPassword: newPassword.value }
  if (isOwnAccount.value) request.oldPassword = currentPassword.value
  serverError.value = null
  setPassword(request, {
    onSuccess: () => close(),
    // On your own account the server answers 403 for a wrong current password, and for an
    // account flagged "cannot change password".
    onError: (err) => {
      serverError.value =
        err?.status === 403 && isOwnAccount.value
          ? 'The current password is wrong, or this account may not change its password.'
          : (err?.message ?? 'The password was not changed.')
    },
  })
}
</script>

<template>
  <Dialog
    :visible="visible"
    header="Change Password"
    modal
    :style="{ width: '26rem' }"
    @update:visible="(val) => emit('update:visible', val)"
  >
    <div class="password-dialog-body">
      <div v-if="isOwnAccount" class="password-field">
        <label for="current-password">Current Password</label>
        <InputText
          id="current-password"
          v-model="currentPassword"
          type="password"
          autocomplete="current-password"
          autofocus
          class="password-input"
        />
      </div>
      <div class="password-field">
        <label for="new-password">New Password</label>
        <InputText
          id="new-password"
          v-model="newPassword"
          type="password"
          autocomplete="new-password"
          :autofocus="!isOwnAccount"
          class="password-input"
        />
      </div>
      <div class="password-field">
        <label for="confirm-password">Confirm Password</label>
        <InputText
          id="confirm-password"
          v-model="confirmPassword"
          type="password"
          autocomplete="new-password"
          class="password-input"
          :class="{ 'p-invalid': passwordError }"
        />
      </div>
      <p v-if="passwordError" class="password-error">{{ passwordError }}</p>
      <p v-else-if="serverError" class="password-error" role="alert">{{ serverError }}</p>
    </div>
    <template #footer>
      <Button label="Cancel" severity="secondary" text @click="close" />
      <Button
        label="Change Password"
        severity="primary"
        :disabled="!newPassword || !!passwordError || isSettingPassword"
        :loading="isSettingPassword"
        @click="confirmChangePassword"
      />
    </template>
  </Dialog>
</template>

<style scoped>
.password-dialog-body {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.25rem 0 0.5rem;
}

.password-field {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.password-field label {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--p-text-muted-color);
}

.password-input {
  width: 100%;
}

.password-error {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--p-red-500);
}
</style>
