<script setup lang="ts">
import { ref, onMounted, watch } from 'vue';
import { useGatheringStore } from '~/stores/gathering';
import { useMenu } from '~/composables/useMenu';

const store = useGatheringStore();
const { findPizza: findMenuPizza } = useMenu();
const router = useRouter();

const activeTab = ref<'mine' | 'all'>('all');
const showAddForm = ref(false);

// форма добавления пиццы
const newHalfA = ref('');
const newHalfB = ref(''); // '' = целая (одна половина)
const selectedSlices = ref<number[]>([]);

onMounted(() => {
  store.init();

  if (!store.currentUserId) {
    router.push('/');
    return;
  }

  // стартовая вкладка по правилу
  activeTab.value = store.myPizzas.length > 0 ? 'mine' : 'all';
});

// при смене пользователя (логаут/логин через роутер) — сбрасываем вкладку
watch(
  () => store.currentUserId,
  (uid) => {
    if (!uid) {
      return;
    }

    activeTab.value = store.myPizzas.length > 0 ? 'mine' : 'all';
  },
);

function logout() {
  store.logout();
  router.push('/');
}

function pizzaTitle(pizzaId: string, halfA: string, halfB: string | null) {
  const a = findMenuPizza(halfA);
  const b = halfB ? findMenuPizza(halfB) : null;

  if (!b || halfA === halfB) {
    return a?.name ?? 'Пицца';
  }

  return `${a?.name ?? '?'} + ${b?.name ?? '?'}`;
}

function reservedCount(pizzaId: string) {
  const p = store.pizzas.find((x) => x.id === pizzaId);

  if (!p) {
    return 0;
  }

  return p.slices.filter((s) => s.status === 'reserved').length;
}

function badgeClass(count: number) {
  return count >= 6 ? 'badge badge-ok' : 'badge badge-warn';
}

function badgeText(count: number) {
  return count >= 6 ? `Добор ${count}/6` : `Недобор ${count}/6`;
}

function onSliceClick(pizzaId: string, sliceIndex: number) {
  if (!store.currentUserId) {
    return;
  }

  const pizza = store.pizzas.find((p) => p.id === pizzaId);

  if (!pizza) {
    return;
  }

  const slice = pizza.slices.find((s) => s.index === sliceIndex);

  if (!slice) {
    return;
  }

  if (slice.status === 'free') {
    store.reserveSlice(pizzaId, sliceIndex, store.currentUserId);
  } else if (slice.ownerId === store.currentUserId) {
    store.cancelSlice(pizzaId, sliceIndex, store.currentUserId);
  }
}

function toggleSliceSelection(index: number) {
  const i = selectedSlices.value.indexOf(index);

  if (i === -1) {
    selectedSlices.value.push(index);
  } else {
    selectedSlices.value.splice(i, 1);
  }
}

function openAddForm() {
  newHalfA.value = '';
  newHalfB.value = '';
  selectedSlices.value = [];
  showAddForm.value = true;
}

function submitAddPizza() {
  if (!newHalfA.value || !store.currentUserId) {
    return;
  }

  if (!selectedSlices.value.length) {
    return;
  }

  const halfB = newHalfB.value === '' || newHalfB.value === newHalfA.value ? null : newHalfB.value;

  store.createPizza(newHalfA.value, halfB, store.currentUserId, selectedSlices.value);
  showAddForm.value = false;
}

function cancelMine(pizzaId: string, sliceIndex: number) {
  if (!store.currentUserId) {
    return;
  }

  store.cancelSlice(pizzaId, sliceIndex, store.currentUserId);
}
</script>

<template>
  <div v-if="store.currentUser" class="container">
    <div class="header">
      <h1>Кусок</h1>
      <div style="display: flex; align-items: center; gap: 8px">
        <span class="muted">Вы: {{ store.currentUser.name }}</span>
        <button class="btn" @click="logout">Выйти</button>
      </div>
    </div>

    <div class="card" style="margin-bottom: 12px">
      <span class="muted">До дедлайна: 2 ч 00 мин (заглушка)</span>
    </div>

    <div class="tabs">
      <button class="tab" :class="{ active: activeTab === 'mine' }" @click="activeTab = 'mine'">
        Мои куски
      </button>
      <button class="tab" :class="{ active: activeTab === 'all' }" @click="activeTab = 'all'">
        Все пиццы
      </button>
    </div>

    <!-- ВКЛАДКА «ВСЕ ПИЦЦЫ» -->
    <div v-if="activeTab === 'all'">
      <button class="btn btn-primary" style="margin-bottom: 12px" @click="openAddForm">
        Добавить пиццу
      </button>

      <div v-if="store.activePizzas.length === 0" class="card">
        <p class="muted" style="margin: 0">
          Пока никто не забронировал куски. Добавьте первую пиццу.
        </p>
      </div>

      <div
        v-for="pizza in store.activePizzas"
        :key="pizza.id"
        class="card"
        style="margin-bottom: 12px"
      >
        <div
          style="
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 8px;
          "
        >
          <strong>{{ pizzaTitle(pizza.id, pizza.halfA, pizza.halfB) }}</strong>
          <span :class="badgeClass(reservedCount(pizza.id))">{{
            badgeText(reservedCount(pizza.id))
          }}</span>
        </div>

        <template v-if="pizza.halfB">
          <div class="half-label">{{ findMenuPizza(pizza.halfA)?.name }}</div>
          <div class="slices" style="margin-bottom: 6px">
            <div
              v-for="slice in pizza.slices.filter((s) => s.half === 'A')"
              :key="slice.id"
              class="slice"
              :style="
                slice.status === 'reserved'
                  ? { background: 'var(--ok-bg)', borderColor: 'var(--ok)' }
                  : {}
              "
              @click="onSliceClick(pizza.id, slice.index)"
            >
              {{ slice.status === 'reserved' ? '✓' : slice.index + 1 }}
            </div>
          </div>
          <div class="half-label">{{ findMenuPizza(pizza.halfB)?.name }}</div>
          <div class="slices">
            <div
              v-for="slice in pizza.slices.filter((s) => s.half === 'B')"
              :key="slice.id"
              class="slice"
              :style="
                slice.status === 'reserved'
                  ? { background: 'var(--ok-bg)', borderColor: 'var(--ok)' }
                  : {}
              "
              @click="onSliceClick(pizza.id, slice.index)"
            >
              {{ slice.status === 'reserved' ? '✓' : slice.index + 1 }}
            </div>
          </div>
        </template>
        <template v-else>
          <div class="slices">
            <div
              v-for="slice in pizza.slices"
              :key="slice.id"
              class="slice"
              :style="
                slice.status === 'reserved'
                  ? { background: 'var(--ok-bg)', borderColor: 'var(--ok)' }
                  : {}
              "
              @click="onSliceClick(pizza.id, slice.index)"
            >
              {{ slice.status === 'reserved' ? '✓' : slice.index + 1 }}
            </div>
          </div>
        </template>
      </div>
    </div>

    <!-- ВКЛАДКА «МОИ КУСКИ» -->
    <div v-else>
      <div v-if="store.myPizzas.length === 0" class="card">
        <p class="muted" style="margin: 0">Вы пока не забронировали ни одного куска.</p>
      </div>

      <div v-for="pizza in store.myPizzas" :key="pizza.id" class="card" style="margin-bottom: 12px">
        <div
          style="
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 8px;
          "
        >
          <strong>{{ pizzaTitle(pizza.id, pizza.halfA, pizza.halfB) }}</strong>
          <span :class="badgeClass(reservedCount(pizza.id))">{{
            badgeText(reservedCount(pizza.id))
          }}</span>
        </div>
        <p class="muted" style="margin: 0 0 6px">
          Ваши куски:
          <template
            v-for="(slice, i) in pizza.slices.filter((s) => s.ownerId === store.currentUserId)"
            :key="slice.id"
          >
            <span
              >№{{ slice.index + 1
              }}<span
                v-if="i < pizza.slices.filter((s) => s.ownerId === store.currentUserId).length - 1"
                >,
              </span></span
            >
          </template>
        </p>
        <button
          v-for="slice in pizza.slices.filter((s) => s.ownerId === store.currentUserId)"
          :key="slice.id"
          class="btn"
          style="margin: 2px 4px 2px 0"
          @click="cancelMine(pizza.id, slice.index)"
        >
          Отменить кусок №{{ slice.index + 1 }}
        </button>
      </div>
    </div>

    <!-- ФОРМА ДОБАВЛЕНИЯ ПИЦЦЫ (простая модалка) -->
    <div
      v-if="showAddForm"
      style="
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.4);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        z-index: 10;
      "
    >
      <div class="card" style="max-width: 480px; width: 100%">
        <h2 style="margin: 0 0 12px; font-size: 16px">Новая пицца</h2>

        <label class="muted">Первая половина</label>
        <select v-model="newHalfA" class="input" style="margin-bottom: 10px">
          <option value="">— выберите —</option>
          <option v-for="p in useMenu().menu.pizzas" :key="p.id" :value="p.id">
            {{ p.name }} — {{ p.price }} ₽
          </option>
        </select>

        <label class="muted">Вторая половина (необязательно)</label>
        <select v-model="newHalfB" class="input" style="margin-bottom: 10px">
          <option value="">— целая пицца —</option>
          <option
            v-for="p in useMenu().menu.pizzas.filter((p) => p.half_allowed)"
            :key="p.id"
            :value="p.id"
          >
            {{ p.name }}
          </option>
        </select>

        <p class="muted" style="margin: 10px 0 4px">Выберите свои куски (индекс 1–8):</p>
        <div class="slices" style="margin-bottom: 12px">
          <div
            v-for="i in 8"
            :key="i - 1"
            class="slice"
            :style="
              selectedSlices.includes(i - 1)
                ? { background: 'var(--ok-bg)', borderColor: 'var(--ok)' }
                : {}
            "
            @click="toggleSliceSelection(i - 1)"
          >
            {{ i }}
          </div>
        </div>

        <div style="display: flex; gap: 8px; justify-content: flex-end">
          <button class="btn" @click="showAddForm = false">Отмена</button>
          <button
            class="btn btn-primary"
            :disabled="!newHalfA || !selectedSlices.length"
            @click="submitAddPizza"
          >
            Забронировать
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
