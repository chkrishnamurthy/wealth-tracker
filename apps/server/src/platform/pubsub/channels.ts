// Domain event channel names. Single source of truth for event routing.
// Organized by aggregate root + event type.

export const DomainChannels = {
  // Portfolio events
  "portfolio.transaction.created": "portfolio.transaction.created",
  "portfolio.transaction.deleted": "portfolio.transaction.deleted",
  "portfolio.updated": "portfolio.updated",

  // Watchlist events
  "watchlist.item.added": "watchlist.item.added",
  "watchlist.item.removed": "watchlist.item.removed",

  // Market data events
  "quote.updated": "quote.updated",
  "tick.received": "tick.received",

  // Alert events
  "alert.triggered": "alert.triggered",
  "alert.evaluated": "alert.evaluated",

  // Notification events
  "notification.created": "notification.created",
  "notification.sent": "notification.sent",

  // System events
  "portfolio.analytics.recalc.started": "portfolio.analytics.recalc.started",
  "portfolio.analytics.recalc.completed": "portfolio.analytics.recalc.completed",
} as const;

export type DomainChannel = (typeof DomainChannels)[keyof typeof DomainChannels];
