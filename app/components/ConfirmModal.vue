<script setup lang="ts">
defineProps<{
  open: boolean;
  title: string;
  text: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}>();

const emit = defineEmits<{
  (e: 'confirm'): void;
  (e: 'cancel'): void;
}>();
</script>

<template>
  <div v-if="open" class="modal-backdrop" @click.self="emit('cancel')">
    <div class="card modal-card">
      <h2 class="modal-title">{{ title }}</h2>
      <p class="modal-text">{{ text }}</p>
      <div class="modal-actions">
        <button class="btn" @click="emit('cancel')">{{ cancelText ?? 'Отмена' }}</button>
        <button class="btn" :class="danger ? 'btn-danger' : 'btn-primary'" @click="emit('confirm')">
          {{ confirmText ?? 'Подтвердить' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 30;
}

.modal-card {
  max-width: 420px;
  width: 100%;
}

.modal-title {
  margin: 0 0 8px;
  font-size: 16px;
}

.modal-text {
  margin: 0 0 16px;
  color: var(--muted);
  font-size: 14px;
}

.modal-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
</style>
