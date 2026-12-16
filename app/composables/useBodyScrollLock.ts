import { watch, onUnmounted } from 'vue';

export function useBodyScrollLock(isLocked: () => boolean) {
  let savedPaddingRight = '';

  const apply = (locked: boolean) => {
    if (typeof document === 'undefined') {
      return;
    }

    if (locked) {
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      savedPaddingRight = document.body.style.paddingRight;

      document.body.style.overflow = 'hidden';

      if (scrollbarWidth > 0) {
        document.body.style.paddingRight = `${scrollbarWidth}px`;
      }
    } else {
      document.body.style.overflow = '';
      document.body.style.paddingRight = savedPaddingRight;
    }
  };

  watch(isLocked, (locked) => apply(locked), { immediate: true });

  onUnmounted(() => apply(false));
}
