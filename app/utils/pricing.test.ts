import { describe, it, expect } from 'vitest';
import { calculatePricing, discountPercentFor, isValidPizza } from './pricing';
import type { Pizza } from '~/stores/gathering.store';
import type { Menu } from '~/composables/useMenu';

const menu: Menu = {
  currency: 'RUB',
  slices_per_pizza: 8,
  slices_per_half: 4,
  min_slices_to_order: 6,
  delivery_fee: 290,
  volume_discounts: [
    { from_pizzas: 3, percent: 5 },
    { from_pizzas: 5, percent: 10 },
  ],
  pizzas: [
    { id: 'margherita', name: 'Маргарита', price: 690, vegetarian: true, half_allowed: true },
    { id: 'pepperoni', name: 'Пепперони', price: 790, vegetarian: false, half_allowed: true },
    { id: 'four_cheese', name: 'Четыре сыра', price: 890, vegetarian: true, half_allowed: true },
    { id: 'hawaiian', name: 'Гавайская', price: 820, vegetarian: false, half_allowed: false },
  ],
};

function makePizza(
  id: string,
  halfA: string,
  halfB: string | null,
  reservedOwners: (string | null)[],
): Pizza {
  return {
    id,
    halfA,
    halfB,
    createdAt: 0,
    slices: Array.from({ length: 8 }, (_, i) => ({
      id: `${id}_s${i}`,
      index: i,
      half: halfB && i >= 4 ? ('B' as const) : ('A' as const),
      status: reservedOwners[i] ? 'reserved' : 'free',
      ownerId: reservedOwners[i] ?? null,
    })),
  };
}

describe('discountPercentFor', () => {
  it('0 пицц → 0%', () => {
    expect(discountPercentFor(0, menu)).toBe(0);
  });

  it('2 пиццы → 0%', () => {
    expect(discountPercentFor(2, menu)).toBe(0);
  });

  it('3 пиццы → 5%', () => {
    expect(discountPercentFor(3, menu)).toBe(5);
  });

  it('5 пицц → 10%', () => {
    expect(discountPercentFor(5, menu)).toBe(10);
  });

  it('6 пицц → 10%', () => {
    expect(discountPercentFor(6, menu)).toBe(10);
  });
});

describe('isValidPizza', () => {
  it('5 кусков → невалидна', () => {
    const p = makePizza('p1', 'pepperoni', null, ['a', 'a', 'b', 'b', 'c', null, null, null]);

    expect(isValidPizza(p, menu)).toBe(false);
  });

  it('6 кусков → валидна', () => {
    const p = makePizza('p1', 'pepperoni', null, ['a', 'a', 'b', 'b', 'c', 'd', null, null]);

    expect(isValidPizza(p, menu)).toBe(true);
  });
});

describe('calculatePricing', () => {
  it('пустой сбор → всё 0', () => {
    const res = calculatePricing({ pizzas: [], menu, participantOrder: [] });

    expect(res.totalKopecks).toBe(0);
    expect(res.deliveryTotalKopecks).toBe(0);
    expect(res.participants).toEqual([]);
  });

  it('одна целая валидная пицца, 6 из 8 занято', () => {
    const p = makePizza('p1', 'pepperoni', null, ['a', 'a', 'b', 'b', 'c', 'c', null, null]);
    const res = calculatePricing({ pizzas: [p], menu, participantOrder: ['a', 'b', 'c'] });

    expect(res.validPizzaCount).toBe(1);
    expect(res.discountPercent).toBe(0);
    expect(res.subtotalKopecks).toBe(79000);
    expect(res.discountKopecks).toBe(0);
    expect(res.deliveryTotalKopecks).toBe(29000);
    expect(res.participants[0]?.deliveryKopecks).toBe(9667);
    expect(res.participants[1]?.deliveryKopecks).toBe(9667);
    expect(res.participants[2]?.deliveryKopecks).toBe(9666);
    expect(res.totalKopecks).toBe(79000 + 29000);
  });

  it('недобор: половина пепперони + половина маргариты, 4+2 занято', () => {
    const p = makePizza('p1', 'pepperoni', 'margherita', [
      'a',
      'a',
      'a',
      'a',
      'b',
      'b',
      null,
      null,
    ]);
    const res = calculatePricing({ pizzas: [p], menu, participantOrder: ['a', 'b'] });
    const slicesSum = res.participants.reduce((s, x) => s + x.slicesKopecks, 0);

    expect(res.validPizzaCount).toBe(1);
    expect(res.subtotalKopecks).toBe(74000);
    expect(slicesSum).toBe(74000);
    expect(res.participants[0]?.deliveryKopecks).toBe(14500);
    expect(res.participants[1]?.deliveryKopecks).toBe(14500);
  });

  it('скидка 5% при 3 валидных пиццах', () => {
    const owners = (id: string) => [id, id, id, id, id, id, null, null];
    const p1 = makePizza('p1', 'pepperoni', null, owners('a'));
    const p2 = makePizza('p2', 'margherita', null, owners('b'));
    const p3 = makePizza('p3', 'four_cheese', null, owners('c'));
    const res = calculatePricing({
      pizzas: [p1, p2, p3],
      menu,
      participantOrder: ['a', 'b', 'c'],
    });

    expect(res.validPizzaCount).toBe(3);
    expect(res.discountPercent).toBe(5);
    expect(res.subtotalKopecks).toBe(237000);
    expect(res.discountKopecks).toBe(11850);
  });

  it('пицца с недобором не считается в скидку', () => {
    const full = ['a', 'a', 'b', 'b', 'c', 'c', null, null];
    const short = ['d', 'd', 'd', null, null, null, null, null];
    const p1 = makePizza('p1', 'pepperoni', null, full);
    const p2 = makePizza('p2', 'margherita', null, full);
    const p3 = makePizza('p3', 'four_cheese', null, short);
    const res = calculatePricing({
      pizzas: [p1, p2, p3],
      menu,
      participantOrder: ['a', 'b', 'c', 'd'],
    });

    expect(res.validPizzaCount).toBe(2);
    expect(res.discountPercent).toBe(0);
    expect(res.subtotalKopecks).toBe(79000 + 69000);
    expect(res.deliveryParticipants.sort()).toEqual(['a', 'b', 'c']);

    const dTotal = res.participants.find((x) => x.participantId === 'd');

    expect(dTotal?.totalKopecks ?? 0).toBe(0);
  });

  it('скидка 10% при 5 валидных пиццах', () => {
    const owners = (id: string) => [id, id, id, id, id, id, null, null];
    const pizzas = ['pepperoni', 'margherita', 'four_cheese', 'pepperoni', 'margherita'].map(
      (id, i) => makePizza(`p${i}`, id, null, owners(`u${i}`)),
    );
    const res = calculatePricing({
      pizzas,
      menu,
      participantOrder: ['u0', 'u1', 'u2', 'u3', 'u4'],
    });

    expect(res.validPizzaCount).toBe(5);
    expect(res.discountPercent).toBe(10);
    expect(res.discountKopecks).toBe(38500);
  });

  it('abandoned кусок не меняет сумму и валидность', () => {
    const p = makePizza('p1', 'pepperoni', null, ['a', 'a', 'b', 'b', 'c', 'c', null, null]);

    p.slices[0]!.status = 'abandoned';
    p.slices[2]!.status = 'abandoned';

    const res = calculatePricing({ pizzas: [p], menu, participantOrder: ['a', 'b', 'c'] });

    expect(res.validPizzaCount).toBe(1);
    expect(res.subtotalKopecks).toBe(79000);
    expect(res.participants.find((x) => x.participantId === 'a')?.slicesKopecks).toBeGreaterThan(0);
  });
});
