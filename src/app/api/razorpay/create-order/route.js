import { NextResponse } from "next/server";
import { getRazorpayInstance, getAuthenticatedSupabase } from "@/lib/razorpayServer";

export async function POST(request) {
    try {
        const { supabase, user, error: authError } = await getAuthenticatedSupabase(request);
        if (authError || !user) {
            return NextResponse.json({ error: authError || "Unauthorized" }, { status: 401 });
        }

        const body = await request.json();
        const { orderId, addressId, items, idempotencyKey } = body;

        let internalOrder = null;

        if (orderId) {
            // Retry flow: reuse existing pending/failed internal order
            const { data: existingOrder, error: fetchError } = await supabase
                .from("orders")
                .select("*")
                .eq("id", orderId)
                .eq("user_id", user.id)
                .single();

            if (fetchError || !existingOrder) {
                return NextResponse.json({ error: "Order not found" }, { status: 404 });
            }

            if (existingOrder.payment_status === "paid") {
                return NextResponse.json({ error: "Order is already paid" }, { status: 400 });
            }

            internalOrder = existingOrder;
        } else {
            // New order flow: validate cart & address and create order atomically via RPC
            if (!addressId || !Array.isArray(items) || items.length === 0) {
                return NextResponse.json({ error: "Address and cart items are required" }, { status: 400 });
            }

            const { data: rpcOrder, error: rpcError } = await supabase.rpc("create_order_from_cart", {
                p_user_id: user.id,
                p_address_id: addressId,
                p_items: items,
                p_payment_method: "razorpay",
                p_payment_reference: null,
                p_idempotency_key: idempotencyKey || null,
            });

            if (rpcError) {
                return NextResponse.json({ error: rpcError.message }, { status: 400 });
            }

            internalOrder = rpcOrder;
        }

        const razorpay = getRazorpayInstance();
        const amountInPaise = Math.round(Number(internalOrder.total_amount) * 100);

        const rzpOrder = await razorpay.orders.create({
            amount: amountInPaise,
            currency: "INR",
            receipt: internalOrder.order_number,
            notes: {
                internal_order_id: internalOrder.id,
                user_id: user.id,
            },
        });

        const { error: updateError } = await supabase
            .from("orders")
            .update({
                razorpay_order_id: rzpOrder.id,
                payment_method: "razorpay",
                updated_at: new Date().toISOString(),
            })
            .eq("id", internalOrder.id)
            .eq("user_id", user.id);

        if (updateError) {
            return NextResponse.json({ error: "Failed to link Razorpay order" }, { status: 500 });
        }

        return NextResponse.json({
            orderId: internalOrder.id,
            orderNumber: internalOrder.order_number,
            razorpayOrderId: rzpOrder.id,
            amount: rzpOrder.amount,
            currency: rzpOrder.currency,
            keyId: process.env.RAZORPAY_KEY_ID,
        });
    } catch (err) {
        console.error("Razorpay create-order error:", err);
        return NextResponse.json(
            { error: err.message || "Failed to create Razorpay order" },
            { status: 500 }
        );
    }
}
