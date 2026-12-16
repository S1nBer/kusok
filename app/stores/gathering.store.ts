import { defineStore } from 'pinia';
import { usePeople, type Person } from '~/composables/usePeople';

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
