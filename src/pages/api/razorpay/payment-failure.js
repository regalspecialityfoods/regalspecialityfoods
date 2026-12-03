import { getAuthenticatedSupabase } from "@/lib/razorpayServer";

export default async function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({ error: "Method not allowed" });
    }

    try {
        const { supabase, user, error: authError } = await getAuthenticatedSupabase(req);
        if (authError || !user) {
            return res.status(401).json({ error: authError || "Unauthorized" });
        }

        const { orderId } = req.body || {};
        if (!orderId) {
            return res.status(400).json({ error: "orderId is required" });
        }

        const { data: order, error: fetchError } = await supabase
            .from("orders")
            .select("id, payment_status")
            .eq("id", orderId)
            .eq("user_id", user.id)
            .single();

        if (fetchError || !order) {
            return res.status(404).json({ error: "Order not found" });
        }

        if (order.payment_status === "paid") {
            return res.status(200).json({ success: true, paymentStatus: "paid" });
        }

        const { error: updateError } = await supabase
            .from("orders")
            .update({
                payment_status: "failed",
                updated_at: new Date().toISOString(),
            })
            .eq("id", orderId)
            .eq("user_id", user.id);

        if (updateError) {
            return res.status(500).json({ error: "Failed to record payment failure" });
        }

        return res.status(200).json({ success: true, paymentStatus: "failed" });
    } catch (err) {
        console.error("Razorpay payment-failure error:", err);
        return res.status(500).json({ error: err.message || "Failed to record payment failure" });
    }
}
