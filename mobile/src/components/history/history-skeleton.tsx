import { useEffect, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";

import { useI18n } from "@/i18n";
import { radius, useTheme } from "@/theme";

type HistorySkeletonProps = {
  cardCount?: number;
};

export function HistorySkeleton({ cardCount = 4 }: HistorySkeletonProps) {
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
      accessibilityLabel={t("history.loadingA11y")}
      style={styles.container}
    >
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
                <Animated.View style={[styles.summaryBar, blockStyle]} />
                <Animated.View style={[styles.chevronBar, blockStyle]} />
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
    paddingTop: 4,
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
    maxWidth: 165,
    height: 18,
    borderRadius: radius.sm,
  },
  badgeBar: {
    width: 72,
    height: 24,
    borderRadius: radius.full,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  floorBar: {
    width: 74,
    height: 24,
    borderRadius: radius.sm,
  },
  timeBar: {
    width: 118,
    height: 16,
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
  summaryBar: {
    width: 124,
    height: 14,
    borderRadius: radius.sm,
  },
  chevronBar: {
    width: 18,
    height: 18,
    borderRadius: radius.sm,
  },
});
