-- One-off: daily reminders at 12 pm and 3 pm IST (the 9 pm one already exists). Cron runs in UTC.
select cron.schedule('push-noon', '30 6 * * *', $$select private.notify_push('{"type":"noon"}'::jsonb)$$);
select cron.schedule('push-afternoon', '30 9 * * *', $$select private.notify_push('{"type":"afternoon"}'::jsonb)$$);
