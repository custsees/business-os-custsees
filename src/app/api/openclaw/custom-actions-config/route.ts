import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { listActivePublicActions } from '@/lib/custom-actions/repository'

function authorized(request: Request) {
  const expected = process.env.OPENCLAW_GATEWAY_TOKEN
  return Boolean(expected && request.headers.get('authorization')?.replace('Bearer ', '') === expected)
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    return NextResponse.json({ actions: await listActivePublicActions(createServiceClient()) })
  } catch {
    return NextResponse.json({ error: 'config_read_failed' }, { status: 500 })
  }
}
