import { createClient } from "@supabase/supabase-js";

export async function getAuthenticatedAdmin(req) {
    const authHeader =
        typeof req.headers?.get === "function"
            ? req.headers.get("authorization") || ""
            : req.headers?.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

    if (!token) {
        return { supabase: null, user: null, error: "Missing authorization token", status: 401 };
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
        global: {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        },
    });

    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) {
        return { supabase: null, user: null, error: "Unauthorized", status: 401 };
    }

    const user = data.user;
    let role = user.user_metadata?.role || user.app_metadata?.role;

    if (role !== "super_admin" && role !== "admin") {
        const { data: profile } = await supabase
            .from("users")
            .select("role")
            .eq("id", user.id)
            .single();
        role = profile?.role;
    }

    if (role !== "super_admin" && role !== "admin") {
        return { supabase: null, user: null, error: "Forbidden: Admin access required", status: 403 };
    }

    return { supabase, user, error: null, status: 200 };
}
