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
