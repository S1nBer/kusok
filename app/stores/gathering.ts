import { defineStore } from 'pinia';
import { usePeople, type Person } from '~/composables/usePeople';

export type SliceStatus = 'free' | 'reserved';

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
  }),

  getters: {
    currentUser(state): Person | null {
      if (!state.currentUserId) return null;
      return state.participants.find((p) => p.id === state.currentUserId) ?? null;
    },

    // пиццы, в которых есть хотя бы одна бронь (пустых не бывает)
    activePizzas(state): Pizza[] {
      return state.pizzas.filter((p) => p.slices.some((s) => s.status === 'reserved'));
    },

    // пиццы, где текущий пользователь забронировал хотя бы один кусок
    myPizzas(state): Pizza[] {
      const uid = state.currentUserId;

      if (!uid) {
        return [];
      }

      return state.pizzas.filter((p) => p.slices.some((s) => s.ownerId === uid));
    },

    reservedCount(state) {
      return (pizzaId: string): number => {
        const p = state.pizzas.find((x) => x.id === pizzaId);

        if (!p) {
          return 0;
        }

        return p.slices.filter((s) => s.status === 'reserved').length;
      };
    },
  },

  actions: {
    init() {
      const people = usePeople();
      // participants — из people.json, но если в storage уже есть расширенный список — берём его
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

      // если дедлайна нет — ставим через 2 часа (демо)
      if (!this.deadlineAt) {
        this.deadlineAt = Date.now() + 2 * 60 * 60 * 1000;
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

    createPizza(halfAId: string, halfBId: string | null, ownerId: string, sliceIndices: number[]) {
      if (!sliceIndices.length) {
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

      // если в пицце не осталось броней — удаляем её
      if (!pizza.slices.some((s) => s.status === 'reserved')) {
        this.pizzas = this.pizzas.filter((p) => p.id !== pizzaId);
      }

      this.persist();

      return true;
    },
  },
});
