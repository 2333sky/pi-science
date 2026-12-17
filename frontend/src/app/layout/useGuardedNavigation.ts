import { useCallback, useLayoutEffect, useRef } from "react";
import { useBlocker, type BlockerFunction } from "react-router-dom";
import { blockingGuards, hasBlockingGuard, type NavigationGuardContext } from "../../lib/navigation-guard";

/** The shell owns the router's single blocker and resolves registered guards in order. */
export function useGuardedNavigation() {
  const attempt = useRef<NavigationGuardContext | null>(null);
  const pending = useRef(Promise.resolve());
  const shouldBlock = useCallback<BlockerFunction>(({ currentLocation, nextLocation }) => {
    const context = { current: currentLocation, next: nextLocation };
    const blocked = hasBlockingGuard(context);
    // Invalidate the old attempt before React commits the new blocker.
    attempt.current = blocked ? context : null;
    return blocked;
  }, []);
  const blocker = useBlocker(shouldBlock);

  useLayoutEffect(() => {
    const context = attempt.current;
    if (blocker.state !== "blocked" || context?.next.key !== blocker.location.key) return;

    let active = true;
    const isCurrent = () => active && attempt.current === context;
    // The latest destination gets its own decisions once the previous
    // confirmation or Inspector save settles.
    pending.current = pending.current.then(async () => {
      if (!isCurrent()) return;
      const guards = blockingGuards(context).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      for (const guard of guards) {
        let allowed = false;
        try {
          allowed = await guard.resolve(context);
        } catch {
          allowed = false;
        }
        if (!isCurrent()) return;
        if (!allowed) {
          attempt.current = null;
          blocker.reset();
          return;
        }
      }
      attempt.current = null;
      blocker.proceed();
    });

    return () => { active = false; };
  }, [blocker]);
}
