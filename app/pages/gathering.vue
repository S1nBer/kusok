<script setup lang="ts">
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
} from '~/usecases/gathering.usecase';

const store = useGatheringStore();
const { menu } = useMenu();
const router = useRouter();

const activeTab = ref<'mine' | 'all'>('all');
const showAddForm = ref(false);
const selectedPizzaId = ref<string | null>(null);

// создание сбора
const showCreateForm = ref(false);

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

const selectedPizza = computed(() => {
  if (!selectedPizzaId.value) {
    return null;
  }

  return store.pizzas.find((p) => p.id === selectedPizzaId.value) ?? null;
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

const myPending = computed(() => {
  if (!store.currentUserId) {
    return null;
  }

  return pricing.value.pendingTotals.find((p) => p.participantId === store.currentUserId) ?? null;
});

const userNames = computed(() => {
  const map: Record<string, string> = {};

  for (const p of store.participants) {
    map[p.id] = p.name;
  }

  return map;
});

useBodyScrollLock(() => anyModalOpen.value);

function logout() {
  store.logout();
  router.push('/');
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
  showCreateForm.value = true;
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

function openAddForm() {
  showAddForm.value = true;
}

function onCreatePizza(payload: { halfA: string; halfB: string | null; sliceIndices: number[] }) {
  if (!store.currentUserId) {
    return;
  }

  createPizza(store, payload.halfA, payload.halfB, store.currentUserId, payload.sliceIndices);
  showAddForm.value = false;
}

function onCreateGathering(minutes: number) {
  createGathering(store, minutes);
  showCreateForm.value = false;
  activeTab.value = 'all';
}

function onDemoFastForward(ms: number) {
  demoFastForward(store, ms);
}

function onDemoToDeadline() {
  demoToDeadline(store);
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

    <Notifications :notifications="store.notifications" />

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
      <TimePanel
        :label="deadlineLabel"
        :is-open="store.isOpen"
        :is-deadline-passed="store.isDeadlinePassed"
        @fast-forward="onDemoFastForward"
        @to-deadline="onDemoToDeadline"
      />

      <!-- после дедлайна: кнопка закрытия у хоста -->
      <div v-if="store.isDeadlinePassed && store.isHost" class="card close-panel">
        <p class="muted close-hint">
          Заказ оформлен, суммы зафиксированы. Когда все разобрались — закройте сбор.
        </p>
        <button class="btn btn-primary" @click="confirmCloseGathering">Закрыть сбор</button>
      </div>

      <!-- итог сбора -->
      <SummaryCard
        :pricing="pricing"
        :my-total="myTotal"
        :my-pending="myPending"
        :valid-pizzas-label="validPizzasLabel"
        :pizzas-sum-label="pizzasSumLabel"
      />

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

        <PizzaCard
          v-for="pizza in store.activePizzas"
          :key="pizza.id"
          :pizza="pizza"
          :current-user-id="store.currentUserId"
          :user-names="userNames"
          variant="all"
          :is-open="store.isOpen"
          @open="openPizzaModal(pizza.id)"
        />
      </div>

      <!-- ВКЛАДКА «МОИ КУСКИ» -->
      <div v-else>
        <div v-if="store.myPizzas.length === 0" class="card">
          <p class="muted" style="margin: 0">Вы пока не забронировали ни одного куска.</p>
        </div>

        <PizzaCard
          v-for="pizza in store.myPizzas"
          :key="pizza.id"
          :pizza="pizza"
          :current-user-id="store.currentUserId"
          :user-names="userNames"
          variant="mine"
          :is-open="store.isOpen"
          @open="openPizzaModal(pizza.id)"
          @cancel="(i) => cancelMine(pizza.id, i)"
          @abandon="(i) => toggleAbandonMine(pizza.id, i)"
        />
      </div>
    </template>

    <!-- ФОРМА ДОБАВЛЕНИЯ ПИЦЦЫ -->
    <AddPizzaModal :open="showAddForm" @close="showAddForm = false" @create="onCreatePizza" />

    <!-- ФОРМА СОЗДАНИЯ СБОРА -->
    <CreateGatheringModal
      :open="showCreateForm"
      @close="showCreateForm = false"
      @create="onCreateGathering"
    />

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

.close-panel {
  margin-bottom: 12px;
  border-color: var(--primary);
}

.close-hint {
  margin: 0 0 10px;
}

.add-btn {
  margin-bottom: 12px;
}

.user-select {
  width: auto;
  padding: 6px 10px;
  font-size: 13px;
}
</style>
