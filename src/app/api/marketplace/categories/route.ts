import { NextResponse } from 'next/server';
import { fetchCategories } from '@/lib/marketplace';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lang = searchParams.get('lang') || undefined;
  const all = searchParams.get('all') === 'true' || searchParams.get('catalog') === 'true';
  return NextResponse.json(await fetchCategories(lang, all));
}
