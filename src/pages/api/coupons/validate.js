import { createClient } from "@supabase/supabase-js";
import { getAuthenticatedSupabase } from "@/lib/razorpayServer";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

async function computeAuthoritativeSubtotal(supabase, items) {
    let subtotal = 0;

    for (const item of items) {
        const qty = Number(item.quantity);
        if (!Number.isInteger(qty) || qty <= 0) {
            throw new Error("Invalid item quantity");
        }

        const { data: variant, error } = await supabase
            .from("product_variants")
            .select("current_price")
            .eq("product_id", item.productId)
            .eq("label", item.sizeLabel)
            .limit(1)
            .single();

        if (error || !variant) {
            throw new Error("Product variant not found");
        }

        subtotal += Number(variant.current_price || 0) * qty;
    }

    return Math.round(subtotal * 100) / 100;
}

export default async function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({ error: "Method not allowed" });
    }

    try {
        const { code, items, subtotal } = req.body || {};

        if (!code || !String(code).trim()) {
            return res.status(400).json({ valid: false, error: "Please enter a coupon code" });
        }

        // Support both authenticated customers and guest checkout
        const authResult = await getAuthenticatedSupabase(req);
        const supabase = authResult.supabase || createClient(supabaseUrl, supabaseAnonKey);
        const userId = authResult.user?.id || null;

        let authoritativeSubtotal = 0;
        if (Array.isArray(items) && items.length > 0) {
            authoritativeSubtotal = await computeAuthoritativeSubtotal(supabase, items);
        } else if (subtotal !== undefined && Number(subtotal) >= 0) {
            authoritativeSubtotal = Math.round(Number(subtotal) * 100) / 100;
        } else {
            return res.status(400).json({ valid: false, error: "Cart items are required" });
        }

        const { data, error } = await supabase.rpc("validate_coupon", {
            p_code: String(code).trim(),
            p_subtotal: authoritativeSubtotal,
            p_user_id: userId,
        });

        if (error) {
            return res.status(400).json({ valid: false, error: error.message });
        }

        if (!data?.valid) {
            return res.status(400).json({
                valid: false,
                error: data?.error || "Invalid or expired coupon code",
            });
        }

        return res.status(200).json({
            valid: true,
            coupon: {
                id: data.coupon_id,
                code: data.code,
                description: data.description,
                discountType: data.discount_type,
                discountValue: Number(data.discount_value),
                maximumDiscount:
                    data.maximum_discount != null ? Number(data.maximum_discount) : null,
                minimumOrderAmount: Number(data.minimum_order_amount || 0),
            },
            discountAmount: Number(data.discount_amount || 0),
            subtotal: Number(data.subtotal || 0),
            shippingCharge: Number(data.shipping_charge || 0),
            totalAmount: Number(data.total_amount || 0),
        });
    } catch (err) {
        console.error("POST /api/coupons/validate error:", err);
        return res.status(500).json({
            valid: false,
            error: err.message || "Failed to validate coupon",
        });
    }
}
