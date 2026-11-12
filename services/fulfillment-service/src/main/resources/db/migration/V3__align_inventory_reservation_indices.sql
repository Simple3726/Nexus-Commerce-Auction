SET search_path TO fulfillment_svc;

-- Optional index optimization on inventory_reservation
CREATE INDEX IF NOT EXISTS ix_inventory_reservation_lookup 
ON inventory_reservation (reference_id, status);
