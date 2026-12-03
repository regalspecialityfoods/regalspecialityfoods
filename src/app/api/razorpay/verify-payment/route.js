import crypto from "crypto";
import { NextResponse } from "next/server";
import { getRazorpayInstance, getAuthenticatedSupabase } from "@/lib/razorpayServer";

export async function POST(request) {
    try {
        const { supabase, user, error: authError } = await getAuthenticatedSupabase(request);
        if (authError || !user) {
            return NextResponse.json({ error: authError || "Unauthorized" }, { status: 401 });
        }

        const {
            razorpay_payment_id,
            razorpay_order_id,
            razorpay_signature,
            orderId,
        } = await request.json();

        if (!razorpay_payment_id || !razorpay_order_id || !razorpay_signature || !orderId) {
            return NextResponse.json({ error: "Missing payment verification fields" }, { status: 400 });
        }

        // 1. Fetch internal order and verify ownership
        const { data: order, error: orderError } = await supabase
            .from("orders")
            .select("*")
            .eq("id", orderId)
            .eq("user_id", user.id)
            .single();

        if (orderError || !order) {
            return NextResponse.json({ error: "Order not found" }, { status: 404 });
        }

        // 2. Handle duplicate verification safely
        if (order.payment_status === "paid") {
            return NextResponse.json({
                success: true,
                duplicate: true,
                orderId: order.id,
                orderNumber: order.order_number,
                paymentStatus: "paid",
            });
        }

        // 3. Validate Razorpay Order ID against database
        if (order.razorpay_order_id !== razorpay_order_id) {
            return NextResponse.json({ error: "Razorpay Order ID mismatch" }, { status: 400 });
        }

        // 4. Verify HMAC SHA256 signature
        const expectedSignature = crypto
            .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
            .update(`${razorpay_order_id}|${razorpay_payment_id}`)
            .digest("hex");

        if (expectedSignature !== razorpay_signature) {
            return NextResponse.json({ error: "Invalid payment signature" }, { status: 400 });
        }

        // 5. Fetch payment details from Razorpay API and verify amount, currency, and status
        const razorpay = getRazorpayInstance();
        const payment = await razorpay.payments.fetch(razorpay_payment_id);

        const expectedPaise = Math.round(Number(order.total_amount) * 100);
        if (
            payment.order_id !== razorpay_order_id ||
            payment.amount !== expectedPaise ||
            payment.currency !== "INR" ||
            payment.status !== "captured"
        ) {
            return NextResponse.json(
                { error: "Payment verification failed: amount, currency, or capture status mismatch" },
                { status: 400 }
            );
        }

        // 6. Update internal order to paid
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
            return NextResponse.json({ error: "Failed to update order status" }, { status: 500 });
        }

        return NextResponse.json({
            success: true,
            orderId: order.id,
            orderNumber: order.order_number,
            paymentStatus: "paid",
        });
    } catch (err) {
        console.error("Razorpay verify-payment error:", err);
        return NextResponse.json(
            { error: err.message || "Payment verification failed" },
            { status: 500 }
        );
    }
}
