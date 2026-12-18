import { useEffect, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";

import { useI18n } from "@/i18n";
import { radius, useTheme } from "@/theme";

type RoomsSkeletonProps = {
  cardCount?: number;
};

export function RoomsSkeleton({ cardCount = 4 }: RoomsSkeletonProps) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [opacity] = useState(() => new Animated.Value(0.45));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 750,
          useNativeDriver: true,
        }),
      ]),
    );

    loop.start();
    return () => {
      loop.stop();
    };
  }, [opacity]);

  const blockStyle = { backgroundColor: colors.muted, opacity };

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={t("rooms.loadingA11y")}
      style={styles.container}
    >
      <View style={styles.controls}>
        <Animated.View style={[styles.searchSkeleton, blockStyle]} />

        <View style={styles.pillRow}>
          <Animated.View style={[styles.statusPillSkeleton, blockStyle]} />
          <Animated.View style={[styles.statusPillSkeleton, blockStyle]} />
          <Animated.View style={[styles.statusPillSkeleton, blockStyle]} />
          <Animated.View style={[styles.statusPillSkeleton, blockStyle]} />
        </View>

        <View style={styles.pillRow}>
          <Animated.View style={[styles.floorPillSkeleton, blockStyle]} />
          <Animated.View style={[styles.floorPillSkeleton, blockStyle]} />
          <Animated.View style={[styles.floorPillSkeleton, blockStyle]} />
        </View>
      </View>

      <View style={styles.cards}>
        {Array.from({ length: cardCount }).map((_, index) => (
          <View
            key={index}
            style={[
              styles.card,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            <Animated.View style={[styles.accentBar, blockStyle]} />

            <View style={styles.cardBody}>
              <View style={styles.cardHeader}>
                <Animated.View style={[styles.titleBar, blockStyle]} />
                <Animated.View style={[styles.badgeBar, blockStyle]} />
              </View>

              <View style={styles.metaRow}>
                <Animated.View style={[styles.floorBar, blockStyle]} />
                <Animated.View style={[styles.timeBar, blockStyle]} />
              </View>

              <View
                style={[styles.divider, { backgroundColor: colors.border }]}
              />

              <View style={styles.footerRow}>
                <Animated.View style={[styles.frequencyBar, blockStyle]} />
                <Animated.View style={[styles.actionBar, blockStyle]} />
              </View>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: 12,
  },
  controls: {
    paddingHorizontal: 20,
    gap: 10,
  },
  searchSkeleton: {
    height: 44,
    borderRadius: radius.md,
  },
  pillRow: {
    flexDirection: "row",
    gap: 8,
  },
  statusPillSkeleton: {
    width: 78,
    height: 34,
    borderRadius: radius.full,
  },
  floorPillSkeleton: {
    width: 84,
    height: 30,
    borderRadius: radius.md,
  },
  cards: {
    paddingHorizontal: 20,
    gap: 12,
  },
  card: {
    flexDirection: "row",
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: "hidden",
  },
  accentBar: {
    width: 4,
  },
  cardBody: {
    flex: 1,
    padding: 16,
    gap: 12,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  titleBar: {
    flex: 1,
    maxWidth: 170,
    height: 18,
    borderRadius: radius.sm,
  },
  badgeBar: {
    width: 74,
    height: 26,
    borderRadius: radius.full,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  floorBar: {
    width: 76,
    height: 24,
    borderRadius: radius.sm,
  },
  timeBar: {
    width: 112,
    height: 18,
    borderRadius: radius.sm,
  },
  divider: {
    height: 1,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  frequencyBar: {
    width: 96,
    height: 14,
    borderRadius: radius.sm,
  },
  actionBar: {
    width: 84,
    height: 28,
    borderRadius: radius.md,
  },
});
