// The real Mongo collection names in the legacy HockeyTracker production
// database (confirmed 2026-08-21 via a read-only listCollections() check) —
// Player and Game are singular, all four are capitalised. This app had
// assumed lowercase/plural names (players/games/team/seasons) since KAN-13,
// which matched nothing in production: every repository read against a
// database, correctly connected, that simply had no documents under those
// names, so every page silently showed empty rather than erroring.
// `publishes` is a new collection this app introduced itself and has no
// legacy counterpart, so it's unaffected.
export const COLLECTION_NAMES = {
  player: "Player",
  game: "Game",
  team: "Team",
  seasons: "Seasons",
  // New with add-opponents — no legacy counterpart, but named to match the
  // capitalised-singular convention above.
  opponent: "Opponent",
  // New with add-upcoming-games, same convention.
  upcomingGame: "UpcomingGame",
  // New with add-awards, same convention.
  awardEvening: "AwardEvening",
  // New with manage-home-carousel, same convention. Holds one document.
  homeCarousel: "HomeCarousel",
  // New with add-history-timeline, same convention. Holds one document.
  history: "History",
} as const;
