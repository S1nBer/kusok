import type { Pizza } from '~/types/gathering.types';
import type { Menu } from '~/types/menu.types';
import type { ParticipantTotal, PricingResult } from '~/types/pricing.types';

export interface PricingInput {
  pizzas: Pizza[];
  menu: Menu;
  participantOrder: string[];
}

export interface PendingTotal {
  participantId: string;
  slicesKopecks: number;
}

export interface PizzaBreakdown {
  pizzaId: string;
  priceKopecks: number;
  reservedCount: number;
  isValid: boolean;
  slicePriceKopecks: Record<string, number>;
}

const toKopecks = (rub: number) => {
  return Math.round(rub * 100);
};

function pizzaPriceKopecks(pizza: Pizza, menu: Menu): number {
  const a = menu.pizzas.find((p) => p.id === pizza.halfA);
  const b = pizza.halfB ? menu.pizzas.find((p) => p.id === pizza.halfB) : null;

  if (!a) {
    return 0;
  }

  if (!b || !pizza.halfB || pizza.halfA === pizza.halfB) {
    return toKopecks(a.price);
  }

  return Math.round((toKopecks(a.price) + toKopecks(b.price)) / 2);
}

export function nominalSliceKopecks(pizza: Pizza, slice: Slice, menu: Menu): number {
  const a = menu.pizzas.find((p) => p.id === pizza.halfA);

  if (!a) {
    return 0;
  }

  if (!pizza.halfB || pizza.halfA === pizza.halfB) {
    return Math.round(toKopecks(a.price) / 8);
  }

  if (slice.half === 'A') {
    return Math.round(toKopecks(a.price) / 8);
  }

  const b = menu.pizzas.find((p) => p.id === pizza.halfB);

  if (!b) {
    return 0;
  }

  return Math.round(toKopecks(b.price) / 8);
}

export function isValidPizza(pizza: Pizza, menu: Menu): boolean {
  const reserved = pizza.slices.filter(isOccupied).length;

  return reserved >= menu.min_slices_to_order;
}

export function discountPercentFor(validPizzas: number, menu: Menu): number {
  let percent = 0;

  for (const d of menu.volume_discounts) {
    if (validPizzas >= d.from_pizzas && d.percent > percent) {
      percent = d.percent;
    }
  }

  return percent;
}

export function calculatePricing(input: PricingInput): PricingResult {
  const { pizzas, menu, participantOrder } = input;
  const breakdowns: PizzaBreakdown[] = [];
  let validCount = 0;

  for (const pizza of pizzas) {
    const reserved = pizza.slices.filter(isOccupied);

    if (!reserved.length) {
      continue;
    }

    const isValid = isValidPizza(pizza, menu);

    if (isValid) {
      validCount++;
    }

    const price = pizzaPriceKopecks(pizza, menu);
    const slicePriceKopecks: Record<string, number> = {};

    if (isValid) {
      const nominalSum = reserved.reduce((sum, s) => sum + nominalSliceKopecks(pizza, s, menu), 0);
      const coefficient = nominalSum > 0 ? price / nominalSum : 1;

      const rawShares = reserved.map((s) => {
        const nominal = nominalSliceKopecks(pizza, s, menu);

        return Math.floor(nominal * coefficient);
      });
      let remainder = price - rawShares.reduce((a, b) => a + b, 0);

      reserved.forEach((s, idx) => {
        let share = rawShares[idx] ?? 0;

        if (remainder > 0) {
          share += 1;
          remainder -= 1;
        }

        slicePriceKopecks[s.id] = share;
      });
    }

    breakdowns.push({
      pizzaId: pizza.id,
      priceKopecks: price,
      reservedCount: reserved.length,
      isValid,
      slicePriceKopecks,
    });
  }

  const discountPercent = discountPercentFor(validCount, menu);
  const validBreakdowns = breakdowns.filter((b) => b.isValid);

  const subtotalKopecks = validBreakdowns.reduce((sum, b) => sum + b.priceKopecks, 0);
  const discountKopecks = Math.round((subtotalKopecks * discountPercent) / 100);

  const deliveryParticipants = new Set<string>();

  for (const pizza of pizzas) {
    const breakdown = breakdowns.find((b) => b.pizzaId === pizza.id);

    if (!breakdown?.isValid) {
      continue;
    }

    for (const s of pizza.slices) {
      if (isOccupied(s) && s.ownerId) {
        deliveryParticipants.add(s.ownerId);
      }
    }
  }

  const deliveryTotalKopecks = deliveryParticipants.size > 0 ? toKopecks(menu.delivery_fee) : 0;
  const deliveryPerParticipantKopecks =
    deliveryParticipants.size > 0
      ? Math.floor(deliveryTotalKopecks / deliveryParticipants.size)
      : 0;

  const sliceSums = new Map<string, number>();

  for (const pizza of pizzas) {
    const breakdown = breakdowns.find((b) => b.pizzaId === pizza.id);

    if (!breakdown?.isValid) {
      continue;
    }

    for (const s of pizza.slices) {
      if (isOccupied(s) && s.ownerId) {
        const price = breakdown.slicePriceKopecks[s.id] ?? 0;
        sliceSums.set(s.ownerId, (sliceSums.get(s.ownerId) ?? 0) + price);
      }
    }
  }

  const participants: ParticipantTotal[] = [];
  const orderedIds = [
    ...participantOrder.filter((id) => deliveryParticipants.has(id)),
    ...[...deliveryParticipants].filter((id) => !participantOrder.includes(id)),
  ];

  let distributedDiscount = 0;
  let deliveredSum = 0;

  orderedIds.forEach((id, idx) => {
    const raw = sliceSums.get(id) ?? 0;
    const isLast = idx === orderedIds.length - 1;
    const discountShare = isLast
      ? discountKopecks - distributedDiscount
      : Math.round((raw * discountPercent) / 100);

    distributedDiscount += discountShare;
    const slicesAfterDiscount = raw - discountShare;
    const delivery = deliveryParticipants.has(id) ? deliveryPerParticipantKopecks : 0;
    deliveredSum += delivery;

    participants.push({
      participantId: id,
      slicesKopecks: slicesAfterDiscount,
      deliveryKopecks: delivery,
      roundingKopecks: 0,
      totalKopecks: slicesAfterDiscount + delivery,
    });
  });

  const deliveryRemainder = deliveryTotalKopecks - deliveredSum;

  if (deliveryRemainder > 0 && participants.length > 0) {
    for (let i = 0; i < deliveryRemainder && i < participants.length; i++) {
      const p = participants[i];

      if (!p) {
        continue;
      }

      p.deliveryKopecks += 1;
      p.roundingKopecks += 1;
      p.totalKopecks += 1;
    }
  }

  const totalKopecks = participants.reduce((sum, p) => sum + p.totalKopecks, 0);

  // предварительные суммы по невалидным пиццам (недобор) — для UI-подсказки
  const pendingMap = new Map<string, number>();

  for (const pizza of pizzas) {
    const breakdown = breakdowns.find((b) => b.pizzaId === pizza.id);

    if (!breakdown || breakdown.isValid) {
      continue;
    }

    const reserved = pizza.slices.filter(isOccupied);

    if (!reserved.length) {
      continue;
    }

    const price = pizzaPriceKopecks(pizza, menu);
    const nominalSum = reserved.reduce((sum, s) => sum + nominalSliceKopecks(pizza, s, menu), 0);
    const coefficient = nominalSum > 0 ? price / nominalSum : 1;

    for (const s of reserved) {
      if (!s.ownerId) {
        continue;
      }

      const nominal = nominalSliceKopecks(pizza, s, menu);
      const share = Math.round(nominal * coefficient);

      pendingMap.set(s.ownerId, (pendingMap.get(s.ownerId) ?? 0) + share);
    }
  }

  const pendingTotals: PendingTotal[] = [...pendingMap.entries()].map(
    ([participantId, slicesKopecks]) => ({
      participantId,
      slicesKopecks,
    }),
  );

  return {
    pizzas: breakdowns,
    pendingTotals: pendingTotals,
    validPizzaCount: validCount,
    discountPercent,
    subtotalKopecks,
    discountKopecks,
    deliveryTotalKopecks,
    deliveryParticipants: [...deliveryParticipants],
    deliveryPerParticipantKopecks,
    participants,
    totalKopecks,
  };
}

export function isOccupied(slice: Slice): boolean {
  return slice.status === 'reserved' || slice.status === 'abandoned';
}
