<script setup lang="ts">
import { ref, watch } from 'vue';

interface Props {
  open: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'create', minutes: number): void;
}>();

const createPreset = ref<number | 'custom'>(60);
const createCustomMinutes = ref(45);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      createPreset.value = 60;
      createCustomMinutes.value = 45;
    }
  },
);

function submit() {
  const minutes = createPreset.value === 'custom' ? createCustomMinutes.value : createPreset.value;

  if (minutes <= 0) {
    return;
  }

  emit('create', minutes);
}
</script>

<template>
  <div v-if="open" class="modal-backdrop">
    <div class="card modal-card">
      <h2 class="modal-title">Новый сбор</h2>

      <label class="muted">Дедлайн</label>
      <select v-model="createPreset" class="input field-gap">
        <option :value="15">15 минут</option>
        <option :value="60">1 час</option>
        <option :value="120">2 часа</option>
        <option value="custom">Своё время</option>
      </select>

      <template v-if="createPreset === 'custom'">
        <label class="muted">Минут до дедлайна</label>
        <input v-model.number="createCustomMinutes" type="number" min="1" class="input field-gap" />
      </template>

      <div class="modal-actions">
        <button class="btn" @click="emit('close')">Отмена</button>
        <button class="btn btn-primary" @click="submit">Создать</button>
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
  z-index: 10;
}

.modal-card {
  max-width: 480px;
  width: 100%;
}

.modal-title {
  margin: 0 0 12px;
  font-size: 16px;
}

.field-gap {
  margin-bottom: 10px;
}

.modal-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
</style>
