import {
  offsetFor,
  positionAt,
  type LeaderPosition,
  type ScripturePosition,
} from "@emmaus/shared";
import { useCallback, useEffect, useRef, type ComponentRef } from "react";
import type {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
} from "react-native";

/**
 * Keeps a ScrollView of Scripture with the presenter, as on the website. The presenter's own
 * scrolling is shared; everyone who follows is moved to the same verse. A person who drags
 * the page stops following, so it never pulls away from them. Give each verse `onLine`.
 */
export function useFollowScroll({
  reference,
  presenting,
  following,
  stopFollowing,
  leader,
  moved,
}: {
  reference: string | undefined;
  presenting: boolean;
  following: boolean;
  stopFollowing: () => void;
  leader: LeaderPosition;
  moved: (read: () => ScripturePosition | null) => void;
}) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const lines = useRef<{ top: number; end: number }[]>([]);
  const heights = useRef({ box: 0, words: 0 });

  // Forget the verses of the passage before, or they would be mixed with this one's.
  const measured = useRef(reference);
  if (measured.current !== reference) {
    measured.current = reference;
    lines.current = [];
  }

  const measure = () => ({
    tops: lines.current.map((line) => line.top),
    end: lines.current.at(-1)?.end ?? 0,
  });

  const goToLeader = useCallback(
    (animated: boolean) => {
      if (!reference) return;
      const position = leader.get(reference);
      const { tops, end } = measure();
      scroll.current?.scrollTo({ y: position ? offsetFor(position, tops, end) : 0, animated });
    },
    [leader, reference],
  );

  useEffect(() => {
    if (!following) return;
    goToLeader(false);
    return leader.subscribe(() => goToLeader(true));
  }, [following, leader, goToLeader]);

  // The words were laid out, or the phone was turned: the same verse is somewhere else now.
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (settle.current) clearTimeout(settle.current);
    },
    [],
  );
  const onContentSizeChange = (_width: number, height: number) => {
    heights.current.words = height;
    if (!following && !presenting) return;
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(() => goToLeader(false), 60);
  };

  return {
    onLine: (index: number, event: LayoutChangeEvent) => {
      const { y, height } = event.nativeEvent.layout;
      lines.current[index] = { top: y, end: y + height };
    },
    props: {
      ref: scroll,
      scrollEventThrottle: 100,
      onContentSizeChange,
      onLayout: (event: LayoutChangeEvent) => {
        heights.current.box = event.nativeEvent.layout.height;
      },
      onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        if (!presenting) return;
        const { y } = event.nativeEvent.contentOffset;
        moved(() => {
          const { tops, end } = measure();
          return positionAt(y, tops, end);
        });
      },
      onScrollBeginDrag: () => {
        if (following && heights.current.words > heights.current.box) stopFollowing();
      },
    },
  };
}
