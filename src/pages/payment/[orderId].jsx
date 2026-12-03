import React, { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { Container, Row, Col, Spinner, Alert, Image, Form } from "react-bootstrap";
import { Lock, CheckCircle2, MapPin } from "lucide-react";
import { toast } from "react-toastify";
import { supabase } from "@/lib/supabaseClient";
import CustomButton from "@/components/ui/CustomButton/CustomButton";
import styles from "../checkout/checkout.module.scss";

function loadRazorpayScript() {
    return new Promise((resolve) => {
        if (typeof window !== "undefined" && window.Razorpay) {
            resolve(true);
            return;
        }
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
    });
}

export default function PaymentPage() {
    const router = useRouter();
    const { orderId } = router.query;

    const [order, setOrder] = useState(null);
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [paymentState, setPaymentState] = useState("idle"); // 'idle' | 'processing' | 'failed'
    const [errorMsg, setErrorMsg] = useState("");
    const [razorpayMode, setRazorpayMode] = useState("test"); // 'test' | 'live'

    useEffect(() => {
        if (!orderId) return;

        const fetchOrder = async () => {
            setLoading(true);
            const { data: orderData, error: orderError } = await supabase
                .from("orders")
                .select("*, users(name, email, phone), addresses(*)")
                .eq("id", orderId)
                .single();

            if (orderError || !orderData) {
                setLoading(false);
                return;
            }

            const { data: itemsData } = await supabase
                .from("order_items")
                .select("*")
                .eq("order_id", orderId);

            setOrder(orderData);
            setItems(itemsData || []);
            if (orderData.payment_status === "failed") {
                setPaymentState("failed");
                setErrorMsg("Your previous payment attempt did not go through. Please try again.");
            }
            setLoading(false);
        };

        fetchOrder();
    }, [orderId]);

    const handleRazorpayPayment = async () => {
        if (!order || order.payment_status === "paid") return;

        setPaymentState("processing");
        setErrorMsg("");

        try {
            const scriptLoaded = await loadRazorpayScript();
            if (!scriptLoaded) {
                throw new Error("Unable to load payment gateway. Please check your connection.");
            }

            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData?.session?.access_token;
            if (!token) {
                router.push(`/login?redirect=${encodeURIComponent(router.asPath)}`);
                return;
            }

            const createRes = await fetch("/api/razorpay/create-order", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ orderId: order.id, mode: razorpayMode }),
            });

            const createData = await createRes.json();
            if (!createRes.ok) {
                throw new Error(createData.error || "Unable to initialize payment");
            }

            const options = {
                key: createData.keyId,
                amount: createData.amount,
                currency: createData.currency,
                name: "Regal Specialty Foods",
                description: `Order ${createData.orderNumber}`,
                order_id: createData.razorpayOrderId,
                prefill: {
                    name: order.users?.name || "",
                    email: order.users?.email || "",
                    contact: order.users?.phone || "",
                },
                theme: {
                    color: "#dc2626",
                },
                handler: async function (response) {
                    try {
                        const verifyRes = await fetch("/api/razorpay/verify-payment", {
                            method: "POST",
                            headers: {
                                "Content-Type": "application/json",
                                Authorization: `Bearer ${token}`,
                            },
                            body: JSON.stringify({
                                razorpay_payment_id: response.razorpay_payment_id,
                                razorpay_order_id: response.razorpay_order_id,
                                razorpay_signature: response.razorpay_signature,
                                orderId: order.id,
                                mode: razorpayMode,
                            }),
                        });

                        const verifyData = await verifyRes.json();
                        if (!verifyRes.ok) {
                            throw new Error(verifyData.error || "Payment verification failed");
                        }

                        setOrder((prev) => ({
                            ...prev,
                            payment_status: "paid",
                            order_status: "Confirmed",
                            razorpay_order_id: response.razorpay_order_id,
                            razorpay_payment_id: response.razorpay_payment_id,
                        }));
                        setPaymentState("idle");
                        toast.success("Payment successful! Thank you for your order.");
                    } catch (verifyErr) {
                        setPaymentState("failed");
                        setErrorMsg(verifyErr.message || "Payment verification failed.");
                        toast.error("Payment verification failed");
                    }
                },
                modal: {
                    ondismiss: function () {
                        setPaymentState("idle");
                    },
                },
            };

            const rzp = new window.Razorpay(options);
            rzp.on("payment.failed", async function (response) {
                await fetch("/api/razorpay/payment-failure", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ orderId: order.id }),
                });

                setOrder((prev) => ({ ...prev, payment_status: "failed" }));
                setPaymentState("failed");
                setErrorMsg(
                    response?.error?.description || "Payment did not go through. Please try again."
                );
                toast.error("Payment failed");
            });

            rzp.open();
        } catch (err) {
            console.error("Razorpay checkout error:", err);
            setPaymentState("failed");
            setErrorMsg(err.message || "Unable to start payment.");
        }
    };

    if (loading) {
        return (
            <div className={styles.checkoutPage}>
                <Container style={{ maxWidth: "1200px" }} className="text-center py-5">
                    <Spinner animation="border" />
                </Container>
            </div>
        );
    }

    if (!order) {
        return (
            <div className={styles.checkoutPage}>
                <Container style={{ maxWidth: "1200px" }}>
                    <div className={`${styles.card} ${styles.successBox}`}>
                        <h2>Order not found</h2>
                        <CustomButton onClick={() => router.push("/shop")}>Back to Shop</CustomButton>
                    </div>
                </Container>
            </div>
        );
    }

    if (order.payment_status === "paid") {
        return (
            <div className={styles.checkoutPage}>
                <Container style={{ maxWidth: "720px" }}>
                    <div className={`${styles.card} ${styles.successBox}`}>
                        <CheckCircle2 size={52} className="text-success mb-3" />
                        <h2 className="fw-bold mb-2">Thank you for your order!</h2>
                        <p className="text-muted mb-4">
                            Your payment of <strong>₹{order.total_amount}</strong> has been received and your
                            order is confirmed.
                        </p>
                        <div className="d-flex justify-content-center gap-3 flex-wrap">
                            <CustomButton onClick={() => router.push(`/account/orders/${order.id}`)}>
                                View Order Details
                            </CustomButton>
                            <CustomButton variant={1} onClick={() => router.push("/shop")}>
                                Continue Shopping
                            </CustomButton>
                        </div>
                    </div>
                </Container>
            </div>
        );
    }

    return (
        <div className={styles.checkoutPage} style={{ padding: "32px 0 64px" }}>
            <Container style={{ maxWidth: "1200px" }}>
                {/* Checkout Progress */}
                <div className={`${styles.stepper} mb-4`}>
                    <span className={`${styles.stepItem} ${styles.completed}`}>1. Delivery ✓</span>
                    <span className={`${styles.stepItem} ${styles.completed}`}>2. Account ✓</span>
                    <span className={`${styles.stepItem} ${styles.active}`}>3. Payment</span>
                </div>

                <Row className="g-4 align-items-start">
                    {/* Left: Payment Details */}
                    <Col lg={7}>
                        <div className={styles.card}>
                            <div className="d-flex justify-content-between align-items-center mb-2">
                                <h2 className="fw-bold fs-4 mb-0">Payment Details</h2>
                                <Form.Check
                                    type="switch"
                                    id="razorpay-mode-switch"
                                    label={
                                        <span className="small text-muted">
                                            {razorpayMode === "live" ? "Live" : "Test"}
                                        </span>
                                    }
                                    checked={razorpayMode === "live"}
                                    onChange={(e) =>
                                        setRazorpayMode(e.target.checked ? "live" : "test")
                                    }
                                />
                            </div>
                            <p className="text-muted mb-4">
                                Complete your purchase safely with encrypted checkout.
                            </p>

                            <div className="p-3 rounded-3 bg-light border mb-4 d-flex justify-content-between align-items-center">
                                <span className="text-muted fw-semibold">Total Payable</span>
                                <span className="fs-3 fw-bold text-dark">₹{order.total_amount}</span>
                            </div>

                            {paymentState === "failed" && errorMsg && (
                                <Alert variant="danger" className="mb-3 small">
                                    {errorMsg}
                                </Alert>
                            )}

                            {paymentState === "processing" ? (
                                <div className="text-center py-4">
                                    <Spinner animation="border" className="mb-2" />
                                    <p className="mb-0 text-muted">Opening secure payment...</p>
                                </div>
                            ) : (
                                <CustomButton variant={1} fullWidth onClick={handleRazorpayPayment}>
                                    Pay ₹{order.total_amount} Securely
                                </CustomButton>
                            )}

                            <div className="d-flex align-items-center justify-content-center gap-2 text-muted small mt-3">
                                <Lock size={14} />
                                <span>Secure payment powered by Razorpay</span>
                            </div>
                        </div>
                    </Col>

                    {/* Right: Order Summary */}
                    <Col lg={5}>
                        <div className={styles.card}>
                            <h2 className="fw-bold fs-5 mb-3">Order Summary</h2>

                            <div className="mb-3">
                                {items.map((item) => (
                                    <div key={item.id} className={styles.summaryItem}>
                                        <div className="d-flex align-items-center gap-3">
                                            {item.product_image && (
                                                <Image
                                                    src={item.product_image}
                                                    alt={item.product_name}
                                                    width={52}
                                                    height={52}
                                                    rounded
                                                    style={{ objectFit: "cover", border: "1px solid #f3f4f6" }}
                                                />
                                            )}
                                            <div>
                                                <div className="fw-semibold small">{item.product_name}</div>
                                                <div className="text-muted" style={{ fontSize: "12px" }}>
                                                    {item.variant_label} × {item.quantity}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="fw-semibold">₹{item.total_price}</div>
                                    </div>
                                ))}
                            </div>

                            <div className={styles.summaryRow}>
                                <span>Subtotal</span>
                                <span>₹{order.subtotal}</span>
                            </div>
                            <div className={styles.summaryRow}>
                                <span>Shipping</span>
                                <span>
                                    {order.shipping_charge === 0 ? "Free" : `₹${order.shipping_charge}`}
                                </span>
                            </div>
                            <div className={styles.summaryTotal}>
                                <span>Total</span>
                                <span>₹{order.total_amount}</span>
                            </div>

                            {order.addresses && (
                                <div className="mt-4 pt-3 border-top">
                                    <div className="d-flex align-items-center gap-2 fw-semibold small mb-2">
                                        <MapPin size={15} />
                                        <span>Delivery Address</span>
                                    </div>
                                    <div className="small text-muted">
                                        <div className="text-dark fw-medium">{order.addresses.full_name}</div>
                                        <div>
                                            {order.addresses.address_line1}
                                            {order.addresses.address_line2
                                                ? `, ${order.addresses.address_line2}`
                                                : ""}
                                        </div>
                                        <div>
                                            {order.addresses.city}, {order.addresses.state} -{" "}
                                            {order.addresses.postal_code}
                                        </div>
                                        <div>{order.addresses.phone}</div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </Col>
                </Row>
            </Container>
        </div>
    );
}
