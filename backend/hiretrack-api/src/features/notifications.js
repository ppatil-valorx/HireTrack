import { httpErrors } from '../core/errors.js';
import { booleanParam, pageOf, sortItems } from '../core/listing.js';
import { nowIso } from '../core/time.js';

/** Returns notify(userId, { type, title, message, target }) used by other features. */
export function createNotifier(db) {
  const notifications = db.collection('notifications');
  return (userId, { type, title, message, target = null }) =>
    notifications.insert({ userId, type, title, message, target, read: false, createdAt: nowIso() });
}

const notificationView = ({ id, type, title, message, target, read, createdAt }) => ({
  id,
  type,
  title,
  message,
  target,
  read,
  createdAt,
});

export function registerNotificationRoutes(router, { db, auth }) {
  const notifications = db.collection('notifications');
  const mine = (user) => notifications.filter((notification) => notification.userId === user.id);

  router.get('/me/notifications', auth.requireAuth, (req, res) => {
    const unreadOnly = booleanParam(req.query, 'unread') === true;
    const list = mine(req.user).filter((notification) => !unreadOnly || !notification.read);
    const sorted = sortItems(list, req.query, {
      fields: { createdAt: (notification) => notification.createdAt },
      defaultSort: 'createdAt',
      defaultOrder: 'desc',
    });
    const page = pageOf(sorted, req.query, notificationView, { defaultLimit: 20, maxLimit: 100 });
    page.meta.unreadCount = mine(req.user).filter((notification) => !notification.read).length;
    res.json(page);
  });

  router.get('/me/notifications/unread-count', auth.requireAuth, (req, res) => {
    res.json({ count: mine(req.user).filter((notification) => !notification.read).length });
  });

  router.post('/me/notifications/read-all', auth.requireAuth, (req, res) => {
    const unread = mine(req.user).filter((notification) => !notification.read);
    unread.forEach((notification) => {
      notification.read = true;
    });
    if (unread.length) db.save();
    res.json({ updated: unread.length });
  });

  router.post('/me/notifications/:id/read', auth.requireAuth, (req, res) => {
    const notification = notifications.get(req.params.id);
    if (!notification || notification.userId !== req.user.id) throw httpErrors.notFound('Notification');
    if (!notification.read) notifications.update(notification.id, { read: true });
    res.json(notificationView(notification));
  });
}
