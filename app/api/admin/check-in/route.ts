import { env } from 'cloudflare:workers';
import { NextResponse } from 'next/server';
import { getChatGPTUser } from '@/app/chatgpt-auth';
import { ensureDbInitialized } from '@/db';
import {
  formatClinicTime,
  makeId,
  readPatientQrToken,
  timeInLima,
  todayInLima,
} from '@/lib/clinic';

type PatientRecord = {
  id: string;
  name: string;
  packageId: string | null;
  used: number;
  total: number;
};

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  await ensureDbInitialized();

  const body = (await request.json()) as { qrValue?: string };
  const qrValue = body.qrValue?.trim() ?? '';

  const token = readPatientQrToken(qrValue);
  if (!token) {
    return NextResponse.json(
      { error: 'Este código no pertenece a Quiropráctica León Universal.' },
      { status: 400 },
    );
  }

  try {
    const patient = await env.DB.prepare(
      `SELECT p.id, p.first_name || ' ' || p.last_name AS name,
              sp.id AS packageId,
              COALESCE(sp.used_sessions, 0) AS used,
              COALESCE(sp.total_sessions, 0) AS total
       FROM patients p
       LEFT JOIN session_packages sp ON sp.id = (
         SELECT id FROM session_packages
         WHERE patient_id = p.id
         ORDER BY created_at DESC
         LIMIT 1
       )
       WHERE p.qr_token = ?1 OR p.id = ?1 OR (p.dni IS NOT NULL AND p.dni = ?1) OR (p.phone IS NOT NULL AND p.phone = ?1)
       LIMIT 1`,
    )
      .bind(token)
      .first<PatientRecord>();

    if (!patient) {
      return NextResponse.json(
        { error: 'El paciente no se encontró en la base de datos (código o DNI no registrado).' },
        { status: 404 },
      );
    }

    const today = todayInLima();
    const previous = await env.DB.prepare(
      `SELECT COALESCE(c.checked_in_at, a.created_at) AS checkedInAt, a.start_time AS startTime
       FROM appointments a
       LEFT JOIN check_ins c ON c.appointment_id = a.id
       WHERE a.patient_id = ? AND a.appointment_date = ?
         AND (c.id IS NOT NULL OR a.status IN ('completed', 'in_session', 'checked_in'))
       ORDER BY COALESCE(c.checked_in_at, a.created_at) DESC
       LIMIT 1`,
    )
      .bind(patient.id, today)
      .first<{ checkedInAt: string; startTime: string }>();

    if (previous) {
      return NextResponse.json({
        patientId: patient.id,
        name: patient.name,
        used: patient.used,
        total: patient.total,
        appointmentTime: formatClinicTime(previous.startTime),
        checkedInAt: previous.checkedInAt,
        alreadyRegistered: true,
      });
    }

    const existingAppointment = await env.DB.prepare(
      `SELECT id, start_time AS startTime
       FROM appointments
       WHERE patient_id = ? AND appointment_date = ?
         AND status NOT IN ('cancelled', 'no_show')
       ORDER BY start_time ASC
       LIMIT 1`,
    )
      .bind(patient.id, today)
      .first<{ id: string; startTime: string }>();

    const appointmentId = existingAppointment?.id ?? makeId('appointment');
    const appointmentTime = existingAppointment?.startTime ?? timeInLima();
    const now = new Date().toISOString();
    const statements = [];

    if (!existingAppointment) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO appointments
           (id, patient_id, appointment_date, start_time, duration_minutes, status, reason, created_at)
           VALUES (?, ?, ?, ?, 45, 'checked_in', 'Llegada por QR', ?)`,
        ).bind(appointmentId, patient.id, today, appointmentTime, now),
      );
    } else {
      statements.push(
        env.DB.prepare(
          `UPDATE appointments SET status = 'checked_in'
           WHERE id = ? AND status = 'scheduled'`,
        ).bind(appointmentId),
      );
    }

    statements.push(
      env.DB.prepare(
        `INSERT INTO check_ins
         (id, appointment_id, patient_id, location_code, checked_in_at)
         VALUES (?, ?, ?, 'professional_scanner', ?)`,
      ).bind(makeId('checkin'), appointmentId, patient.id, now),
      env.DB.prepare(
        `INSERT INTO audit_logs
         (id, actor_id, action, entity_type, entity_id, created_at)
         VALUES (?, ?, 'patient.checked_in', 'patient', ?, ?)`,
      ).bind(makeId('audit'), user.userId, patient.id, now),
    );

    if (patient.packageId) {
      statements.push(
        env.DB.prepare(
          `UPDATE session_packages
           SET used_sessions = used_sessions + 1
           WHERE id = ?`,
        ).bind(patient.packageId),
      );
    }

    await env.DB.batch(statements);
    const newUsed = patient.packageId ? patient.used + 1 : patient.used;
    return NextResponse.json({
      patientId: patient.id,
      name: patient.name,
      used: newUsed,
      total: patient.total,
      appointmentTime: formatClinicTime(appointmentTime),
      checkedInAt: now,
      walkIn: !existingAppointment,
    });
  } catch {
    return NextResponse.json(
      { error: 'No se pudo registrar la llegada. Inténtalo nuevamente.' },
      { status: 503 },
    );
  }
}
