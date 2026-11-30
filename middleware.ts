import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

export async function middleware(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_APP_MODE !== "production") {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  const protectedPaths = [
    "/projects/new",
    "/my-applications",
    "/onboarding",
    "/notifications",
  ];
  const isProtected =
    protectedPaths.some((path) => request.nextUrl.pathname.startsWith(path)) ||
    /^\/projects\/[^/]+\/applicants/.test(request.nextUrl.pathname);

  if (isProtected && !claims) {
    const url = request.nextUrl.clone();
    url.pathname = "/projects";
    url.searchParams.set("auth", "required");
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    "/projects/new",
    "/my-applications",
    "/onboarding",
    "/notifications",
    "/projects/:path*/applicants",
  ],
};
