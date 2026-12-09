# Payment email outbox

VNPay and SePay IPN handlers now confirm payment, write `order_status_history`, and enqueue the payment email in one database transaction. A failed email request remains queued and is retried with exponential backoff, up to 10 attempts. Duplicate callbacks do not create duplicate payment events. Resend receives the outbox event key as its idempotency key.

## Migration

Apply `scripts/024_create_email_outbox.sql` after migration 023. This schema uses regular tables and indexes and works with the TiDB migration path; it does not require triggers or stored procedures. `pnpm run check:production` checks that `email_outbox` exists.

## Retry worker

Successful payment callbacks ask Next.js `after()` to deliver a small batch after sending the gateway response. Jobs that fail remain pending. Deployments must also invoke `GET /api/cron/email-outbox` on a schedule so transient failures are retried if the callback process ends or the email provider is unavailable.

Set `CRON_SECRET` to a unique random value of at least 32 characters in Vercel Production and Preview. Configure a scheduler to call the endpoint every 5 minutes with `Authorization: Bearer <CRON_SECRET>`. Do not put the secret in the URL. The endpoint returns the claimed, sent, and deferred counts. The secret is required by the production preflight.
