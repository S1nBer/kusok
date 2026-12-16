<script setup lang="ts">
import type { Notification } from '~/stores/gathering.store';

interface Props {
  notifications: Notification[];
}

defineProps<Props>();
</script>

<template>
  <div v-if="notifications.length" class="notifications">
    <div
      v-for="n in notifications"
      :key="n.id"
      class="notification"
      :class="n.type === 'warn' ? 'notification-warn' : 'notification-info'"
    >
      {{ n.text }}
    </div>
  </div>
</template>

<style scoped>
.notifications {
  position: fixed;
  top: 12px;
  right: 12px;
  z-index: 20;
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-width: 360px;
}

.notification {
  padding: 10px 12px;
  border-radius: 8px;
  font-size: 13px;
  border: 1px solid var(--card-border);
  background: var(--card);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.notification-warn {
  background: var(--warn-bg);
  border-color: var(--warn);
  color: var(--warn);
}

.notification-info {
  background: var(--ok-bg);
  border-color: var(--ok);
  color: var(--ok);
}
</style>
