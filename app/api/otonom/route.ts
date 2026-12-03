import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// KİLİT: Eski points/standings tablolarına yazan "3 Gün Tatil Modu" devre dışı bırakıldı.
// Puan dağıtımı artık doğrudan Resmi Kasa (etml_official_matches & sync_etml_weeks) üzerinden yürür.
const ESKI_TATIL_MODU_AKTIF = false;

export async function GET() {
  if (!ESKI_TATIL_MODU_AKTIF) {
    return NextResponse.json({
      success: true,
      message: 'Eski otonom tatil modu kapali. Resmi Kasa ve Supabase Egress koruma altinda.'
    });
  }

  return NextResponse.json({ success: false, message: 'Devre disi.' });
}