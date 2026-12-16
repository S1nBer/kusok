export interface ParticipantTotal {
  participantId: string;
  slicesKopecks: number;
  deliveryKopecks: number;
  roundingKopecks: number;
  totalKopecks: number;
}

export interface PricingResult {
  pizzas: PizzaBreakdown[];
  pendingTotals: PendingTotal[];
  validPizzaCount: number;
  discountPercent: number;
  subtotalKopecks: number;
  discountKopecks: number;
  deliveryTotalKopecks: number;
  deliveryParticipants: string[];
  deliveryPerParticipantKopecks: number;
  participants: ParticipantTotal[];
  totalKopecks: number;
}
