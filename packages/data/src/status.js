// Trip steps and their names, shared by the server and the apps.

import { t } from './i18n.js';

export const STEPS = [
  { key: 'accepted', label: 'Accepted' },
  { key: 'at_pickup', label: 'At pickup' },
  { key: 'on_road', label: 'On the road' },
  { key: 'delivered', label: 'Delivered' },
];

export const STATUS_LABELS = {
  scheduled: 'Scheduled',
  searching: 'Finding a truck',
  accepted: 'Truck on the way',
  at_pickup: 'At pickup',
  on_road: 'On the road',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  expired: 'No truck found',
};

export const LIVE_STATUSES = ['accepted', 'at_pickup', 'on_road'];
export const OPEN_STATUSES = ['scheduled', 'searching', 'accepted', 'at_pickup', 'on_road'];
export const DONE_STATUSES = ['delivered', 'cancelled', 'expired'];

/** The time a trip list shows: the pickup time if scheduled, else when it ended, else when it was booked. */
export function tripTime(t) {
  if (t.status === 'scheduled') return t.pickupAt;
  return t.times?.deliveredAt ?? t.cancelledAt ?? t.expiredAt ?? t.createdAt;
}

export function isLive(status) {
  return LIVE_STATUSES.includes(status);
}

/** A trip status's name in the current language. */
export function statusLabel(status) {
  return t(STATUS_LABELS[status] ?? status);
}

/** The four trip steps with their names in the current language, for StatusSteps. */
export function stepsLabelled() {
  return STEPS.map((s) => ({ ...s, label: t(s.label) }));
}
