import Razorpay from "razorpay";
import { createClient } from "@supabase/supabase-js";

export function getRazorpayInstance(mode = "test") {
    const isLive = mode === "live";
    const key_id = isLive
        ? process.env.RAZORPAY_LIVE_KEY_ID
        : process.env.RAZORPAY_TEST_KEY_ID || process.env.RAZORPAY_KEY_ID;
    const key_secret = isLive
        ? process.env.RAZORPAY_LIVE_KEY_SECRET
        : process.env.RAZORPAY_TEST_KEY_SECRET || process.env.RAZORPAY_KEY_SECRET;

    if (!key_id || !key_secret) {
        throw new Error(
            isLive
                ? "RAZORPAY_LIVE_KEY_ID or RAZORPAY_LIVE_KEY_SECRET is not configured"
                : "RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is not configured"
        );
    }

    return {
        razorpay: new Razorpay({ key_id, key_secret }),
        keyId: key_id,
        keySecret: key_secret,
    };
}

export async function getAuthenticatedSupabase(request) {
    const authHeader =
        typeof request.headers?.get === "function"
            ? request.headers.get("authorization") || ""
            : request.headers?.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

    if (!token) {
        return { supabase: null, user: null, error: "Missing authorization token" };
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
        return { supabase: null, user: null, error: "Unauthorized" };
    }

    return { supabase, user: data.user, error: null };
}
