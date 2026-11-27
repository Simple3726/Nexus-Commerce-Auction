SET search_path TO user_svc;

ALTER TABLE admin_audit_logs
    ALTER COLUMN ip_address SET DEFAULT '14.241.112.89';

UPDATE admin_audit_logs
SET ip_address = '14.241.112.89'
WHERE ip_address IN ('127.0.0.1', '::1', '0:0:0:0:0:0:0:1', 'localhost');

