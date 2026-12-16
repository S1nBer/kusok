import { defineStore } from 'pinia';
import { usePeople, type Person } from '~/composables/usePeople';
import { useMenu } from '~/composables/useMenu';

export type SliceStatus = 'free' | 'reserved' | 'abandoned';
export type GatheringStatus = 'open' | 'deadline_passed' | 'archived';

export interface Slice {
  id: string;
  index: number;
  half: 'A' | 'B';
  status: SliceStatus;
  ownerId: string | null;
}

export interface Pizza {
  id: string;
  halfA: string;
  halfB: string | null;
  slices: Slice[];
  createdAt: number;
}

export interface Notification {
  id: string;
  type: 'warn' | 'info';
  text: string;
  createdAt: number;
}

interface State {
  pizzas: Pizza[];
  participants: Person[];
  currentUserId: string | null;
  hostId: string | null;
  deadlineAt: number | null;
  status: GatheringStatus;
  notifications: Notification[];
}

const STORAGE_KEY = 'kusok.state.v2';

function loadFromStorage(): Partial<State> | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return null;
    }

    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export const useGatheringStore = defineStore('gathering', {
  state: (): State => ({
    pizzas: [],
    participants: [],
    currentUserId: null,
    hostId: null,
    deadlineAt: null,
    status: 'archived',
    notifications: [],
  }),

  getters: {
    currentUser(state): Person | null {
      if (!state.currentUserId) {
        return null;
      }

      return state.participants.find((p) => p.id === state.currentUserId) ?? null;
    },

    isHost(state): boolean {
      return !!state.currentUserId && state.currentUserId === state.hostId;
    },

    isOpen(state): boolean {
      return state.status === 'open';
    },

    isDeadlinePassed(state): boolean {
      return state.status === 'deadline_passed';
    },

    isArchived(state): boolean {
      return state.status === 'archived';
    },

    hasGathering(state): boolean {
      return state.status !== 'archived' && state.deadlineAt !== null;
    },

    activePizzas(state): Pizza[] {
      return state.pizzas.filter((p) => p.slices.some((s) => s.status !== 'free'));
    },

    myPizzas(state): Pizza[] {
      const uid = state.currentUserId;

      if (!uid) {
        return [];
      }

      return state.pizzas.filter((p) => p.slices.some((s) => s.ownerId === uid));
    },

    msLeft(state): number {
      if (!state.deadlineAt) {
        return 0;
      }

      return Math.max(0, state.deadlineAt - Date.now());
    },
  },

  actions: {
    init() {
      const people = usePeople();
      const saved = loadFromStorage();

      if (!this.participants.length) {
        this.participants = saved?.participants?.length ? saved.participants : [...people.all];
      }

      if (saved) {
        if (saved.pizzas) {
          this.pizzas = saved.pizzas;
        }

        if (saved.currentUserId) {
          this.currentUserId = saved.currentUserId;
        }

        if (saved.hostId) {
          this.hostId = saved.hostId;
        }

        if (saved.deadlineAt) {
          this.deadlineAt = saved.deadlineAt;
        }

        if (saved.status) {
          this.status = saved.status;
        }
      }

      if (!this.hostId) {
        this.hostId = 'anya';
      }

      // если сбор был открыт, а время уже вышло — переводим в deadline_passed
      if (this.status === 'open' && this.deadlineAt && Date.now() >= this.deadlineAt) {
        this.applyDeadline();
      }

      this.persist();
    },

    persist() {
      if (typeof window === 'undefined') {
        return;
      }

      const data = {
        pizzas: this.pizzas,
        participants: this.participants,
        currentUserId: this.currentUserId,
        hostId: this.hostId,
        deadlineAt: this.deadlineAt,
        status: this.status,
      };

      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    },

    login(userId: string) {
      const exists = this.participants.some((p) => p.id === userId);

      if (!exists) {
        return false;
      }

      this.currentUserId = userId;
      this.persist();

      return true;
    },

    logout() {
      this.currentUserId = null;
      this.persist();
    },

    // ---- создание сбора (только хост) ----

    createGathering(deadlineMinutes: number) {
      if (!this.hostId || this.currentUserId !== this.hostId) {
        return false;
      }

      if (deadlineMinutes <= 0) {
        return false;
      }

      this.pizzas = [];
      this.deadlineAt = Date.now() + deadlineMinutes * 60 * 1000;
      this.status = 'open';
      this.persist();

      return true;
    },

    // ---- дедлайн ----

    applyDeadline() {
      if (this.status !== 'open') {
        return;
      }

      const menu = useMenu();

      for (const pizza of this.pizzas) {
        const reserved = pizza.slices.filter((s) => s.status === 'reserved').length;
        const isValid = reserved >= menu.menu.min_slices_to_order;

        if (!isValid) {
          for (const s of pizza.slices) {
            if (s.status === 'reserved') {
              s.status = 'free';
              s.ownerId = null;
            }
          }
        }
      }

      this.status = 'deadline_passed';
      this.persist();
    },

    checkDeadline() {
      if (this.status === 'open' && this.deadlineAt && Date.now() >= this.deadlineAt) {
        this.applyDeadline();
      }
    },

    // ---- закрытие сбора (только хост, только после дедлайна) ----

    closeGathering() {
      if (!this.isHost) {
        return false;
      }

      if (this.status !== 'deadline_passed') {
        return false;
      }

      this.pizzas = [];
      this.deadlineAt = null;
      this.status = 'archived';
      this.persist();

      return true;
    },

    // ---- демо-перемотка (двигает дедлайн в прошлое) ----

    demoFastForward(ms: number) {
      if (this.status !== 'open' || !this.deadlineAt) {
        return;
      }

      this.deadlineAt -= ms;

      if (Date.now() >= this.deadlineAt) {
        this.applyDeadline();
      }

      this.persist();
    },

    demoToDeadline() {
      if (this.status !== 'open') {
        return;
      }

      this.deadlineAt = Date.now();
      this.applyDeadline();
    },

    // ---- действия с кусками ----

    createPizza(halfAId: string, halfBId: string | null, ownerId: string, sliceIndices: number[]) {
      if (this.status !== 'open' || !sliceIndices.length) {
        return null;
      }

      const id = `pz_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const slices: Slice[] = [];
      const halfASlots = halfBId ? 4 : 8;

      for (let i = 0; i < 8; i++) {
        const half: 'A' | 'B' = i < halfASlots ? 'A' : 'B';
        const isReserved = sliceIndices.includes(i);

        slices.push({
          id: `${id}_s${i}`,
          index: i,
          half,
          status: isReserved ? 'reserved' : 'free',
          ownerId: isReserved ? ownerId : null,
        });
      }

      const pizza: Pizza = {
        id,
        halfA: halfAId,
        halfB: halfBId,
        slices,
        createdAt: Date.now(),
      };

      this.pizzas.push(pizza);
      this.persist();

      return pizza;
    },

    reserveSlice(pizzaId: string, sliceIndex: number, ownerId: string) {
      if (this.status !== 'open') {
        return false;
      }

      const pizza = this.pizzas.find((p) => p.id === pizzaId);

      if (!pizza) {
        return false;
      }

      const slice = pizza.slices.find((s) => s.index === sliceIndex);

      if (!slice || slice.status !== 'free') {
        return false;
      }

      slice.status = 'reserved';
      slice.ownerId = ownerId;
      this.persist();

      return true;
    },

    cancelSlice(pizzaId: string, sliceIndex: number, ownerId: string) {
      if (this.status !== 'open') {
        return false;
      }

      const pizza = this.pizzas.find((p) => p.id === pizzaId);

      if (!pizza) {
        return false;
      }

      const slice = pizza.slices.find((s) => s.index === sliceIndex);

      if (!slice || slice.ownerId !== ownerId) {
        return false;
      }

      const menu = useMenu();
      const reservedBefore = pizza.slices.filter((s) => s.status === 'reserved').length;
      const wasValid = reservedBefore >= menu.menu.min_slices_to_order;
      const willBeValid = reservedBefore - 1 >= menu.menu.min_slices_to_order;

      slice.status = 'free';
      slice.ownerId = null;

      const stillHasReserved = pizza.slices.some((s) => s.status === 'reserved');

      if (!stillHasReserved) {
        this.pizzas = this.pizzas.filter((p) => p.id !== pizzaId);
        this.persist();

        return true;
      }

      if (wasValid && !willBeValid) {
        const a = menu.menu.pizzas.find((p) => p.id === pizza.halfA);
        const b = pizza.halfB ? menu.menu.pizzas.find((p) => p.id === pizza.halfB) : null;
        const title =
          !b || pizza.halfA === pizza.halfB
            ? (a?.name ?? 'Пицца')
            : `${a?.name ?? '?'} + ${b?.name ?? '?'}`;

        const remainingOwners = [
          ...new Set(
            pizza.slices
              .filter((s) => s.status === 'reserved' && s.ownerId)
              .map((s) => s.ownerId as string),
          ),
        ];

        const names = remainingOwners
          .map((id) => this.participants.find((p) => p.id === id)?.name ?? id)
          .join(', ');

        this.notify(
          'warn',
          `Пицца «${title}»: недобор ${reservedBefore - 1}/${menu.menu.min_slices_to_order}. ${names ? `${names}, что-то предпринимайте.` : 'Что-то предпринимайте.'}`,
        );
      }

      this.persist();

      return true;
    },

    toggleAbandoned(pizzaId: string, sliceIndex: number, ownerId: string) {
      if (this.status !== 'deadline_passed') {
        return false;
      }

      const pizza = this.pizzas.find((p) => p.id === pizzaId);

      if (!pizza) {
        return false;
      }

      const slice = pizza.slices.find((s) => s.index === sliceIndex);

      if (!slice || slice.ownerId !== ownerId) {
        return false;
      }

      if (slice.status === 'reserved') {
        slice.status = 'abandoned';
      } else if (slice.status === 'abandoned') {
        slice.status = 'reserved';
      } else {
        return false;
      }

      this.persist();

      return true;
    },

    notify(type: 'warn' | 'info', text: string) {
      const id = `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      this.notifications.push({ id, type, text, createdAt: Date.now() });

      // авто-удаление через 6 секунд
      setTimeout(() => {
        this.notifications = this.notifications.filter((n) => n.id !== id);
      }, 6000);
    },
  },
});
