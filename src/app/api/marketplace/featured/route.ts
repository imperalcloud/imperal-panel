import { NextResponse } from 'next/server';
import { fetchFeatured } from '@/lib/marketplace';

export async function GET() {
  return NextResponse.json(await fetchFeatured());
}
