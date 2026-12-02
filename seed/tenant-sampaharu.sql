-- Sampaharu Coffee - seed tenant pertama.
-- File ini sengaja DIPISAH dari migrations/ dan tidak dijalankan otomatis.
-- Jalankan terpisah setelah migration schema diterapkan, setelah database D1 dibuat.
--
-- Tidak ada password, token, API key, atau informasi rahasia di file ini.
-- User Owner dan baris tenant_members sengaja tidak dibuat di sini;
-- keduanya harus dibuat lewat prosedur aman setelah hash password tersedia.

INSERT OR IGNORE INTO tenants (
  id,
  slug,
  name,
  custom_domain,
  status,
  plan,
  created_at,
  updated_at
) VALUES (
  'sampaharu',
  'sampaharu',
  'Sampaharu Coffee',
  NULL,
  'active',
  'starter',
  CAST(strftime('%s', 'now') AS INTEGER) * 1000,
  0
);

INSERT OR IGNORE INTO tenant_settings (
  tenant_id,
  brand_name,
  logo_url,
  whatsapp_number,
  opening_hours,
  open_status,
  payment_mode,
  theme_colors,
  currency,
  timezone,
  updated_at
) VALUES (
  'sampaharu',
  'Sampaharu Coffee',
  '',
  '082313743980',
  '07.00 - 21.00 WIB',
  'Buka',
  'dummy',
  '{}',
  'IDR',
  'Asia/Jakarta',
  0
);
