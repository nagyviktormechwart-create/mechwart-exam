import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "./env";

export const TEACHER_PREFIXES = ["/dashboard", "/exams", "/question-bank", "/imports", "/settings"];
export const isTeacherPath = (p: string) => TEACHER_PREFIXES.some((x) => p === x || p.startsWith(x + "/"));

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, anon } = publicEnv();
  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser(); // szerveren validált, nem csak sütiből olvasott
  const path = request.nextUrl.pathname;

  if (!user && isTeacherPath(path)) {
    const to = request.nextUrl.clone();
    to.pathname = "/login"; to.search = ""; to.searchParams.set("next", path);
    return NextResponse.redirect(to);
  }
  if (user && path === "/login") {
    const to = request.nextUrl.clone();
    to.pathname = "/dashboard"; to.search = "";
    return NextResponse.redirect(to);
  }
  return response;
}
