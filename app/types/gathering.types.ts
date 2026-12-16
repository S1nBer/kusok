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
