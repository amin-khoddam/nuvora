
/**
 * Marks a block that is being refreshed: the content stays readable under a light veil, with a soft
 * highlight sweeping across it like a skeleton. It replaces plain dimming (`opacity-60`).
 * Add it only while loading, and set `aria-busy` on the same element when it accepts props.
 * The sweep is `shimmer-sweep` in globals.css and stands still for people who prefer reduced motion.
 */
export const shimmerClass = [
  "relative isolate",
  "after:pointer-events-none after:absolute after:inset-0 after:z-10 after:rounded-[inherit] after:content-['']",
  "after:bg-background/50 after:bg-linear-100 after:from-transparent after:from-35% after:via-foreground/10 after:via-50% after:to-transparent after:to-65%",
  "after:bg-[length:300%_100%] after:bg-no-repeat after:animate-[shimmer-sweep_1.5s_linear_infinite]",
  "motion-reduce:after:animate-none",
].join(" ");
