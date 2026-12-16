<script setup lang="ts">
import type { PricingResult, ParticipantTotal } from '~/types/pricing.types';

interface Props {
  pricing: PricingResult;
  myTotal: ParticipantTotal | null;
  myPending: { slicesKopecks: number } | null;
  validPizzasLabel: string;
  pizzasSumLabel: string;
}

defineProps<Props>();
</script>

<template>
  <div v-if="pricing.participants.length > 0" class="card summary-card">
    <div class="summary-row">
      <span class="muted">{{ validPizzasLabel }}</span>
      <strong>{{ pricing.validPizzaCount }}</strong>
    </div>
    <div class="summary-row">
      <span class="muted">{{ pizzasSumLabel }}</span>
      <span>{{ formatKopecks(pricing.subtotalKopecks) }}</span>
    </div>
    <div v-if="pricing.discountPercent > 0" class="summary-row">
      <span class="muted">Скидка {{ pricing.discountPercent }}%</span>
      <span class="summary-discount">−{{ formatKopecks(pricing.discountKopecks) }}</span>
    </div>
    <div v-if="pricing.deliveryTotalKopecks > 0" class="summary-row">
      <span class="muted">Доставка</span>
      <span>{{ formatKopecks(pricing.deliveryTotalKopecks) }}</span>
    </div>
    <div class="summary-row summary-total">
      <span>Итого</span>
      <strong>{{ formatKopecks(pricing.totalKopecks) }}</strong>
    </div>
  </div>

  <div v-if="myTotal" class="card my-total-card">
    <div class="summary-row">
      <strong>Ваша сумма</strong>
      <strong>{{ formatKopecks(myTotal.totalKopecks) }}</strong>
    </div>
    <div class="summary-row">
      <span class="muted">Куски</span>
      <span>{{ formatKopecks(myTotal.slicesKopecks) }}</span>
    </div>
    <div v-if="myTotal.deliveryKopecks > 0" class="summary-row">
      <span class="muted">Доставка</span>
      <span>{{ formatKopecks(myTotal.deliveryKopecks) }}</span>
    </div>
    <div v-if="myTotal.roundingKopecks > 0" class="summary-row">
      <span class="muted">Округление копеек</span>
      <span>+{{ formatKopecks(myTotal.roundingKopecks) }}</span>
    </div>
  </div>

  <div v-if="myPending && myPending.slicesKopecks > 0" class="card pending-card">
    <div class="summary-row">
      <strong>Предварительно</strong>
      <strong>{{ formatKopecks(myPending.slicesKopecks) }}</strong>
    </div>
    <p class="muted pending-hint">
      Куски в пиццах с недобором (меньше 6 из 8). Если не добрать до дедлайна — эти пиццы не поедут,
      деньги за них не списываются. Сумма предварительная и изменится, когда в пицце доберут куски.
    </p>
  </div>
</template>

<style scoped>
.summary-card {
  margin-bottom: 12px;
}

.summary-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 2px 0;
}

.summary-discount {
  color: var(--ok);
}

.summary-total {
  border-top: 1px solid var(--card-border);
  margin-top: 6px;
  padding-top: 8px;
}

.my-total-card {
  margin-bottom: 12px;
  border-color: var(--primary);
}

.pending-card {
  margin-bottom: 12px;
  border-color: var(--warn);
  background: var(--warn-bg);
}

.pending-hint {
  margin: 6px 0 0;
}
</style>
