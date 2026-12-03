import crypto from "crypto";
import { getRazorpayInstance, getAuthenticatedSupabase } from "@/lib/razorpayServer";

export default async function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({ error: "Method not allowed" });
    }

    try {
        const { supabase, user, error: authError } = await getAuthenticatedSupabase(req);
        if (authError || !user) {
            return res.status(401).json({ error: authError || "Unauthorized" });
        }

        const {
            razorpay_payment_id,
            razorpay_order_id,
            razorpay_signature,
            orderId,
            mode = "test",
        } = req.body || {};

        if (!razorpay_payment_id || !razorpay_order_id || !razorpay_signature || !orderId) {
            return res.status(400).json({ error: "Missing payment verification fields" });
        }

        const { data: order, error: orderError } = await supabase
            .from("orders")
            .select("*")
            .eq("id", orderId)
            .eq("user_id", user.id)
            .single();

        if (orderError || !order) {
            return res.status(404).json({ error: "Order not found" });
        }

        if (order.payment_status === "paid") {
            return res.status(200).json({
                success: true,
                duplicate: true,
                orderId: order.id,
                orderNumber: order.order_number,
                paymentStatus: "paid",
            });
        }

        if (order.razorpay_order_id !== razorpay_order_id) {
            return res.status(400).json({ error: "Razorpay Order ID mismatch" });
        }

        const { razorpay, keySecret } = getRazorpayInstance(mode);

        const expectedSignature = crypto
            .createHmac("sha256", keySecret)
            .update(`${razorpay_order_id}|${razorpay_payment_id}`)
            .digest("hex");

        if (expectedSignature !== razorpay_signature) {
            return res.status(400).json({ error: "Invalid payment signature" });
        }

        const payment = await razorpay.payments.fetch(razorpay_payment_id);

        const expectedPaise = Math.round(Number(order.total_amount) * 100);
        if (
            payment.order_id !== razorpay_order_id ||
            payment.amount !== expectedPaise ||
            payment.currency !== "INR" ||
            payment.status !== "captured"
        ) {
            return res.status(400).json({
                error: "Payment verification failed: amount, currency, or capture status mismatch",
            });
        }

        const { error: updateError } = await supabase
            .from("orders")
            .update({
                payment_status: "paid",
                order_status: "Confirmed",
                razorpay_payment_id,
                payment_reference: razorpay_payment_id,
                updated_at: new Date().toISOString(),
            })
            .eq("id", order.id)
            .eq("user_id", user.id);

        if (updateError) {
            return res.status(500).json({ error: "Failed to update order status" });
        }

        return res.status(200).json({
            success: true,
            orderId: order.id,
            orderNumber: order.order_number,
            paymentStatus: "paid",
        });
    } catch (err) {
        console.error("Razorpay verify-payment error:", err);
        return res.status(500).json({ error: err.message || "Payment verification failed" });
    }
}
