import { getAuthenticatedAdmin } from "@/lib/adminAuth";

export default async function handler(req, res) {
    const { supabase, error: authError, status } = await getAuthenticatedAdmin(req);
    if (authError) {
        return res.status(status).json({ error: authError });
    }

    const { id } = req.query;
    if (!id) return res.status(400).json({ error: "Coupon ID is required" });

    if (req.method === "GET") {
        const { data, error } = await supabase.from("coupons").select("*").eq("id", id).single();
        if (error || !data) return res.status(404).json({ error: "Coupon not found" });
        return res.status(200).json({ coupon: data });
    }

    if (req.method === "PUT" || req.method === "PATCH") {
        const updates = { ...(req.body || {}) };
        if (updates.code !== undefined) {
            updates.code = String(updates.code).trim().toUpperCase();
        }
        const { data, error } = await supabase
            .from("coupons")
            .update(updates)
            .eq("id", id)
            .select("*")
            .single();
        if (error) return res.status(400).json({ error: error.message });
        return res.status(200).json({ coupon: data });
    }

    if (req.method === "DELETE") {
        const { count, error: countError } = await supabase
            .from("coupon_usages")
            .select("id", { count: "exact", head: true })
            .eq("coupon_id", id);
        if (countError) return res.status(500).json({ error: countError.message });
        if ((count || 0) > 0) {
            return res.status(400).json({
                error: "Cannot delete a coupon that has associated usage. Deactivate it instead.",
            });
        }
        const { error } = await supabase.from("coupons").delete().eq("id", id);
        if (error) return res.status(400).json({ error: error.message });
        return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: "Method not allowed" });
}
