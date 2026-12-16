<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useMenu } from '~/composables/useMenu';

interface Props {
  open: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'create', payload: { halfA: string; halfB: string | null; sliceIndices: number[] }): void;
}>();

const { menu, findPizza: findMenuPizza } = useMenu();

const newHalfA = ref('');
const newHalfB = ref('');
const selectedSlices = ref<number[]>([]);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      newHalfA.value = '';
      newHalfB.value = '';
      selectedSlices.value = [];
    }
  },
);

watch(newHalfB, (val) => {
  if (val && !newHalfA.value) {
    return;
  }

  if (val && newHalfA.value) {
    const a = menu.pizzas.find((p) => p.id === newHalfA.value);

    if (a && !a.half_allowed) {
      newHalfA.value = '';
    }
  }
});

const firstHalfOptions = computed(() => {
  if (newHalfB.value) {
    return menu.pizzas.filter((p) => p.half_allowed);
  }

  return menu.pizzas;
});

const secondHalfOptions = computed(() => {
  return menu.pizzas.filter((p) => p.half_allowed);
});

const previewSlices = computed(() => {
  const halfB = newHalfB.value && newHalfB.value !== newHalfA.value ? newHalfB.value : null;

  return Array.from({ length: 8 }, (_, i) => ({
    id: `preview_s${i}`,
    index: i,
    half: (halfB && i >= 4 ? 'B' : 'A') as 'A' | 'B',
    status: 'free' as const,
    ownerId: null,
  }));
});

function halfPrice(p: { price: number }) {
  return Math.round(p.price / 2);
}

function toggleSliceSelection(index: number) {
  const i = selectedSlices.value.indexOf(index);

  if (i === -1) {
    selectedSlices.value.push(index);
  } else {
    selectedSlices.value.splice(i, 1);
  }
}

function submit() {
  if (!newHalfA.value) {
    return;
  }

  if (!selectedSlices.value.length) {
    return;
  }

  const halfB = newHalfB.value === '' || newHalfB.value === newHalfA.value ? null : newHalfB.value;

  emit('create', {
    halfA: newHalfA.value,
    halfB,
    sliceIndices: [...selectedSlices.value],
  });
}
</script>

<template>
  <div v-if="open" class="modal-backdrop">
    <div class="card modal-card">
      <h2 class="modal-title">Новая пицца</h2>

      <label class="muted">Первая половина</label>
      <select v-model="newHalfA" class="input field-gap">
        <option value="">— выберите —</option>
        <option v-for="p in firstHalfOptions" :key="p.id" :value="p.id">
          {{ p.name }}{{ p.vegetarian ? ' 🌿' : '' }} — {{ halfPrice(p) }} ₽{{
            p.half_allowed ? '/половина' : ' (целиком)'
          }}
        </option>
      </select>

      <label class="muted">Вторая половина (необязательно)</label>
      <select v-model="newHalfB" class="input field-gap" :disabled="!newHalfA">
        <option value="">— целая пицца —</option>
        <option v-for="p in secondHalfOptions" :key="p.id" :value="p.id">
          {{ p.name }}{{ p.vegetarian ? ' 🌿' : '' }} — {{ halfPrice(p) }} ₽/половина
        </option>
      </select>

      <p v-if="newHalfA && newHalfB && newHalfA === newHalfB" class="muted field-hint">
        Одинаковые половины = целая пицца. Выберите «— целая пицца —» выше.
      </p>

      <p class="muted slices-hint">Выберите свои куски:</p>

      <div class="circle-wrap">
        <PizzaCircle
          :slices="previewSlices"
          :selected-indices="selectedSlices"
          :interactive="true"
          :size="240"
          :half-a-name="
            newHalfB && newHalfA !== newHalfB ? findMenuPizza(newHalfA)?.name : undefined
          "
          :half-b-name="newHalfB && newHalfA !== newHalfB ? findMenuPizza(newHalfB)?.name : null"
          @select="toggleSliceSelection"
        />
      </div>

      <div class="chip-row">
        <button
          v-for="i in 8"
          :key="i - 1"
          type="button"
          class="chip"
          :class="{ 'chip-selected': selectedSlices.includes(i - 1) }"
          @click="toggleSliceSelection(i - 1)"
        >
          {{ i }}
        </button>
      </div>

      <div class="modal-actions">
        <button class="btn" @click="emit('close')">Отмена</button>
        <button
          class="btn btn-primary"
          :disabled="
            !newHalfA || !selectedSlices.length || (newHalfB !== '' && newHalfA === newHalfB)
          "
          @click="submit"
        >
          Забронировать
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
  z-index: 10;
}

.modal-card {
  max-width: 480px;
  width: 100%;
  max-height: 90vh;
  overflow-y: auto;
}

.modal-title {
  margin: 0 0 12px;
  font-size: 16px;
}

.field-gap {
  margin-bottom: 10px;
}

.field-hint {
  margin: 0 0 8px;
}

.slices-hint {
  margin: 10px 0 4px;
}

.circle-wrap {
  display: flex;
  justify-content: center;
  margin: 8px 0 12px;
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  justify-content: center;
  margin: 0 0 16px;
}

.chip {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  border: 1px solid var(--slice-free-border);
  background: var(--slice-free);
  color: var(--muted);
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease;
}

.chip-selected {
  background: var(--slice-selected);
  border-color: var(--slice-selected-border);
  color: #fff;
}

.modal-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}

@media (max-width: 480px) {
  .chip {
    width: 30px;
    height: 30px;
    font-size: 12px;
  }

  .chip-row {
    gap: 4px;
  }
}
</style>
