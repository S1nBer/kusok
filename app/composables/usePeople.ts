import people from '~/data/people.json';
import type { Person } from '~/types/people.types';

export function usePeople() {
  const all = people as Person[];

  return {
    all,
    findById: (id: string) => all.find((p) => p.id === id) ?? null,
    findByNameOrId: (query: string) => {
      const q = query.trim().toLowerCase();
      if (!q) return null;
      return all.find((p) => p.id.toLowerCase() === q || p.name.toLowerCase() === q) ?? null;
    },
  };
}
