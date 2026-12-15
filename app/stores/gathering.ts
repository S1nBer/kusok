import { defineStore } from 'pinia';
import { usePeople, type Person } from '~/composables/usePeople';
import { useMenu } from '~/composables/useMenu';

export type SliceStatus = 'free' | 'reserved' | 'abandoned';
export type GatheringStatus = 'open' | 'closed';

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

interface State {
  pizzas: Pizza[];
  participants: Person[];
  currentUserId: string | null;
  deadlineAt: number | null;
  virtualNow: number;
  status: GatheringStatus;
}

const STORAGE_KEY = 'kusok.state.v1';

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
    deadlineAt: null,
    virtualNow: Date.now(),
    status: 'open',
  }),

  getters: {
    currentUser(state): Person | null {
      if (!state.currentUserId) {
        return null;
      }

      return state.participants.find((p) => p.id === state.currentUserId) ?? null;
    },

    isClosed(state): boolean {
      return state.status === 'closed';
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

      return Math.max(0, state.deadlineAt - state.virtualNow);
    },
  },

  actions: {
    init() {
      const people = usePeople();
      const saved = loadFromStorage();

      if (!this.participants.length) {
        this.participants = saved?.participants?.length ? saved.participants : [...people.all];
      }

      if (saved?.pizzas) {
        this.pizzas = saved.pizzas;
      }

      if (saved?.deadlineAt) {
        this.deadlineAt = saved.deadlineAt;
      }

      if (saved?.virtualNow) {
        this.virtualNow = saved.virtualNow;
      }

      if (saved?.currentUserId) {
        this.currentUserId = saved.currentUserId;
      }

      if (saved?.status) {
        this.status = saved.status;
      }

      if (!this.deadlineAt) {
        this.deadlineAt = Date.now() + 2 * 60 * 60 * 1000;
      }

      if (!this.virtualNow) {
        this.virtualNow = Date.now();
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
        deadlineAt: this.deadlineAt,
        virtualNow: this.virtualNow,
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

    // ---- виртуальные часы ----

    tick(ms: number) {
      if (this.status === 'closed') {
        return;
      }

      this.virtualNow += ms;

      if (this.deadlineAt && this.virtualNow >= this.deadlineAt) {
        this.virtualNow = this.deadlineAt;
        this.closeGathering();
      }

      this.persist();
    },

    fastForwardToDeadline() {
      if (!this.deadlineAt || this.status === 'closed') {
        return;
      }

      this.virtualNow = this.deadlineAt;
      this.closeGathering();
      this.persist();
    },

    resetClock() {
      this.virtualNow = Date.now();
      this.deadlineAt = Date.now() + 2 * 60 * 60 * 1000;
      this.status = 'open';
      this.persist();
    },

    // ---- закрытие ----

    closeGathering() {
      if (this.status === 'closed') {
        return;
      }

      // пицца невалидна (меньше min) → куски освобождаются, пицца остаётся в истории как cancelled
      // для простоты: помечаем все невалидные пиццы как cancelled через флаг в slice? —
      // нет, просто освободим их куски, а саму пиццу оставим с пустыми слотами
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

      this.status = 'closed';
      this.persist();
    },

    // ---- действия с кусками ----

    createPizza(halfAId: string, halfBId: string | null, ownerId: string, sliceIndices: number[]) {
      if (this.status === 'closed' || !sliceIndices.length) {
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
      if (this.status === 'closed') {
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
      if (this.status === 'closed') {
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

      slice.status = 'free';
      slice.ownerId = null;

      if (!pizza.slices.some((s) => s.status !== 'free')) {
        this.pizzas = this.pizzas.filter((p) => p.id !== pizzaId);
      }

      this.persist();

      return true;
    },

    toggleAbandoned(pizzaId: string, sliceIndex: number, ownerId: string) {
      if (this.status !== 'closed') {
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
  },
});
