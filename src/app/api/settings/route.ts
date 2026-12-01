import { NextRequest, NextResponse } from 'next/server';
import { settingsDb } from '@/db/settings';
import { settingsPatchSchema, settingsSchema } from '@/utils/validation';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { sanitizeSettingsForClient } from '@/services/settings/secretMasking';

function formatSettingsError(error: any): string {
  if (Array.isArray(error?.issues) && error.issues.length > 0) {
    return error.issues
      .map((issue: any) => issue?.message)
      .filter(Boolean)
      .join('; ');
  }
  if (Array.isArray(error?.errors) && error.errors.length > 0) {
    return error.errors
      .map((issue: any) => issue?.message)
      .filter(Boolean)
      .join('; ');
  }
  return error?.message || 'Invalid input';
}

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const settings = settingsDb.get();
    const containerTz = process.env.TZ;
    if (containerTz && containerTz !== 'UTC' && (!settings.timezone || settings.timezone === 'UTC')) {
      settingsDb.update({ timezone: containerTz });
      settings.timezone = containerTz;
    }
    return NextResponse.json(sanitizeSettingsForClient(settings), {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      },
    });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const body = await req.json();
    const parsed = settingsSchema.parse(body);
    
    settingsDb.update(parsed);
    const updatedSettings = settingsDb.get();
    
    return NextResponse.json(sanitizeSettingsForClient(updatedSettings));
  } catch (error: any) {
    console.error("Settings API Error:", error);
    return NextResponse.json({ error: formatSettingsError(error) }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const body = await req.json();
    const parsed = settingsPatchSchema.parse(body);

    settingsDb.update(parsed);
    const updatedSettings = settingsDb.get();

    return NextResponse.json(sanitizeSettingsForClient(updatedSettings));
  } catch (error: any) {
    console.error("Settings PATCH API Error:", error);
    return NextResponse.json({ error: formatSettingsError(error) }, { status: 400 });
  }
}