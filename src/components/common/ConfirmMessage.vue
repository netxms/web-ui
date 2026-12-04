<script setup>
/**
 * Body of the app's ConfirmDialog. Besides PrimeVue's `message` (line breaks kept) and `icon`,
 * a confirmation can pass `subject`, the name of what the action applies to, set off as a quote
 * (with `subjectObject`'s icon when it is a server object) in place of the icon; `related` and
 * `relatedObject`, the other end of a two-object action, in a second quote after its `relation`
 * ("to", "from"); and `details`, consequences shown as muted italic lines.
 */
import { computed } from 'vue'
import ObjectIcon from '@/components/objects/ObjectIcon.vue'

const props = defineProps({
  /** The options passed to `confirm.require`. */
  options: { type: Object, required: true },
})

/** The icon badge's color: red with a red action button, amber for a warning icon. */
const tone = computed(() => {
  const { acceptProps, acceptClass, icon } = props.options
  if (acceptProps?.severity === 'danger' || /\bp-button-danger\b/.test(acceptClass ?? '')) {
    return 'danger'
  }
  return /exclamation|warning/.test(icon ?? '') ? 'warn' : 'info'
})

const quotes = computed(() => {
  const { subject, subjectObject, relation, related, relatedObject } = props.options
  return [
    subject && { name: subject, object: subjectObject },
    related && { relation, name: related, object: relatedObject },
  ].filter(Boolean)
})
</script>

<template>
  <div class="confirm-message">
    <span
      v-if="options.icon && !quotes.length"
      :class="['confirm-message__badge', `confirm-message__badge--${tone}`]"
      aria-hidden="true"
    >
      <span :class="options.icon" />
    </span>
    <div class="confirm-message__text">
      <p class="confirm-message__lead">{{ options.message }}</p>
      <template v-for="(quote, i) in quotes" :key="i">
        <p v-if="quote.relation" class="confirm-message__relation">{{ quote.relation }}</p>
        <p class="confirm-message__quote">
          <ObjectIcon
            v-if="quote.object"
            :object="quote.object"
            size="1.125em"
            class="confirm-message__quote-icon"
          />
          <span>{{ quote.name }}</span>
        </p>
      </template>
      <ul v-if="options.details?.length" class="confirm-message__details">
        <li v-for="(detail, i) in options.details" :key="i">{{ detail }}</li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.confirm-message {
  display: flex;
  align-items: flex-start;
  gap: 1rem;
  flex: 1;
  min-width: 0;
}

.confirm-message__badge {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 50%;
  color: var(--confirm-tone);
  background: color-mix(in srgb, var(--confirm-tone) 15%, transparent);
}

.confirm-message__badge > span {
  font-size: 1.125rem;
}

.confirm-message__badge--danger {
  --confirm-tone: var(--p-red-500);
}

.confirm-message__badge--warn {
  --confirm-tone: var(--p-amber-500);
}

.confirm-message__badge--info {
  --confirm-tone: var(--p-primary-color);
}

/* A one-line message sits level with the badge's middle, not its top. */
.confirm-message__text {
  flex: 1;
  align-self: center;
  min-width: 0;
  line-height: 1.5;
}

.confirm-message__lead,
.confirm-message__quote {
  margin: 0;
  overflow-wrap: anywhere;
}

.confirm-message__lead {
  white-space: pre-line;
}

.confirm-message__relation {
  margin: 0.375rem 0 0;
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
}

.confirm-message__quote {
  margin-top: 0.5rem;
  padding: 0.25rem 0.75rem;
  border-left: 3px solid var(--p-primary-color);
  border-radius: 0 4px 4px 0;
  background: color-mix(in srgb, var(--p-surface-border) 20%, transparent);
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.confirm-message__relation + .confirm-message__quote {
  margin-top: 0.375rem;
}

.confirm-message__quote-icon {
  flex-shrink: 0;
  color: var(--p-text-muted-color);
}

.confirm-message__details {
  margin: 0.625rem 0 0;
  padding: 0;
  list-style: none;
  font-size: 0.875rem;
  font-style: italic;
  color: var(--p-text-muted-color);
}

.confirm-message__details li + li {
  margin-top: 0.25rem;
}
</style>
