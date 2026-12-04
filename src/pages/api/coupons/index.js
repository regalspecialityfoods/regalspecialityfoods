import { getAuthenticatedAdmin } from "@/lib/adminAuth";

export default async function handler(req, res) {
    const { supabase, error: authError, status } = await getAuthenticatedAdmin(req);
    if (authError) {
        return res.status(status).json({ error: authError });
    }

    if (req.method === "GET") {
        const { data, error } = await supabase
            .from("coupons")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ coupons: data || [] });
    }

    if (req.method === "POST") {
        const body = req.body || {};
        const code = String(body.code || "").trim().toUpperCase();
        if (!code) return res.status(400).json({ error: "Coupon code is required" });

        const { data, error } = await supabase
            .from("coupons")
            .insert({ ...body, code })
            .select("*")
            .single();

        if (error) {
            if (error.code === "23505") {
                return res.status(409).json({ error: "A coupon with this code already exists" });
            }
            return res.status(400).json({ error: error.message });
        }
        return res.status(201).json({ coupon: data });
    }

    return res.status(405).json({ error: "Method not allowed" });
}
