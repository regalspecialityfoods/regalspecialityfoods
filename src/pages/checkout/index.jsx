import React, { useState, useEffect, useMemo } from "react";
import { Container, Row, Col, Form, Alert, Spinner, Badge } from "react-bootstrap";
import { useRouter } from "next/router";
import { v4 as uuidv4 } from "uuid";
import { toast } from "react-toastify";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import CustomButton from "@/components/ui/CustomButton/CustomButton";
import CouponBox from "@/components/cart/CouponBox";
import styles from "./checkout.module.scss";

const DRAFT_STORAGE_KEY = "regal_checkout_draft";

const INITIAL_FORM = {
    fullName: "",
    email: "",
    phone: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India",
};

export default function CheckoutPage() {
    const router = useRouter();
    const {
        cartItems,
        cartTotal,
        clearCart,
        updateQuantity,
        removeFromCart,
        appliedCoupon,
        discountAmount,
    } = useCart();
    const { user, profile, signIn, signUp } = useAuth();

    const [step, setStep] = useState("address"); // 'address' | 'auth' | 'payment' | 'success'
    const [formData, setFormData] = useState(INITIAL_FORM);
    const [savedAddresses, setSavedAddresses] = useState([]);
    const [selectedAddressId, setSelectedAddressId] = useState("new");
    const [errors, setErrors] = useState({});

    // Auth state
    const [authMode, setAuthMode] = useState("login"); // 'login' | 'signup'
    const [authPassword, setAuthPassword] = useState("");
    const [authLoading, setAuthLoading] = useState(false);
    const [authError, setAuthError] = useState("");

    // Order creation state
    const [creatingOrder, setCreatingOrder] = useState(false);
    const [orderError, setOrderError] = useState("");
    const [idempotencyKey] = useState(() => uuidv4());

    const shippingCharge = useMemo(() => (cartTotal >= 999 || cartTotal === 0 ? 0 : 50), [cartTotal]);
    const grandTotal = Math.max(0, cartTotal - discountAmount) + shippingCharge;

    // Restore draft from sessionStorage on mount
    useEffect(() => {
        try {
            const draft = sessionStorage.getItem(DRAFT_STORAGE_KEY);
            if (draft) {
                const parsed = JSON.parse(draft);
                if (parsed.formData) setFormData((prev) => ({ ...prev, ...parsed.formData }));
                if (parsed.selectedAddressId) setSelectedAddressId(parsed.selectedAddressId);
            }
        } catch (err) {
            console.error("Failed to restore checkout draft", err);
        }
    }, []);

    // Persist draft to sessionStorage
    useEffect(() => {
        if (step !== "success") {
            sessionStorage.setItem(
                DRAFT_STORAGE_KEY,
                JSON.stringify({ formData, selectedAddressId })
            );
        }
    }, [formData, selectedAddressId, step]);

    // Pre-fill user details and load saved addresses when logged in
    useEffect(() => {
        if (!user) {
            setSavedAddresses([]);
            return;
        }

        setFormData((prev) => ({
            ...prev,
            fullName: prev.fullName || profile?.name || "",
            email: prev.email || user.email || "",
            phone: prev.phone || profile?.phone || "",
        }));

        const fetchAddresses = async () => {
            const { data, error } = await supabase
                .from("addresses")
                .select("*")
                .eq("user_id", user.id)
                .order("is_default", { ascending: false })
                .order("created_at", { ascending: false });

            if (!error && data && data.length > 0) {
                setSavedAddresses(data);
                setSelectedAddressId((prev) => (prev === "new" ? data[0].id : prev));
            }
        };

        fetchAddresses();
    }, [user, profile]);

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
        if (errors[name]) {
            setErrors((prev) => ({ ...prev, [name]: "" }));
        }
    };

    const validateAddressForm = () => {
        if (selectedAddressId !== "new") {
            return true;
        }
        const newErrors = {};
        if (!formData.fullName.trim()) newErrors.fullName = "Full name is required";
        if (!formData.email.trim() || !/^\S+@\S+\.\S+$/.test(formData.email)) {
            newErrors.email = "Valid email is required";
        }
        if (!formData.phone.trim() || formData.phone.trim().length < 10) {
            newErrors.phone = "Valid phone number is required";
        }
        if (!formData.addressLine1.trim()) newErrors.addressLine1 = "Address line 1 is required";
        if (!formData.city.trim()) newErrors.city = "City is required";
        if (!formData.state.trim()) newErrors.state = "State is required";
        if (!formData.postalCode.trim()) newErrors.postalCode = "Postal code is required";

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const resolveDeliveryAddressId = async (userId) => {
        if (selectedAddressId !== "new") {
            return selectedAddressId;
        }

        const { data, error } = await supabase
            .from("addresses")
            .insert({
                user_id: userId,
                full_name: formData.fullName.trim(),
                phone: formData.phone.trim(),
                address_line1: formData.addressLine1.trim(),
                address_line2: formData.addressLine2.trim(),
                city: formData.city.trim(),
                state: formData.state.trim(),
                postal_code: formData.postalCode.trim(),
                country: formData.country.trim() || "India",
                is_default: savedAddresses.length === 0,
            })
            .select("id")
            .single();

        if (error) throw error;
        return data.id;
    };

    const createPendingOrderAndRedirect = async (authenticatedUser) => {
        setCreatingOrder(true);
        setOrderError("");
        try {
            const addressId = await resolveDeliveryAddressId(authenticatedUser.id);
            const itemsPayload = cartItems.map((item) => ({
                productId: item.productId,
                sizeLabel: item.sizeLabel,
                quantity: item.quantity,
            }));

            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData?.session?.access_token;

            const res = await fetch("/api/razorpay/create-order", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    addressId,
                    items: itemsPayload,
                    idempotencyKey,
                    couponCode: appliedCoupon?.code || null,
                }),
            });

            const orderData = await res.json();
            if (!res.ok) {
                throw new Error(orderData.error || "Failed to create order");
            }

            clearCart();
            sessionStorage.removeItem(DRAFT_STORAGE_KEY);
            router.push(`/payment/${orderData.orderId}`);
        } catch (err) {
            console.error("Order creation error:", err);
            setOrderError(err.message || "Failed to create order. Please try again.");
            toast.error(err.message || "Failed to create order");
        } finally {
            setCreatingOrder(false);
        }
    };

    const handleAddressSubmit = async (e) => {
        e.preventDefault();
        if (!validateAddressForm()) return;

        if (user) {
            await createPendingOrderAndRedirect(user);
        } else {
            setStep("auth");
        }
    };

    const handleAuthSubmit = async (e) => {
        e.preventDefault();
        setAuthError("");
        setAuthLoading(true);
        try {
            let authenticatedUser;
            if (authMode === "login") {
                authenticatedUser = await signIn(formData.email, authPassword);
            } else {
                authenticatedUser = await signUp({
                    name: formData.fullName,
                    email: formData.email,
                    phone: formData.phone,
                    password: authPassword,
                });
            }
            toast.success("Signed in successfully");
            await createPendingOrderAndRedirect(authenticatedUser);
        } catch (err) {
            setAuthError(err.message || "Authentication failed");
        } finally {
            setAuthLoading(false);
        }
    };

    if (cartItems.length === 0 && step !== "success") {
        return (
            <div className={styles.checkoutPage}>
                <Container>
                    <div className={`${styles.card} ${styles.successBox}`}>
                        <h2>Your cart is empty</h2>
                        <p className="text-muted mb-4">Add some products before proceeding to checkout.</p>
                        <CustomButton onClick={() => router.push("/shop")}>Browse Shop</CustomButton>
                    </div>
                </Container>
            </div>
        );
    }

    return (
        <div className={styles.checkoutPage}>
            <Container>
                <h1 className={styles.pageTitle}>Checkout</h1>

                {step !== "success" && (
                    <div className={styles.stepper}>
                        <span
                            className={`${styles.stepItem} ${
                                step === "address" ? styles.active : styles.completed
                            }`}
                        >
                            1. Delivery Details
                        </span>
                        {!user && (
                            <span
                                className={`${styles.stepItem} ${
                                    step === "auth"
                                        ? styles.active
                                        : step === "payment"
                                        ? styles.completed
                                        : ""
                                }`}
                            >
                                2. Account
                            </span>
                        )}
                        <span className={`${styles.stepItem} ${step === "payment" ? styles.active : ""}`}>
                            {user ? "2. Payment" : "3. Payment"}
                        </span>
                    </div>
                )}

                {step === "success" && createdOrder ? (
                    <div className={`${styles.card} ${styles.successBox}`}>
                        <Badge bg="success" className="mb-3 px-3 py-2">
                            Order Confirmed
                        </Badge>
                        <h2>Thank you for your order!</h2>
                        <p className="text-muted mb-2">
                            Order Number: <strong>{createdOrder.order_number}</strong>
                        </p>
                        <p className="mb-4">
                            Total Paid: <strong>₹{createdOrder.total_amount}</strong>
                        </p>
                        <CustomButton onClick={() => router.push("/shop")}>Continue Shopping</CustomButton>
                    </div>
                ) : (
                    <Row>
                        <Col lg={7}>
                            {step === "address" && (
                                <div className={styles.card}>
                                    <h2 className={styles.sectionTitle}>Contact & Delivery Address</h2>

                                    {savedAddresses.length > 0 && (
                                        <div className="mb-4">
                                            <p className="fw-semibold mb-2">Select a saved address:</p>
                                            {savedAddresses.map((addr) => (
                                                <div
                                                    key={addr.id}
                                                    className={`${styles.addressCard} ${
                                                        selectedAddressId === addr.id ? styles.selected : ""
                                                    }`}
                                                    onClick={() => setSelectedAddressId(addr.id)}
                                                >
                                                    <div className="fw-bold">
                                                        {addr.full_name} ({addr.phone})
                                                    </div>
                                                    <div className="small text-muted">
                                                        {addr.address_line1}
                                                        {addr.address_line2 ? `, ${addr.address_line2}` : ""},{" "}
                                                        {addr.city}, {addr.state} - {addr.postal_code},{" "}
                                                        {addr.country}
                                                    </div>
                                                </div>
                                            ))}

                                            <div
                                                className={`${styles.addressCard} ${
                                                    selectedAddressId === "new" ? styles.selected : ""
                                                }`}
                                                onClick={() => setSelectedAddressId("new")}
                                            >
                                                <div className="fw-bold">+ Use a new delivery address</div>
                                            </div>
                                        </div>
                                    )}

                                    <Form onSubmit={handleAddressSubmit}>
                                        {selectedAddressId === "new" && (
                                            <>
                                                <Row>
                                                    <Col md={6} className="mb-3">
                                                        <Form.Label>Full Name *</Form.Label>
                                                        <Form.Control
                                                            name="fullName"
                                                            value={formData.fullName}
                                                            onChange={handleInputChange}
                                                            isInvalid={!!errors.fullName}
                                                        />
                                                        <Form.Control.Feedback type="invalid">
                                                            {errors.fullName}
                                                        </Form.Control.Feedback>
                                                    </Col>
                                                    <Col md={6} className="mb-3">
                                                        <Form.Label>Phone Number *</Form.Label>
                                                        <Form.Control
                                                            name="phone"
                                                            value={formData.phone}
                                                            onChange={handleInputChange}
                                                            isInvalid={!!errors.phone}
                                                        />
                                                        <Form.Control.Feedback type="invalid">
                                                            {errors.phone}
                                                        </Form.Control.Feedback>
                                                    </Col>
                                                </Row>

                                                <Form.Group className="mb-3">
                                                    <Form.Label>Email Address *</Form.Label>
                                                    <Form.Control
                                                        type="email"
                                                        name="email"
                                                        value={formData.email}
                                                        onChange={handleInputChange}
                                                        isInvalid={!!errors.email}
                                                    />
                                                    <Form.Control.Feedback type="invalid">
                                                        {errors.email}
                                                    </Form.Control.Feedback>
                                                </Form.Group>

                                                <Form.Group className="mb-3">
                                                    <Form.Label>Address Line 1 *</Form.Label>
                                                    <Form.Control
                                                        name="addressLine1"
                                                        value={formData.addressLine1}
                                                        onChange={handleInputChange}
                                                        isInvalid={!!errors.addressLine1}
                                                    />
                                                    <Form.Control.Feedback type="invalid">
                                                        {errors.addressLine1}
                                                    </Form.Control.Feedback>
                                                </Form.Group>

                                                <Form.Group className="mb-3">
                                                    <Form.Label>Address Line 2 (Optional)</Form.Label>
                                                    <Form.Control
                                                        name="addressLine2"
                                                        value={formData.addressLine2}
                                                        onChange={handleInputChange}
                                                    />
                                                </Form.Group>

                                                <Row>
                                                    <Col md={4} className="mb-3">
                                                        <Form.Label>City *</Form.Label>
                                                        <Form.Control
                                                            name="city"
                                                            value={formData.city}
                                                            onChange={handleInputChange}
                                                            isInvalid={!!errors.city}
                                                        />
                                                        <Form.Control.Feedback type="invalid">
                                                            {errors.city}
                                                        </Form.Control.Feedback>
                                                    </Col>
                                                    <Col md={4} className="mb-3">
                                                        <Form.Label>State *</Form.Label>
                                                        <Form.Control
                                                            name="state"
                                                            value={formData.state}
                                                            onChange={handleInputChange}
                                                            isInvalid={!!errors.state}
                                                        />
                                                        <Form.Control.Feedback type="invalid">
                                                            {errors.state}
                                                        </Form.Control.Feedback>
                                                    </Col>
                                                    <Col md={4} className="mb-3">
                                                        <Form.Label>Postal Code *</Form.Label>
                                                        <Form.Control
                                                            name="postalCode"
                                                            value={formData.postalCode}
                                                            onChange={handleInputChange}
                                                            isInvalid={!!errors.postalCode}
                                                        />
                                                        <Form.Control.Feedback type="invalid">
                                                            {errors.postalCode}
                                                        </Form.Control.Feedback>
                                                    </Col>
                                                </Row>
                                            </>
                                        )}

                                        {orderError && <Alert variant="danger">{orderError}</Alert>}

                                        <CustomButton type="submit" variant={1} fullWidth disabled={creatingOrder}>
                                            {creatingOrder ? "Please wait..." : "Continue"}
                                        </CustomButton>
                                    </Form>
                                </div>
                            )}

                            {step === "auth" && (
                                <div className={styles.card}>
                                    <h2 className={styles.sectionTitle}>
                                        {authMode === "login" ? "Sign In to Continue" : "Create an Account"}
                                    </h2>
                                    <p className="text-muted small mb-2">
                                        Your delivery details are saved. Sign in or create an account to complete payment.
                                    </p>

                                    <div className="mb-3">
                                        <button
                                            type="button"
                                            className="btn btn-link p-0 small"
                                            onClick={() => {
                                                setAuthError("");
                                                setAuthMode(authMode === "login" ? "signup" : "login");
                                            }}
                                        >
                                            {authMode === "login"
                                                ? "New customer? Create an account"
                                                : "Already have an account? Sign in"}
                                        </button>
                                    </div>

                                    {authError && (
                                        <Alert variant="danger" className="small">
                                            <div>{authError}</div>
                                            {authMode === "login" && (
                                                <button
                                                    type="button"
                                                    className="btn btn-link p-0 small fw-semibold text-danger text-decoration-underline mt-1"
                                                    onClick={() => {
                                                        setAuthError("");
                                                        setAuthMode("signup");
                                                    }}
                                                >
                                                    New customer? Create new account
                                                </button>
                                            )}
                                        </Alert>
                                    )}

                                    <Form onSubmit={handleAuthSubmit}>
                                        <Form.Group className="mb-3">
                                            <Form.Label>Email</Form.Label>
                                            <Form.Control
                                                type="email"
                                                value={formData.email}
                                                onChange={(e) =>
                                                    setFormData((prev) => ({ ...prev, email: e.target.value }))
                                                }
                                                required
                                            />
                                        </Form.Group>

                                        <Form.Group className="mb-3">
                                            <Form.Label>Password</Form.Label>
                                            <Form.Control
                                                type="password"
                                                value={authPassword}
                                                onChange={(e) => setAuthPassword(e.target.value)}
                                                minLength={6}
                                                required
                                            />
                                        </Form.Group>

                                        <div className="d-flex gap-2">
                                            <CustomButton type="submit" variant={1} disabled={authLoading}>
                                                {authLoading
                                                    ? "Please wait..."
                                                    : authMode === "login"
                                                    ? "Sign In & Continue"
                                                    : "Sign Up & Continue"}
                                            </CustomButton>
                                            <CustomButton
                                                type="button"
                                                onClick={() => setStep("address")}
                                            >
                                                Back
                                            </CustomButton>
                                        </div>
                                    </Form>
                                </div>
                            )}

                            {step === "payment" && (
                                <div className={styles.card}>
                                    <h2 className={styles.sectionTitle}>Payment (Mock Gateway)</h2>
                                    <p className="text-muted small mb-3">
                                        Modular mock payment gateway. Razorpay can be plugged in here later.
                                    </p>

                                    {paymentStatus === "failed" && (
                                        <Alert variant="danger">
                                            {paymentError || "Payment failed. No order was created."}
                                        </Alert>
                                    )}

                                    {paymentStatus === "processing" ? (
                                        <div className="text-center py-4">
                                            <Spinner animation="border" className="mb-2" />
                                            <p className="mb-0">Processing payment...</p>
                                        </div>
                                    ) : (
                                        <div className="d-flex flex-column gap-2">
                                            <CustomButton
                                                variant={1}
                                                fullWidth
                                                onClick={() => handlePayment("success")}
                                            >
                                                Pay ₹{grandTotal} (Simulate Success)
                                            </CustomButton>
                                            <button
                                                type="button"
                                                className="btn btn-outline-danger"
                                                onClick={() => handlePayment("failure")}
                                            >
                                                Simulate Payment Failure
                                            </button>
                                            <button
                                                type="button"
                                                className="btn btn-link text-muted"
                                                onClick={() => setStep("address")}
                                            >
                                                Back to Delivery Details
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </Col>

                        <Col lg={5}>
                            <div className={styles.card}>
                                <h2 className={styles.sectionTitle}>Order Summary</h2>
                                {cartItems.map((item) => (
                                    <div key={item.id} className={styles.summaryItem}>
                                        <div className="flex-grow-1">
                                            <div className="fw-semibold">{item.name}</div>
                                            <div className="d-flex align-items-center gap-3 mt-1">
                                                <span className="small text-muted">{item.sizeLabel}</span>
                                                <div className={styles.qtyStepper}>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            item.quantity > 1
                                                                ? updateQuantity(item.id, item.quantity - 1)
                                                                : removeFromCart(item.id)
                                                        }
                                                        aria-label="Decrease quantity"
                                                    >
                                                        −
                                                    </button>
                                                    <span>{item.quantity}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => updateQuantity(item.id, item.quantity + 1)}
                                                        disabled={item.quantity >= (item.maxPerOrder || 999)}
                                                        aria-label="Increase quantity"
                                                    >
                                                        +
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="text-end">
                                            {item.originalPrice && Number(item.originalPrice) > Number(item.price) && (
                                                <div className="d-flex align-items-center justify-content-end gap-1">
                                                    <span className="text-muted text-decoration-line-through small">
                                                        ₹{item.originalPrice * item.quantity}
                                                    </span>
                                                    <span className="badge bg-success" style={{ fontSize: "10px" }}>
                                                        {Math.round(((item.originalPrice - item.price) / item.originalPrice) * 100)}% OFF
                                                    </span>
                                                </div>
                                            )}
                                            <div className="fw-semibold">₹{item.price * item.quantity}</div>
                                        </div>
                                    </div>
                                ))}

                                <CouponBox />

                                <div className={styles.summaryRow}>
                                    <span>Subtotal</span>
                                    <span>₹{cartTotal}</span>
                                </div>
                                {appliedCoupon && (
                                    <div className={`${styles.summaryRow} text-success fw-semibold`}>
                                        <span>Discount ({appliedCoupon.code})</span>
                                        <span>−₹{discountAmount}</span>
                                    </div>
                                )}
                                <div className={styles.summaryRow}>
                                    <span>Shipping</span>
                                    <span>{shippingCharge === 0 ? "Free" : `₹${shippingCharge}`}</span>
                                </div>
                                <div className={styles.summaryTotal}>
                                    <span>Total</span>
                                    <span>₹{grandTotal}</span>
                                </div>
                            </div>
                        </Col>
                    </Row>
                )}
            </Container>
        </div>
    );
}
