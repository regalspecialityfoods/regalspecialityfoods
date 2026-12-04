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

        const { orderId, addressId, items, idempotencyKey, couponCode, mode = "test" } = req.body || {};

        let internalOrder = null;

        if (orderId) {
            const { data: existingOrder, error: fetchError } = await supabase
                .from("orders")
                .select("*")
                .eq("id", orderId)
                .eq("user_id", user.id)
                .single();

            if (fetchError || !existingOrder) {
                return res.status(404).json({ error: "Order not found" });
            }

            if (existingOrder.payment_status === "paid") {
                return res.status(400).json({ error: "Order is already paid" });
            }

            // Revalidate coupon availability on payment retry if one was applied
            if (existingOrder.coupon_code) {
                const { data: couponCheck, error: couponErr } = await supabase.rpc(
                    "validate_coupon",
                    {
                        p_code: existingOrder.coupon_code,
                        p_subtotal: Number(existingOrder.subtotal),
                        p_user_id: user.id,
                    }
                );
                if (couponErr || !couponCheck?.valid) {
                    return res.status(400).json({
                        error:
                            couponCheck?.error ||
                            couponErr?.message ||
                            "The coupon applied to this order is no longer valid",
                    });
                }
            }

            internalOrder = existingOrder;
        } else {
            if (!addressId || !Array.isArray(items) || items.length === 0) {
                return res.status(400).json({ error: "Address and cart items are required" });
            }

            const { data: rpcOrder, error: rpcError } = await supabase.rpc("create_order_from_cart", {
                p_user_id: user.id,
                p_address_id: addressId,
                p_items: items,
                p_payment_method: "razorpay",
                p_payment_reference: null,
                p_idempotency_key: idempotencyKey || null,
                p_coupon_code: couponCode ? String(couponCode).trim() : null,
            });

            if (rpcError) {
                return res.status(400).json({ error: rpcError.message });
            }

            internalOrder = rpcOrder;
        }

        const { razorpay, keyId } = getRazorpayInstance(mode);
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
            return res.status(500).json({ error: "Failed to link Razorpay order" });
        }

        return res.status(200).json({
            orderId: internalOrder.id,
            orderNumber: internalOrder.order_number,
            razorpayOrderId: rzpOrder.id,
            amount: rzpOrder.amount,
            currency: rzpOrder.currency,
            keyId,
        });
    } catch (err) {
        console.error("Razorpay create-order error:", err);
        return res.status(500).json({ error: err.message || "Failed to create Razorpay order" });
    }
}
