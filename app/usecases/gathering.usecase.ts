import type { useGatheringStore } from '~/stores/gathering.store';
import { useMenu } from '~/composables/useMenu';

type Store = ReturnType<typeof useGatheringStore>;

export function createGathering(store: Store, deadlineMinutes: number): boolean {
  if (!store.hostId || store.currentUserId !== store.hostId) {
    return false;
  }

  if (deadlineMinutes <= 0) {
    return false;
  }

  store.pizzas = [];
  store.deadlineAt = Date.now() + deadlineMinutes * 60 * 1000;
  store.status = 'open';
  store.persist();

  return true;
}

// ---- дедлайн ----

export function applyDeadline(store: Store) {
  if (store.status !== 'open') {
    return;
  }

  const menu = useMenu();

  for (const pizza of store.pizzas) {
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

  store.status = 'deadline_passed';
  store.persist();
}

export function checkDeadline(store: Store) {
  if (store.status === 'open' && store.deadlineAt && Date.now() >= store.deadlineAt) {
    applyDeadline(store);
  }
}

// ---- закрытие сбора (только хост, только после дедлайна) ----

export function closeGathering(store: Store): boolean {
  if (!store.isHost) {
    return false;
  }

  if (store.status !== 'deadline_passed') {
    return false;
  }

  store.pizzas = [];
  store.deadlineAt = null;
  store.status = 'archived';
  store.persist();

  return true;
}

// ---- демо-перемотка ----

export function demoFastForward(store: Store, ms: number) {
  if (store.status !== 'open' || !store.deadlineAt) {
    return;
  }

  store.deadlineAt -= ms;

  if (Date.now() >= store.deadlineAt) {
    applyDeadline(store);
  }

  store.persist();
}

export function demoToDeadline(store: Store) {
  if (store.status !== 'open') {
    return;
  }

  store.deadlineAt = Date.now();
  applyDeadline(store);
}

// ---- действия с кусками ----

export function createPizza(
  store: Store,
  halfAId: string,
  halfBId: string | null,
  ownerId: string,
  sliceIndices: number[],
) {
  if (store.status !== 'open' || !sliceIndices.length) {
    return null;
  }

  const id = `pz_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const slices = [];
  const halfASlots = halfBId ? 4 : 8;

  for (let i = 0; i < 8; i++) {
    const half = (i < halfASlots ? 'A' : 'B') as 'A' | 'B';
    const isReserved = sliceIndices.includes(i);

    slices.push({
      id: `${id}_s${i}`,
      index: i,
      half,
      status: (isReserved ? 'reserved' : 'free') as 'reserved' | 'free',
      ownerId: isReserved ? ownerId : null,
    });
  }

  const pizza = {
    id,
    halfA: halfAId,
    halfB: halfBId,
    slices,
    createdAt: Date.now(),
  };

  store.pizzas.push(pizza);
  store.persist();

  return pizza;
}

export function reserveSlice(store: Store, pizzaId: string, sliceIndex: number, ownerId: string) {
  if (store.status !== 'open') {
    return false;
  }

  const pizza = store.pizzas.find((p) => p.id === pizzaId);

  if (!pizza) {
    return false;
  }

  const slice = pizza.slices.find((s) => s.index === sliceIndex);

  if (!slice || slice.status !== 'free') {
    return false;
  }

  slice.status = 'reserved';
  slice.ownerId = ownerId;
  store.persist();

  return true;
}

export function cancelSlice(store: Store, pizzaId: string, sliceIndex: number, ownerId: string) {
  if (store.status !== 'open') {
    return false;
  }

  const pizza = store.pizzas.find((p) => p.id === pizzaId);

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
    store.pizzas = store.pizzas.filter((p) => p.id !== pizzaId);
    store.persist();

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
      .map((id) => store.participants.find((p) => p.id === id)?.name ?? id)
      .join(', ');

    store.notify(
      'warn',
      `Пицца «${title}»: недобор ${reservedBefore - 1}/${menu.menu.min_slices_to_order}. ${
        names ? `${names}, что-то предпринимайте.` : 'Что-то предпринимайте.'
      }`,
    );
  }

  store.persist();

  return true;
}

export function toggleAbandoned(
  store: Store,
  pizzaId: string,
  sliceIndex: number,
  ownerId: string,
) {
  if (store.status !== 'deadline_passed') {
    return false;
  }

  const pizza = store.pizzas.find((p) => p.id === pizzaId);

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

  store.persist();

  return true;
}
