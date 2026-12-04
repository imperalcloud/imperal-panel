import { NextRequest, NextResponse } from 'next/server';
import mysql from 'mysql2/promise';
import { scrypt, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import { getSession } from '@/lib/session';
import { getImperalId } from '@/lib/resolve-user';

const scryptAsync = promisify(scrypt);

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const [, saltHex, hashHex] = stored.split(':');
    const salt = Buffer.from(saltHex, 'hex');
    const storedHash = Buffer.from(hashHex, 'hex');
    const derived = await scryptAsync(password, salt, 32) as Buffer;
    return timingSafeEqual(derived, storedHash);
  } catch { return false; }
}

/**
 * Sharelock second-step sign-in ("unlock") for an already-authenticated
 * Imperal user. Verifies Sharelock credentials (legacy auth.users) and
 * writes the unlock record keyed by the CURRENT session's imperal_id.
 * Does NOT touch the panel session cookie, the Imperal session stays intact.
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Not signed in to Imperal' }, { status: 401 });
  }
  const imperalId = await getImperalId(session);
  if (!imperalId) {
    return NextResponse.json({ error: 'No Imperal identity on this session' }, { status: 403 });
  }

  const { email, password } = await req.json();
  if (!email?.trim() || !password) {
    return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
  }

  let pool: mysql.Pool | null = null;
  try {
    pool = mysql.createPool({
      host: process.env.DB_HOST || '127.0.0.1',
      port: parseInt(process.env.DB_PORT || '3306'),
      database: process.env.DB_NAME || 'imperal',
      user: process.env.DB_USER || 'imperal',
      password: process.env.DB_PASS || '',
      waitForConnections: true,
      connectionLimit: 1,
      charset: 'utf8mb4',
    });

    const [rows] = await pool.execute(
      'SELECT id, email, role, password_hash, is_active, agency_id FROM users WHERE email = ? LIMIT 1',
      [email.trim().toLowerCase()]
    ) as any[];

    const user = rows[0];

    if (!user || !user.password_hash) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    if (!user.is_active) {
      return NextResponse.json({ error: 'Account is disabled' }, { status: 403 });
    }

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    await pool.execute(
      `INSERT INTO sharelock_unlocks (imperal_id, cases_user_id, agency_id, unlocked_until)
       VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY))
       ON DUPLICATE KEY UPDATE cases_user_id = VALUES(cases_user_id),
                               agency_id      = VALUES(agency_id),
                               unlocked_until = VALUES(unlocked_until)`,
      [imperalId, user.id, user.agency_id || 'default']
    );

    return NextResponse.json({ unlocked: true, agency_id: user.agency_id || 'default' });

  } catch (e: any) {
    console.error('Sharelock signin error:', e.message);
    return NextResponse.json({ error: 'Sign-in failed. Please try again.' }, { status: 500 });
  } finally {
    await pool?.end().catch(() => {});
  }
}
