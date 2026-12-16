<script setup lang="ts">
import { computed } from 'vue';
import type { Slice } from '~/stores/gathering.store';

interface Props {
  slices: Slice[];
  currentUserId?: string | null;
  selectedIndices?: number[];
  interactive?: boolean;
  showNumbers?: boolean;
  size?: number;
  /** подписи половин: если заданы, показываем снаружи/в легенде */
}

const props = withDefaults(defineProps<Props>(), {
  currentUserId: null,
  selectedIndices: () => [],
  interactive: false,
  showNumbers: true,
  size: 200,
});

const emit = defineEmits<{
  (e: 'select', index: number): void;
}>();

const center = computed(() => props.size / 2);
const radius = computed(() => props.size / 2 - 2);

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const angleRad = ((angleDeg - 90) * Math.PI) / 180;

  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
}

function describeSector(startAngle: number, endAngle: number) {
  const cx = center.value;
  const cy = center.value;
  const r = radius.value;
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;

  return [
    `M ${cx} ${cy}`,
    `L ${start.x} ${start.y}`,
    `A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y}`,
    'Z',
  ].join(' ');
}

function sliceState(slice: Slice): 'free' | 'others' | 'mine' | 'selected' | 'abandoned' {
  if (props.selectedIndices.includes(slice.index)) {
    return 'selected';
  }

  if (slice.status === 'abandoned') {
    return 'abandoned';
  }

  if (slice.status === 'reserved') {
    if (slice.ownerId && slice.ownerId === props.currentUserId) {
      return 'mine';
    }

    return 'others';
  }

  return 'free';
}

const sectors = computed(() => {
  const list: { index: number; start: number; end: number; state: string; slice: Slice }[] = [];

  for (const s of props.slices) {
    const start = s.index * 45;
    const end = start + 45;
    list.push({ index: s.index, start, end, state: sliceState(s), slice: s });
  }

  return list;
});

function onSliceClick(index: number) {
  if (!props.interactive) {
    return;
  }

  emit('select', index);
}

function labelPosition(index: number) {
  const midAngle = index * 45 + 22.5;
  const r = radius.value * 0.62;

  return polarToCartesian(center.value, center.value, r, midAngle);
}
</script>

<template>
  <div class="pizza-circle" :style="{ width: `${size}px` }">
    <svg :viewBox="`0 0 ${size} ${size}`" :width="size" :height="size">
      <g>
        <path
          v-for="sec in sectors"
          :key="sec.index"
          :d="describeSector(sec.start, sec.end)"
          class="sector"
          :class="[`sector-${sec.state}`, { 'sector-interactive': interactive }]"
          @click="onSliceClick(sec.index)"
        />
      </g>

      <!-- номера кусков -->
      <g v-if="showNumbers">
        <text
          v-for="sec in sectors"
          :key="`num_${sec.index}`"
          :x="labelPosition(sec.index).x"
          :y="labelPosition(sec.index).y"
          text-anchor="middle"
          dominant-baseline="middle"
          class="slice-number"
          :class="`slice-number-${sec.state}`"
        >
          {{ sec.index + 1 }}
        </text>
      </g>

      <!-- разделитель половин: линия сверху/снизу (12 и 6 часов) уже есть как границы секторов -->
    </svg>
  </div>
</template>

<style scoped>
.pizza-circle {
  position: relative;
  user-select: none;
}

svg {
  display: block;
  overflow: visible;
}

.sector {
  stroke: #fff;
  stroke-width: 2;
  transition:
    fill 0.15s ease,
    transform 0.12s ease,
    opacity 0.15s ease;
  transform-origin: center;
}

.sector-free {
  fill: var(--slice-free);
}

.sector-others {
  fill: var(--slice-others);
}

.sector-mine {
  fill: var(--slice-mine);
}

.sector-selected {
  fill: var(--slice-selected);
}

.sector-abandoned {
  fill: var(--slice-abandoned);
}

.sector-interactive {
  cursor: pointer;
}

.sector-interactive.sector-free:hover,
.sector-interactive.sector-mine:hover {
  opacity: 0.85;
  transform: scale(1.03);
}

.sector-interactive.sector-others,
.sector-interactive.sector-abandoned {
  cursor: default;
}

.slice-number {
  font-size: 13px;
  font-weight: 700;
  fill: var(--muted);
  pointer-events: none;
}

.slice-number-free {
  fill: var(--muted);
}

.slice-number-others {
  fill: #6b3f22;
}

.slice-number-mine,
.slice-number-selected,
.slice-number-abandoned {
  fill: #fff;
}

.pizza-legend {
  display: flex;
  justify-content: center;
  gap: 12px;
  margin-top: 6px;
  font-size: 12px;
  color: var(--muted);
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}

.legend-dot-a {
  background: var(--slice-others);
}

.legend-dot-b {
  background: var(--slice-free-border);
}
</style>
