import { useEffect, useState, useCallback } from 'react';

export interface VisualViewportState {
  viewportHeight: number;
  keyboardHeight: number;
  isKeyboardOpen: boolean;
}

export function useVisualViewport(active = true): VisualViewportState {
  const [state, setState] = useState<VisualViewportState>(() => {
    if (typeof window === 'undefined') {
      return { viewportHeight: 800, keyboardHeight: 0, isKeyboardOpen: false };
    }
    const vh = window.visualViewport?.height || window.innerHeight;
    return { viewportHeight: vh, keyboardHeight: 0, isKeyboardOpen: false };
  });

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;

    const update = () => {
      const vv = window.visualViewport;
      const layoutHeight = window.innerHeight;
      const vh = vv ? vv.height : layoutHeight;
      const offsetTop = vv ? vv.offsetTop : 0;
      const rawKeyboard = Math.max(0, Math.round(layoutHeight - vh - offsetTop));
      const keyboardHeight = rawKeyboard > 90 ? rawKeyboard : 0;

      setState((prev) => {
        if (
          prev.viewportHeight === Math.round(vh) &&
          prev.keyboardHeight === keyboardHeight
        ) {
          return prev;
        }
        return {
          viewportHeight: Math.round(vh),
          keyboardHeight,
          isKeyboardOpen: keyboardHeight > 0,
        };
      });
    };

    update();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);

    return () => {
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [active]);

  return state;
}

export function scrollFocusedInputIntoView(
  target: EventTarget | null,
  delayMs = 220
): void {
  if (!(target instanceof HTMLElement)) return;
  const runScroll = () => {
    try {
      target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    } catch {
      target.scrollIntoView();
    }
  };
  runScroll();
  if (typeof window !== 'undefined') {
    window.setTimeout(runScroll, delayMs);
  }
}

export function useInputFocusScroll(delayMs = 220) {
  return useCallback(
    (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      scrollFocusedInputIntoView(e.currentTarget, delayMs);
    },
    [delayMs]
  );
}
