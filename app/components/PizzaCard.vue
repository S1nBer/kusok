<script setup lang="ts">
import type { Pizza } from '~/types/gathering.types';

interface Props {
  pizza: Pizza;
  currentUserId: string | null;
  userNames: Record<string, string>;
  variant: 'all' | 'mine';
  isOpen: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'open'): void;
  (e: 'cancel', sliceIndex: number): void;
  (e: 'abandon', sliceIndex: number): void;
}>();

const { findPizza: findMenuPizza } = useMenu();

const title = computed(() => {
  const a = findMenuPizza(props.pizza.halfA);
  const b = props.pizza.halfB ? findMenuPizza(props.pizza.halfB) : null;

  if (!b || props.pizza.halfA === props.pizza.halfB) {
    return a?.name ?? 'Пицца';
  }

  return `${a?.name ?? '?'} + ${b?.name ?? '?'}`;
});

const isVegetarian = computed(() => {
  const a = findMenuPizza(props.pizza.halfA);
  const b = props.pizza.halfB ? findMenuPizza(props.pizza.halfB) : null;

  if (!a) {
    return false;
  }

  if (!b || props.pizza.halfA === props.pizza.halfB) {
    return a.vegetarian;
  }

  return a.vegetarian && b.vegetarian;
});

const reservedCount = computed(() => {
  return props.pizza.slices.filter((s) => isOccupied(s)).length;
});

const badgeClass = computed(() => {
  if (props.isOpen === false) {
    return reservedCount.value >= 6 ? 'badge badge-ok' : 'badge badge-danger';
  }

  return reservedCount.value >= 6 ? 'badge badge-ok' : 'badge badge-warn';
});

const badgeText = computed(() => {
  if (!props.isOpen) {
    return reservedCount.value >= 6 ? `Заказано ${reservedCount.value}/8` : 'Отменена';
  }

  return reservedCount.value >= 6
    ? `Добор ${reservedCount.value}/8`
    : `Недобор ${reservedCount.value}/8`;
});

const mySlices = computed(() => {
  return props.pizza.slices.filter((s) => s.ownerId === props.currentUserId);
});

const owners = computed(() => {
  return props.pizza.slices
    .filter((s) => s.ownerId)
    .map((s) => ({
      index: s.index,
      name: props.userNames[s.ownerId as string] ?? s.ownerId ?? '?',
      status: s.status,
    }));
});
</script>

<template>
  <div
    class="card pizza-card"
    :class="{ 'pizza-card-clickable': variant === 'all' }"
    @click="variant === 'all' ? emit('open') : undefined"
  >
    <div class="pizza-head" @click="variant === 'mine' ? emit('open') : undefined">
      <strong class="pizza-title">
        {{ title }}
        <span v-if="isVegetarian" class="veg-icon" title="Вегетарианская">🌿</span>
      </strong>
      <span :class="badgeClass">{{ badgeText }}</span>
    </div>

    <div
      class="pizza-preview"
      :class="{ 'pizza-preview-clickable': variant === 'mine' }"
      @click="variant === 'mine' ? emit('open') : undefined"
    >
      <PizzaCircle
        :slices="pizza.slices"
        :current-user-id="currentUserId"
        :interactive="false"
        :show-numbers="false"
        :size="88"
      />
      <div class="pizza-meta">
        <template v-if="variant === 'all'">
          <span class="muted">Занято {{ reservedCount }} из 8</span>
          <span v-if="isOpen" class="pizza-open-hint">Нажмите, чтобы выбрать куски</span>
        </template>
        <template v-else>
          <span class="muted">
            Ваши куски:
            <template v-for="(slice, i) in mySlices" :key="slice.id">
              <span>№{{ slice.index + 1 }}<span v-if="i < mySlices.length - 1">, </span></span>
            </template>
          </span>
        </template>
      </div>
    </div>

    <p v-if="owners.length" class="slice-owners">
      <span
        v-for="o in owners"
        :key="o.index"
        class="slice-owner"
        :class="{ 'slice-owner-abandoned': o.status === 'abandoned' }"
      >
        №{{ o.index + 1 }} {{ o.name }}
      </span>
    </p>

    <div v-if="variant === 'mine'" class="my-slice-actions">
      <template v-for="slice in mySlices" :key="slice.id">
        <button v-if="isOpen" class="btn btn-small" @click.stop="emit('cancel', slice.index)">
          Отменить №{{ slice.index + 1 }}
        </button>
        <button
          v-else
          class="btn btn-small"
          :class="slice.status === 'abandoned' ? 'btn-abandon-active' : 'btn-abandon'"
          @click.stop="emit('abandon', slice.index)"
        >
          {{
            slice.status === 'abandoned'
              ? `Передумал, заберу №${slice.index + 1}`
              : `Не смогу забрать №${slice.index + 1}`
          }}
        </button>
      </template>
    </div>
  </div>
</template>

<style scoped>
.pizza-card {
  margin-bottom: 12px;
}

.pizza-card-clickable {
  cursor: pointer;
  transition:
    box-shadow 0.15s ease,
    transform 0.1s ease;
}

.pizza-card-clickable:hover {
  box-shadow: var(--shadow-lg);
}

.pizza-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.pizza-title {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.veg-icon {
  font-size: 13px;
  cursor: help;
  filter: saturate(0.9);
}

.pizza-preview {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 12px;
}

.pizza-preview-clickable {
  cursor: pointer;
}

.pizza-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pizza-open-hint {
  font-size: 12px;
  color: var(--primary);
  font-weight: 500;
}

.my-slice-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.btn-small {
  padding: 5px 10px;
  font-size: 13px;
}

.btn-abandon {
  border-color: var(--danger);
  color: var(--danger);
}

.btn-abandon-active {
  border-color: var(--ok);
  color: var(--ok);
}

.slice-owners {
  margin: 0 0 8px;
  font-size: 12px;
  color: var(--muted);
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.slice-owner {
  background: var(--slice-free);
  border-radius: 6px;
  padding: 2px 6px;
}

.slice-owner-abandoned {
  background: var(--danger-bg);
  color: var(--danger);
}
</style>
