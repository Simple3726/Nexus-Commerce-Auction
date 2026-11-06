SET search_path TO fulfillment_svc;

-- =====================================================================
-- fulfillment_svc :: V2__seed_ghn_carrier
-- Seed default warehouse, GHN carrier and its services (service_type_id 2 = hang nhe, 5 = hang nang).
-- Idempotent: safe to re-run.
-- =====================================================================

insert into warehouse (warehouse_code, warehouse_name, address, province, district, status)
values ('WH_001', 'Nexus Main Warehouse', '72 Lê Thánh Tôn, Phường Sài Gòn', 'Hồ Chí Minh', null, 'ACTIVE')
on conflict (warehouse_code) do nothing;

insert into carrier (carrier_code, carrier_name, status)
values ('GHN', 'Giao Hàng Nhanh', 'ACTIVE')
on conflict (carrier_code) do nothing;

insert into carrier_service (carrier_id, service_code, service_name, status)
select c.carrier_id, s.service_code, s.service_name, 'ACTIVE'
from carrier c
cross join (values ('2', 'Hàng nhẹ (< 20kg)'), ('5', 'Hàng nặng (>= 20kg)')) as s(service_code, service_name)
where c.carrier_code = 'GHN'
on conflict (carrier_id, service_code) do nothing;

-- one shipment per order per carrier lookup + tracking lookups by GHN order code
create unique index if not exists ux_shipment_active_order
  on shipment (order_id) where shipment_status <> 'CANCELLED';

