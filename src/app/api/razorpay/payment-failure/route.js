import { NextResponse } from "next/server";
import { getAuthenticatedSupabase } from "@/lib/razorpayServer";

export async function POST(request) {
    try {
        const { supabase, user, error: authError } = await getAuthenticatedSupabase(request);
        if (authError || !user) {
            return NextResponse.json({ error: authError || "Unauthorized" }, { status: 401 });
        }

        const { orderId } = await request.json();
        if (!orderId) {
            return NextResponse.json({ error: "orderId is required" }, { status: 400 });
        }

        const { data: order, error: fetchError } = await supabase
            .from("orders")
            .select("id, payment_status")
            .eq("id", orderId)
            .eq("user_id", user.id)
            .single();

        if (fetchError || !order) {
            return NextResponse.json({ error: "Order not found" }, { status: 404 });
        }

        // Never overwrite an already-paid order
        if (order.payment_status === "paid") {
            return NextResponse.json({ success: true, paymentStatus: "paid" });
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
            return NextResponse.json({ error: "Failed to record payment failure" }, { status: 500 });
        }

        return NextResponse.json({ success: true, paymentStatus: "failed" });
    } catch (err) {
        console.error("Razorpay payment-failure error:", err);
        return NextResponse.json(
            { error: err.message || "Failed to record payment failure" },
            { status: 500 }
        );
    }
}
