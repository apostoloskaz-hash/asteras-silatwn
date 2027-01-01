-- Device list on the admin page: what kind of device subscribed, a name the admin can give it,
-- and which device a single-device notification went to.
ALTER TABLE subscriptions ADD COLUMN device TEXT;
ALTER TABLE subscriptions ADD COLUMN label TEXT;
ALTER TABLE sends ADD COLUMN target TEXT;
