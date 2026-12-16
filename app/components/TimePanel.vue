<script setup lang="ts">
interface Props {
  label: string;
  isOpen: boolean;
  isDeadlinePassed: boolean;
}

defineProps<Props>();

const emit = defineEmits<{
  (e: 'fastForward', ms: number): void;
  (e: 'toDeadline'): void;
}>();
</script>

<template>
  <div class="card time-panel">
    <div class="time-row">
      <span class="muted">{{ label }}</span>
      <span v-if="isDeadlinePassed" class="badge badge-danger">Дедлайн</span>
    </div>

    <div v-if="isOpen" class="time-actions">
      <button class="btn btn-small" @click="emit('fastForward', 15 * 60 * 1000)">+15 мин</button>
      <button class="btn btn-small" @click="emit('fastForward', 60 * 60 * 1000)">+1 час</button>
      <button class="btn btn-small" @click="emit('toDeadline')">К дедлайну</button>
    </div>
  </div>
</template>

<style scoped>
.time-panel {
  margin-bottom: 12px;
}

.time-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.time-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.btn-small {
  padding: 5px 10px;
  font-size: 13px;
}
</style>
