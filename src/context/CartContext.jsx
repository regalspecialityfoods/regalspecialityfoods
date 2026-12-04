import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { v4 as uuidv4 } from "uuid";
import { supabase } from "@/lib/supabaseClient";

const CartContext = createContext();

const CART_STORAGE_KEY = "regal_cart";
const COUPON_STORAGE_KEY = "regal_applied_coupon";

export const useCart = () => {
    const context = useContext(CartContext);
    if (!context) {
        throw new Error("useCart must be used within a CartProvider");
    }
    return context;
};

export const CartProvider = ({ children }) => {
    const [cartItems, setCartItems] = useState([]);
    const [isCartOpen, setIsCartOpen] = useState(false);

    // Coupon state
    const [appliedCoupon, setAppliedCoupon] = useState(null);
    const [discountAmount, setDiscountAmount] = useState(0);
    const [couponLoading, setCouponLoading] = useState(false);
    const [couponError, setCouponError] = useState("");
    const [hydrated, setHydrated] = useState(false);

    // Load cart & coupon from localStorage on mount
    useEffect(() => {
        try {
            const savedCart = localStorage.getItem(CART_STORAGE_KEY);
            if (savedCart) {
                setCartItems(JSON.parse(savedCart));
            }
            const savedCoupon = localStorage.getItem(COUPON_STORAGE_KEY);
            if (savedCoupon) {
                const parsed = JSON.parse(savedCoupon);
                if (parsed?.coupon?.code) {
                    setAppliedCoupon(parsed.coupon);
                    setDiscountAmount(Number(parsed.discountAmount || 0));
                }
            }
        } catch (error) {
            console.error("Failed to restore cart/coupon from localStorage", error);
        } finally {
            setHydrated(true);
        }
    }, []);

    // Persist cart to localStorage whenever it changes
    useEffect(() => {
        if (!hydrated) return;
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    }, [cartItems, hydrated]);

    const persistCoupon = (coupon, discount) => {
        if (coupon) {
            localStorage.setItem(
                COUPON_STORAGE_KEY,
                JSON.stringify({ coupon, discountAmount: discount })
            );
        } else {
            localStorage.removeItem(COUPON_STORAGE_KEY);
        }
    };

    const removeCoupon = useCallback(() => {
        setAppliedCoupon(null);
        setDiscountAmount(0);
        setCouponError("");
        localStorage.removeItem(COUPON_STORAGE_KEY);
    }, []);

    const validateCouponRequest = useCallback(async (code, items) => {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;

        const headers = { "Content-Type": "application/json" };
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }

        const res = await fetch("/api/coupons/validate", {
            method: "POST",
            headers,
            body: JSON.stringify({
                code,
                items: items.map((item) => ({
                    productId: item.productId,
                    sizeLabel: item.sizeLabel,
                    quantity: item.quantity,
                })),
            }),
        });

        const data = await res.json();
        return { ok: res.ok, data };
    }, []);

    const applyCoupon = useCallback(
        async (rawCode) => {
            const trimmed = String(rawCode || "").trim();
            if (!trimmed) {
                setCouponError("Please enter a coupon code");
                return { success: false, error: "Please enter a coupon code" };
            }
            if (cartItems.length === 0) {
                setCouponError("Add items to your cart before applying a coupon");
                return { success: false, error: "Cart is empty" };
            }

            setCouponLoading(true);
            setCouponError("");
            try {
                const { ok, data } = await validateCouponRequest(trimmed, cartItems);
                if (!ok || !data?.valid) {
                    const errMsg = data?.error || "Invalid or expired coupon code";
                    setCouponError(errMsg);
                    return { success: false, error: errMsg };
                }

                setAppliedCoupon(data.coupon);
                setDiscountAmount(Number(data.discountAmount || 0));
                persistCoupon(data.coupon, Number(data.discountAmount || 0));
                return {
                    success: true,
                    coupon: data.coupon,
                    discountAmount: Number(data.discountAmount || 0),
                };
            } catch (err) {
                const errMsg = err.message || "Unable to validate coupon";
                setCouponError(errMsg);
                return { success: false, error: errMsg };
            } finally {
                setCouponLoading(false);
            }
        },
        [cartItems, validateCouponRequest]
    );

    // Automatically re-validate applied coupon when cart items change
    useEffect(() => {
        if (!hydrated || !appliedCoupon?.code) return;

        if (cartItems.length === 0) {
            removeCoupon();
            return;
        }

        let cancelled = false;
        const revalidate = async () => {
            try {
                const { ok, data } = await validateCouponRequest(appliedCoupon.code, cartItems);
                if (cancelled) return;
                if (!ok || !data?.valid) {
                    setAppliedCoupon(null);
                    setDiscountAmount(0);
                    setCouponError(data?.error || "Coupon is no longer applicable");
                    localStorage.removeItem(COUPON_STORAGE_KEY);
                } else {
                    const newDiscount = Number(data.discountAmount || 0);
                    setAppliedCoupon(data.coupon);
                    setDiscountAmount(newDiscount);
                    setCouponError("");
                    persistCoupon(data.coupon, newDiscount);
                }
            } catch (err) {
                console.error("Failed to revalidate coupon:", err);
            }
        };

        revalidate();
        return () => {
            cancelled = true;
        };
    }, [cartItems, hydrated, appliedCoupon?.code, validateCouponRequest, removeCoupon]);

    const addToCart = (product, selectedSize) => {
        setCartItems((prevItems) => {
            const existingItemIndex = prevItems.findIndex(
                (item) => item.productId === product.id && item.sizeLabel === selectedSize.label
            );

            if (existingItemIndex > -1) {
                const item = prevItems[existingItemIndex];
                if (item.quantity >= (item.maxPerOrder || 999)) {
                    return prevItems;
                }

                const updatedItems = [...prevItems];
                updatedItems[existingItemIndex] = {
                    ...updatedItems[existingItemIndex],
                    quantity: updatedItems[existingItemIndex].quantity + 1,
                };
                return updatedItems;
            } else {
                const newItem = {
                    id: uuidv4(),
                    productId: product.id,
                    name: product.name,
                    image: product.image,
                    sizeLabel: selectedSize.label,
                    price: selectedSize.currentPrice,
                    originalPrice: selectedSize.originalPrice
                        ? Number(selectedSize.originalPrice)
                        : null,
                    quantity: 1,
                    maxPerOrder: selectedSize.maxPerOrder || 5,
                };
                return [...prevItems, newItem];
            }
        });
    };

    const removeFromCart = (cartItemId) => {
        setCartItems((prevItems) => prevItems.filter((item) => item.id !== cartItemId));
    };

    const updateQuantity = (cartItemId, newQuantity) => {
        setCartItems((prevItems) =>
            prevItems.map((item) => {
                if (item.id === cartItemId) {
                    if (newQuantity < 1) return item;
                    if (newQuantity > (item.maxPerOrder || 999)) return item;
                    return { ...item, quantity: newQuantity };
                }
                return item;
            })
        );
    };

    const clearCart = () => {
        setCartItems([]);
        removeCoupon();
    };

    const cartCount = cartItems.reduce((total, item) => total + item.quantity, 0);
    const cartTotal = cartItems.reduce((total, item) => total + item.price * item.quantity, 0);

    const toggleCart = (state) => {
        setIsCartOpen(state !== undefined ? state : !isCartOpen);
    };

    return (
        <CartContext.Provider
            value={{
                cartItems,
                addToCart,
                removeFromCart,
                updateQuantity,
                clearCart,
                cartCount,
                cartTotal,
                isCartOpen,
                toggleCart,
                appliedCoupon,
                discountAmount,
                couponLoading,
                couponError,
                applyCoupon,
                removeCoupon,
            }}
        >
            {children}
        </CartContext.Provider>
    );
};
