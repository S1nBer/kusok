<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { Pizza, Slice } from '~/stores/gathering.store';
import { useMenu } from '~/composables/useMenu';

interface Props {
  open: boolean;
  pizza: Pizza | null;
  currentUserId: string | null;
  canEdit: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'save', changes: { index: number; action: 'reserve' | 'cancel' }[]): void;
}>();

const { findPizza: findMenuPizza } = useMenu();

const draft = ref<Record<number, Slice['status']>>({});

watch(
  () => props.pizza,
  (p) => {
    if (!p) {
      draft.value = {};

      return;
    }

    const map: Record<number, Slice['status']> = {};

    for (const s of p.slices) {
      map[s.index] = s.status;
    }

    draft.value = map;
  },
  { immediate: true },
);

const title = computed(() => {
  if (!props.pizza) {
    return '';
  }

  const a = findMenuPizza(props.pizza.halfA);
  const b = props.pizza.halfB ? findMenuPizza(props.pizza.halfB) : null;

  if (!b || props.pizza.halfA === props.pizza.halfB) {
    return a?.name ?? 'Пицца';
  }

  return `${a?.name ?? '?'} + ${b?.name ?? '?'}`;
});

const draftSlices = computed(() => {
  if (!props.pizza) {
    return [];
  }

  return props.pizza.slices.map((s) => {
    const status = draft.value[s.index] ?? s.status;

    let ownerId = s.ownerId;

    if (status === 'free') {
      ownerId = null;
    } else if (status === 'reserved' && s.status === 'free') {
      // только что выбрано в draft — владелец текущий пользователь
      ownerId = props.currentUserId;
    } else if (status === 'reserved' && s.status === 'reserved') {
      ownerId = s.ownerId;
    }

    return { ...s, status, ownerId };
  });
});

const reservedCount = computed(() => {
  return draftSlices.value.filter((s) => s.status === 'reserved' || s.status === 'abandoned')
    .length;
});

const hasChanges = computed(() => {
  if (!props.pizza) {
    return false;
  }

  return props.pizza.slices.some((s) => (draft.value[s.index] ?? s.status) !== s.status);
});

function onSelect(index: number) {
  if (!props.pizza || !props.canEdit || !props.currentUserId) {
    return;
  }

  const draftSlice = draftSlices.value.find((s) => s.index === index);

  if (!draftSlice) {
    return;
  }

  if (draftSlice.status === 'free') {
    draft.value[index] = 'reserved';

    return;
  }

  if (draftSlice.status === 'reserved' && draftSlice.ownerId === props.currentUserId) {
    draft.value[index] = 'free';
  }
}

function save() {
  if (!props.pizza) {
    return;
  }

  const changes: { index: number; action: 'reserve' | 'cancel' }[] = [];

  for (const s of props.pizza.slices) {
    const target = draft.value[s.index] ?? s.status;

    if (target === 'reserved' && s.status === 'free') {
      changes.push({ index: s.index, action: 'reserve' });
    } else if (target === 'free' && s.status === 'reserved' && s.ownerId === props.currentUserId) {
      changes.push({ index: s.index, action: 'cancel' });
    }
  }

  emit('save', changes);
}
</script>

<template>
  <div v-if="open && pizza" class="modal-backdrop" @click.self="emit('close')">
    <div class="card modal-card">
      <div class="modal-head">
        <h2 class="modal-title">{{ title }}</h2>
        <span class="badge" :class="reservedCount >= 6 ? 'badge-ok' : 'badge-warn'">
          {{ reservedCount >= 6 ? `Добор ${reservedCount}/6` : `Недобор ${reservedCount}/6` }}
        </span>
      </div>

      <div class="circle-wrap">
        <PizzaCircle
          :slices="draftSlices"
          :current-user-id="currentUserId"
          :interactive="canEdit"
          :size="260"
          @select="onSelect"
        />
      </div>

      <p class="muted modal-hint">
        {{
          canEdit
            ? 'Кликните по свободному куску, чтобы выбрать. По своему — чтобы снять выбор.'
            : 'Сбор закрыт — бронь недоступна.'
        }}
      </p>

      <div class="modal-actions">
        <button class="btn" @click="emit('close')">Закрыть</button>
        <button v-if="canEdit" class="btn btn-primary" :disabled="!hasChanges" @click="save">
          Сохранить
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(43, 33, 24, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 25;
  animation: fade-in 0.15s ease;
}

.modal-card {
  max-width: 420px;
  width: 100%;
  max-height: 90vh;
  overflow-y: auto;
  box-shadow: var(--shadow-lg);
  animation: pop-in 0.18s ease;
}

.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.modal-title {
  margin: 0;
  font-size: 17px;
}

.circle-wrap {
  display: flex;
  justify-content: center;
  padding: 8px 0 4px;
}

.modal-hint {
  margin: 8px 0 14px;
  text-align: center;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes pop-in {
  from {
    opacity: 0;
    transform: scale(0.96);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
</style>
