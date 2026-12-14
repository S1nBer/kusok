import menu from '~/data/menu.json';

export interface MenuPizza {
  id: string;
  name: string;
  price: number;
  vegetarian: boolean;
  half_allowed: boolean;
  note?: string;
}

export interface Menu {
  currency: string;
  slices_per_pizza: number;
  slices_per_half: number;
  min_slices_to_order: number;
  delivery_fee: number;
  volume_discounts: { from_pizzas: number; percent: number }[];
  pizzas: MenuPizza[];
}

export function useMenu() {
  const m = menu as Menu;

  return {
    menu: m,
    findPizza: (id: string) => m.pizzas.find((p) => p.id === id) ?? null,
  };
}
