-- Partial index for PaymentExpiryWorker to quickly find expired CART orders waiting for payment
CREATE INDEX IF NOT EXISTS ix_orders_cart_payment_deadline
  ON orders (payment_deadline_at)
  WHERE status = 'PENDING_PAYMENT' AND source = 'CART' AND payment_deadline_at IS NOT NULL;
