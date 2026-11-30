import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildTemplateXlsx } from "@/lib/import/tabular";

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Bejelentkezés szükséges.", { status: 401 });
  const body = await buildTemplateXlsx();
  return new NextResponse(Buffer.from(body), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="exam-studio-sablon.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
