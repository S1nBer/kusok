import menu from '~/data/menu.json';
import type { Menu } from '~/types/menu.types';

export function useMenu() {
  const m = menu as Menu;

  return {
    menu: m,
    findPizza: (id: string) => m.pizzas.find((p) => p.id === id) ?? null,
  };
}
