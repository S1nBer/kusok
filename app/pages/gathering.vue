<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { useGatheringStore } from '~/stores/gathering.store';
import { useMenu } from '~/composables/useMenu';
import { calculatePricing } from '~/utils/pricing';
import { formatKopecks, formatDuration } from '~/utils/format';
import {
  createGathering,
  checkDeadline,
  closeGathering,
  demoFastForward,
  demoToDeadline,
  createPizza,
  reserveSlice,
  cancelSlice,
  toggleAbandoned,
} from '~/usecases/gathering';

const store = useGatheringStore();
const { menu, findPizza: findMenuPizza } = useMenu();
const router = useRouter();

const activeTab = ref<'mine' | 'all'>('all');
const showAddForm = ref(false);
const newHalfA = ref('');
const newHalfB = ref('');
const selectedSlices = ref<number[]>([]);
const selectedPizzaId = ref<string | null>(null);

// создание сбора
const showCreateForm = ref(false);
const createPreset = ref<number | 'custom'>(60);
const createCustomMinutes = ref(45);

const now = ref(Date.now());

const confirmState = ref<{
  open: boolean;
  title: string;
  text: string;
  confirmText?: string;
  danger?: boolean;
  onConfirm: (() => void) | null;
}>({
  open: false,
  title: '',
  text: '',
  onConfirm: null,
});

let timer: ReturnType<typeof setInterval> | null = null;

onMounted(() => {
  store.init();
  checkDeadline(store);

  if (!store.currentUserId) {
    router.push('/');

    return;
  }

  if (store.isOpen) {
    activeTab.value = store.myPizzas.length > 0 ? 'mine' : 'all';
  }

  timer = setInterval(() => {
    now.value = Date.now();
    checkDeadline(store);
  }, 1000);
});

onUnmounted(() => {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
});

watch(
  () => store.currentUserId,
  (uid) => {
    if (!uid) {
      return;
    }

    if (store.isOpen) {
      activeTab.value = store.myPizzas.length > 0 ? 'mine' : 'all';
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

const pricing = computed(() => {
  return calculatePricing({
    pizzas: store.pizzas,
    menu,
    participantOrder: store.participants.map((p) => p.id),
  });
});

const myTotal = computed(() => {
  if (!store.currentUserId) {
    return null;
  }

  return pricing.value.participants.find((p) => p.participantId === store.currentUserId) ?? null;
});

const deadlineLabel = computed(() => {
  if (store.isDeadlinePassed) {
    return 'Дедлайн прошёл — заказ оформлен';
  }

  const msLeft = store.deadlineAt ? Math.max(0, store.deadlineAt - now.value) : 0;

  return `До дедлайна: ${formatDuration(msLeft)}`;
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

const selectedPizza = computed(() => {
  if (!selectedPizzaId.value) {
    return null;
  }

  return store.pizzas.find((p) => p.id === selectedPizzaId.value) ?? null;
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

const validPizzasLabel = computed(() => {
  return store.isDeadlinePassed ? 'Пицц в заказе' : 'Пицц набирается';
});

const pizzasSumLabel = computed(() => {
  return store.isDeadlinePassed ? 'Стоимость заказа' : 'Сумма набранных пицц';
});

const anyModalOpen = computed(() => {
  return (
    showAddForm.value || showCreateForm.value || confirmState.value.open || !!selectedPizzaId.value
  );
});

useBodyScrollLock(() => anyModalOpen.value);

function logout() {
  store.logout();
  router.push('/');
}

function pizzaTitle(halfA: string, halfB: string | null) {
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

  return p.slices.filter((s) => isOccupied(s)).length;
}

function badgeClass(count: number) {
  if (store.isDeadlinePassed) {
    return count >= menu.min_slices_to_order ? 'badge badge-ok' : 'badge badge-danger';
  }

  return count >= menu.min_slices_to_order ? 'badge badge-ok' : 'badge badge-warn';
}

function badgeText(count: number) {
  if (store.isDeadlinePassed) {
    return count >= menu.min_slices_to_order ? `Заказано ${count}/8` : 'Отменена';
  }

  return count >= menu.min_slices_to_order ? `Добор ${count}/8` : `Недобор ${count}/8`;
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

  createPizza(store, newHalfA.value, halfB, store.currentUserId, selectedSlices.value);
  showAddForm.value = false;
}

function cancelMine(pizzaId: string, sliceIndex: number) {
  if (!store.currentUserId) {
    return;
  }

  const pizza = store.pizzas.find((p) => p.id === pizzaId);

  if (!pizza) {
    return;
  }

  const reserved = pizza.slices.filter((s) => s.status === 'reserved').length;
  const wasValid = reserved >= menu.min_slices_to_order;
  const willBeValid = reserved - 1 >= menu.min_slices_to_order;

  if (wasValid && !willBeValid) {
    askConfirm(
      {
        title: 'Отменить кусок?',
        text: `После отмены в пицце останется ${reserved - 1}/${menu.min_slices_to_order} кусков — она не поедет, если не добрать.`,
        confirmText: 'Отменить кусок',
        danger: true,
      },
      () => {
        cancelSlice(store, pizzaId, sliceIndex, store.currentUserId!);
      },
    );

    return;
  }

  cancelSlice(store, pizzaId, sliceIndex, store.currentUserId);
}

function toggleAbandonMine(pizzaId: string, sliceIndex: number) {
  if (!store.currentUserId) {
    return;
  }

  toggleAbandoned(store, pizzaId, sliceIndex, store.currentUserId);
}

function openCreateForm() {
  createPreset.value = 60;
  createCustomMinutes.value = 45;
  showCreateForm.value = true;
}

function submitCreate() {
  const minutes = createPreset.value === 'custom' ? createCustomMinutes.value : createPreset.value;

  if (minutes <= 0) {
    return;
  }

  createGathering(store, minutes);
  showCreateForm.value = false;
  activeTab.value = 'all';
}

function confirmCloseGathering() {
  askConfirm(
    {
      title: 'Закрыть сбор?',
      text: 'Заказ оформлен, суммы зафиксированы. После закрытия данные пицц будут удалены, и можно будет создать новый сбор.',
      confirmText: 'Закрыть сбор',
      danger: true,
    },
    () => {
      closeGathering(store);
    },
  );
}

function halfPrice(p: { price: number }) {
  return Math.round(p.price / 2);
}

function askConfirm(
  opts: { title: string; text: string; confirmText?: string; danger?: boolean },
  onConfirm: () => void,
) {
  confirmState.value = { open: true, ...opts, onConfirm };
}

function onConfirmOk() {
  const cb = confirmState.value.onConfirm;
  confirmState.value.open = false;
  confirmState.value.onConfirm = null;
  cb?.();
}

function onConfirmCancel() {
  confirmState.value.open = false;
  confirmState.value.onConfirm = null;
}

function onUserSelect(id: string) {
  if (!id || id === store.currentUserId) {
    return;
  }

  store.login(id);
}

function openPizzaModal(pizzaId: string) {
  selectedPizzaId.value = pizzaId;
}

function closePizzaModal() {
  selectedPizzaId.value = null;
}

function onPizzaSave(changes: { index: number; action: 'reserve' | 'cancel' }[]) {
  if (!selectedPizzaId.value || !store.currentUserId) {
    return;
  }

  const pizzaId = selectedPizzaId.value;

  for (const c of changes) {
    if (c.action === 'reserve') {
      reserveSlice(store, pizzaId, c.index, store.currentUserId);
    } else if (c.action === 'cancel') {
      reserveSlice(store, pizzaId, c.index, store.currentUserId);
      cancelSlice(store, pizzaId, c.index, store.currentUserId);
    }
  }

  selectedPizzaId.value = null;
}

function isVegetarianPizza(halfA: string, halfB: string | null): boolean {
  const a = findMenuPizza(halfA);
  const b = halfB ? findMenuPizza(halfB) : null;

  if (!a) {
    return false;
  }

  if (!b || halfA === halfB) {
    return a.vegetarian;
  }

  return a.vegetarian && b.vegetarian;
}
</script>

<template>
  <div v-if="store.currentUser" class="container">
    <div class="header">
      <h1>Кусок</h1>
      <div class="header-user">
        <span class="muted">Вы:</span>
        <select
          class="input user-select"
          :value="store.currentUserId"
          @change="onUserSelect(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="p in store.participants" :key="p.id" :value="p.id">
            {{ p.name }}
          </option>
        </select>
        <button class="btn" @click="logout">Выйти</button>
      </div>
    </div>

    <div v-if="store.notifications.length" class="notifications">
      <div
        v-for="n in store.notifications"
        :key="n.id"
        class="notification"
        :class="n.type === 'warn' ? 'notification-warn' : 'notification-info'"
      >
        {{ n.text }}
      </div>
    </div>

    <!-- СОСТОЯНИЕ: СБОРА НЕТ (archived) -->
    <template v-if="store.isArchived">
      <div class="card empty-state">
        <p v-if="store.isHost" class="empty-title">Сбор закрыт. Можно создать новый.</p>
        <p v-else class="empty-title">Сбор закрыт. Ждём, пока Аня создаст новый.</p>

        <button v-if="store.isHost" class="btn btn-primary" @click="openCreateForm">
          Создать сбор
        </button>
      </div>
    </template>

    <!-- СОСТОЯНИЕ: СБОР ЕСТЬ (open или deadline_passed) -->
    <template v-else>
      <!-- панель времени -->
      <div class="card time-panel">
        <div class="time-row">
          <span class="muted">{{ deadlineLabel }}</span>
          <span v-if="store.isDeadlinePassed" class="badge badge-danger">Дедлайн</span>
        </div>

        <!-- демо-перемотка (только в open) -->
        <div v-if="store.isOpen" class="time-actions">
          <button class="btn btn-small" @click="demoFastForward(store, 15 * 60 * 1000)">
            +15 мин
          </button>
          <button class="btn btn-small" @click="demoFastForward(store, 60 * 60 * 1000)">
            +1 час
          </button>
          <button class="btn btn-small" @click="demoToDeadline(store)">К дедлайну</button>
        </div>
      </div>

      <!-- после дедлайна: кнопка закрытия у хоста -->
      <div v-if="store.isDeadlinePassed && store.isHost" class="card close-panel">
        <p class="muted close-hint">
          Заказ оформлен, суммы зафиксированы. Когда все разобрались — закройте сбор.
        </p>
        <button class="btn btn-primary" @click="confirmCloseGathering">Закрыть сбор</button>
      </div>

      <!-- итог сбора -->
      <!-- итог сбора -->
      <div v-if="pricing.participants.length > 0" class="card summary-card">
        <div class="summary-row">
          <span class="muted">{{ validPizzasLabel }}</span>
          <strong>{{ pricing.validPizzaCount }}</strong>
        </div>
        <div class="summary-row">
          <span class="muted">{{ pizzasSumLabel }}</span>
          <span>{{ formatKopecks(pricing.subtotalKopecks) }}</span>
        </div>
        <div v-if="pricing.discountPercent > 0" class="summary-row">
          <span class="muted">Скидка {{ pricing.discountPercent }}%</span>
          <span class="summary-discount">−{{ formatKopecks(pricing.discountKopecks) }}</span>
        </div>
        <div v-if="pricing.deliveryTotalKopecks > 0" class="summary-row">
          <span class="muted">Доставка</span>
          <span>{{ formatKopecks(pricing.deliveryTotalKopecks) }}</span>
        </div>
        <div class="summary-row summary-total">
          <span>Итого</span>
          <strong>{{ formatKopecks(pricing.totalKopecks) }}</strong>
        </div>
      </div>

      <!-- моя сумма -->
      <div v-if="myTotal" class="card my-total-card">
        <div class="summary-row">
          <strong>Ваша сумма</strong>
          <strong>{{ formatKopecks(myTotal.totalKopecks) }}</strong>
        </div>
        <div class="summary-row">
          <span class="muted">Куски</span>
          <span>{{ formatKopecks(myTotal.slicesKopecks) }}</span>
        </div>
        <div v-if="myTotal.deliveryKopecks > 0" class="summary-row">
          <span class="muted">Доставка</span>
          <span>{{ formatKopecks(myTotal.deliveryKopecks) }}</span>
        </div>
        <div v-if="myTotal.roundingKopecks > 0" class="summary-row">
          <span class="muted">Округление копеек</span>
          <span>+{{ formatKopecks(myTotal.roundingKopecks) }}</span>
        </div>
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
        <button v-if="store.isOpen" class="btn btn-primary add-btn" @click="openAddForm">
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
          class="card pizza-card pizza-card-clickable"
          @click="openPizzaModal(pizza.id)"
        >
          <div class="pizza-head">
            <strong class="pizza-title">
              {{ pizzaTitle(pizza.halfA, pizza.halfB) }}
              <span
                v-if="isVegetarianPizza(pizza.halfA, pizza.halfB)"
                class="veg-icon"
                title="Вегетарианская"
              >
                🌿
              </span>
            </strong>
            <span :class="badgeClass(reservedCount(pizza.id))">
              {{ badgeText(reservedCount(pizza.id)) }}
            </span>
          </div>

          <div class="pizza-preview">
            <PizzaCircle
              :slices="pizza.slices"
              :current-user-id="store.currentUserId"
              :interactive="false"
              :show-numbers="false"
              :size="88"
            />
            <div class="pizza-meta">
              <span class="muted">Занято {{ reservedCount(pizza.id) }} из 8</span>
              <span v-if="store.isOpen" class="pizza-open-hint">
                Нажмите, чтобы выбрать куски
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- ВКЛАДКА «МОИ КУСКИ» -->
      <div v-else>
        <div v-if="store.myPizzas.length === 0" class="card">
          <p class="muted" style="margin: 0">Вы пока не забронировали ни одного куска.</p>
        </div>

        <div v-for="pizza in store.myPizzas" :key="pizza.id" class="card pizza-card">
          <div class="pizza-head" @click="openPizzaModal(pizza.id)">
            <strong class="pizza-title">
              {{ pizzaTitle(pizza.halfA, pizza.halfB) }}
              <span
                v-if="isVegetarianPizza(pizza.halfA, pizza.halfB)"
                class="veg-icon"
                title="Вегетарианская"
              >
                🌿
              </span>
            </strong>
            <span :class="badgeClass(reservedCount(pizza.id))">
              {{ badgeText(reservedCount(pizza.id)) }}
            </span>
          </div>

          <div class="pizza-preview pizza-preview-clickable" @click="openPizzaModal(pizza.id)">
            <PizzaCircle
              :slices="pizza.slices"
              :current-user-id="store.currentUserId"
              :interactive="false"
              :show-numbers="false"
              :size="88"
            />
            <div class="pizza-meta">
              <span class="muted my-slices-label">
                Ваши куски:
                <template
                  v-for="(slice, i) in pizza.slices.filter(
                    (s) => s.ownerId === store.currentUserId,
                  )"
                  :key="slice.id"
                >
                  <span
                    >№{{ slice.index + 1
                    }}<span
                      v-if="
                        i < pizza.slices.filter((s) => s.ownerId === store.currentUserId).length - 1
                      "
                      >,
                    </span></span
                  >
                </template>
              </span>
            </div>
          </div>

          <div class="my-slice-actions">
            <template
              v-for="slice in pizza.slices.filter((s) => s.ownerId === store.currentUserId)"
              :key="slice.id"
            >
              <button
                v-if="store.isOpen"
                class="btn btn-small"
                @click="cancelMine(pizza.id, slice.index)"
              >
                Отменить №{{ slice.index + 1 }}
              </button>
              <button
                v-else
                class="btn btn-small"
                :class="slice.status === 'abandoned' ? 'btn-abandon-active' : 'btn-abandon'"
                @click="toggleAbandonMine(pizza.id, slice.index)"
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
      </div>
    </template>

    <!-- ФОРМА ДОБАВЛЕНИЯ ПИЦЦЫ -->
    <div v-if="showAddForm" class="modal-backdrop">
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
          <button class="btn" @click="showAddForm = false">Отмена</button>
          <button
            class="btn btn-primary"
            :disabled="
              !newHalfA || !selectedSlices.length || (newHalfB !== '' && newHalfA === newHalfB)
            "
            @click="submitAddPizza"
          >
            Забронировать
          </button>
        </div>
      </div>
    </div>

    <!-- ФОРМА СОЗДАНИЯ СБОРА -->
    <div v-if="showCreateForm" class="modal-backdrop">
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
          <input
            v-model.number="createCustomMinutes"
            type="number"
            min="1"
            class="input field-gap"
          />
        </template>

        <div class="modal-actions">
          <button class="btn" @click="showCreateForm = false">Отмена</button>
          <button class="btn btn-primary" @click="submitCreate">Создать</button>
        </div>
      </div>
    </div>

    <ConfirmModal
      :open="confirmState.open"
      :title="confirmState.title"
      :text="confirmState.text"
      :confirm-text="confirmState.confirmText"
      :danger="confirmState.danger"
      @confirm="onConfirmOk"
      @cancel="onConfirmCancel"
    />

    <PizzaModal
      :open="!!selectedPizzaId"
      :pizza="selectedPizza"
      :current-user-id="store.currentUserId"
      :can-edit="store.isOpen"
      @close="closePizzaModal"
      @save="onPizzaSave"
    />
  </div>
</template>

<style scoped>
.header-user {
  display: flex;
  align-items: center;
  gap: 8px;
}

.empty-state {
  text-align: center;
  padding: 32px 16px;
}

.empty-title {
  margin: 0 0 16px;
  font-size: 16px;
}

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

.btn-abandon {
  border-color: var(--danger);
  color: var(--danger);
}

.btn-abandon-active {
  border-color: var(--ok);
  color: var(--ok);
}

.close-panel {
  margin-bottom: 12px;
  border-color: var(--primary);
}

.close-hint {
  margin: 0 0 10px;
}

.summary-card {
  margin-bottom: 12px;
}

.summary-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 2px 0;
}

.summary-discount {
  color: var(--ok);
}

.summary-total {
  border-top: 1px solid var(--border);
  margin-top: 6px;
  padding-top: 8px;
}

.my-total-card {
  margin-bottom: 12px;
  border-color: var(--primary);
}

.add-btn {
  margin-bottom: 12px;
}

.pizza-card {
  margin-bottom: 12px;
}

.pizza-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.my-slice-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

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

.slices-hint {
  margin: 10px 0 4px;
}

.modal-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}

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
  border: 1px solid var(--border);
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

.user-select {
  width: auto;
  padding: 6px 10px;
  font-size: 13px;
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

.pizza-card-clickable {
  cursor: pointer;
  transition:
    box-shadow 0.15s ease,
    transform 0.1s ease;
}

.pizza-card-clickable:hover {
  box-shadow: var(--shadow-lg);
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
