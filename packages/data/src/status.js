// Trip steps and their names, shared by the server and the apps.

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

export function isLive(status) {
  return LIVE_STATUSES.includes(status);
}
