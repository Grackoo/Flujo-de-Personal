-- ============================================================================
-- LA CIÉNEGA (HIDALGO) · SISTEMA DE FLUJO DE PERSONAL Y PRE-NÓMINA (LFT 2026)
-- Esquema PostgreSQL listo para ejecutar en Supabase SQL Editor
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Catálogo de Empleados y Perfil Biométrico
CREATE TABLE IF NOT EXISTS public.employees (
  id TEXT PRIMARY KEY,
  employee_code TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'General',
  phone TEXT NOT NULL,
  pin TEXT NOT NULL,
  hire_date DATE NOT NULL,
  daily_salary NUMERIC(10, 2) NOT NULL CHECK (daily_salary >= 0),
  shift_type TEXT NOT NULL CHECK (shift_type IN ('diurna', 'nocturna', 'mixta')),
  scheduled_start TEXT NOT NULL DEFAULT '08:00',
  scheduled_end TEXT NOT NULL DEFAULT '17:00',
  meal_minutes INTEGER NOT NULL DEFAULT 60,
  rest_day_of_week SMALLINT NOT NULL DEFAULT 0 CHECK (rest_day_of_week BETWEEN 0 AND 6),
  pay_frequency TEXT NOT NULL DEFAULT 'semanal' CHECK (pay_frequency IN ('semanal', 'quincenal')),
  rfc TEXT,
  curp TEXT,
  nss TEXT,
  status TEXT NOT NULL DEFAULT 'activo' CHECK (status IN ('activo', 'inactivo')),
  biometric JSONB,
  face_profile JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Registros de Asistencia (Checador Biométrico STPS)
CREATE TABLE IF NOT EXISTS public.attendance_records (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('entrada', 'salida_comida', 'regreso_comida', 'salida')),
  method TEXT NOT NULL CHECK (method IN ('webauthn', 'simulador', 'usb_lector', 'facial', 'pin')),
  verified_score SMALLINT,
  is_late BOOLEAN NOT NULL DEFAULT FALSE,
  late_minutes INTEGER NOT NULL DEFAULT 0,
  photo_data_url TEXT,
  device_label TEXT,
  offline_created BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attendance_emp_date ON public.attendance_records (employee_id, date);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON public.attendance_records (date);

-- 3. Permisos, Faltas e Incapacidades (Con Auditoría Antifraude)
CREATE TABLE IF NOT EXISTS public.incident_permissions (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('permiso_con_goce', 'permiso_sin_goce', 'falta_injustificada', 'incapacidad_imss', 'vacaciones')),
  reason TEXT NOT NULL,
  authorized_by TEXT NOT NULL,
  folio_imss TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_incidents_emp_date ON public.incident_permissions (employee_id, date);

-- 4. Control y Aprobación de Horas Extras (Arts. 66-68 LFT)
CREATE TABLE IF NOT EXISTS public.overtime_records (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  detected_minutes INTEGER NOT NULL DEFAULT 0,
  approved_minutes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente', 'aprobada', 'rechazada')),
  reason TEXT,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_overtime_emp_date ON public.overtime_records (employee_id, date);

-- 5. Bonos, Adelantos y Descuentos
CREATE TABLE IF NOT EXISTS public.payroll_adjustments (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('bono', 'adelanto', 'descuento')),
  concept TEXT NOT NULL,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Bitácora Inmutable de Auditoría
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  details TEXT NOT NULL
);

-- 7. Configuración LFT México (Editable anualmente)
CREATE TABLE IF NOT EXISTS public.lft_settings (
  id TEXT PRIMARY KEY DEFAULT 'singleton',
  company_name TEXT NOT NULL DEFAULT 'La Ciénega',
  company_location TEXT NOT NULL DEFAULT 'Hidalgo, México',
  company_rfc TEXT NOT NULL DEFAULT '',
  admin_name TEXT NOT NULL DEFAULT 'Administrador General',
  admin_pin TEXT NOT NULL DEFAULT '1234',
  year INTEGER NOT NULL DEFAULT 2026,
  uma_diaria NUMERIC(10, 2) NOT NULL DEFAULT 117.31,
  salario_minimo_general NUMERIC(10, 2) NOT NULL DEFAULT 315.04,
  jornada_max_semanal INTEGER NOT NULL DEFAULT 48,
  limite_horas_dobles_semanal INTEGER NOT NULL DEFAULT 9,
  limite_horas_extras_diario INTEGER NOT NULL DEFAULT 4,
  prima_dominical_pct NUMERIC(5, 2) NOT NULL DEFAULT 25.00,
  tolerancia_retardo_min INTEGER NOT NULL DEFAULT 10,
  candado_anti_duplicado_min INTEGER NOT NULL DEFAULT 5,
  require_photo_on_kiosk BOOLEAN NOT NULL DEFAULT FALSE,
  official_holidays JSONB NOT NULL DEFAULT '[]'::jsonb,
  usb_scanner_url TEXT NOT NULL DEFAULT 'ws://localhost:8765',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Habilitar Row Level Security (ajustar políticas según roles de Supabase Auth)
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.overtime_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lft_settings ENABLE ROW LEVEL SECURITY;

-- Política inicial para usuarios autenticados de La Ciénega
CREATE POLICY "Authenticated full access employees" ON public.employees FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated full access attendance" ON public.attendance_records FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated full access incidents" ON public.incident_permissions FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated full access overtime" ON public.overtime_records FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated full access adjustments" ON public.payroll_adjustments FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated full access audit" ON public.audit_logs FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated full access settings" ON public.lft_settings FOR ALL TO authenticated USING (true) WITH CHECK (true);
