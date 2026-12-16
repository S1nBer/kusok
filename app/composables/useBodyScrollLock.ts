import { watch, onUnmounted } from 'vue';

export function useBodyScrollLock(isLocked: () => boolean) {
  const apply = (locked: boolean) => {
    if (typeof document === 'undefined') {
      return;
    }

    document.body.style.overflow = locked ? 'hidden' : '';
  };

  watch(isLocked, (locked) => apply(locked), { immediate: true });

  onUnmounted(() => apply(false));
}
