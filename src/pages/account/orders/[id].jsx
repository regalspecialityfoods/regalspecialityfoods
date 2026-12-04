import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { Row, Col, Table, Badge, ProgressBar, Spinner, Image, Alert } from "react-bootstrap";
import AccountLayout from "@/components/account/AccountLayout";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";

const STATUS_STEPS = ["Pending", "Confirmed", "Processing", "Shipped", "Delivered"];

export default function CustomerOrderDetailsPage() {
    const router = useRouter();
    const { id } = router.query;
    const { user } = useAuth();

    const [order, setOrder] = useState(null);
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!id || !user) return;
        const fetchOrder = async () => {
            setLoading(true);
            const { data: orderData } = await supabase
                .from("orders")
                .select("*, addresses(*)")
                .eq("id", id)
                .eq("user_id", user.id)
                .single();

            if (orderData) {
                const { data: itemsData } = await supabase
                    .from("order_items")
                    .select("*")
                    .eq("order_id", id);
                setOrder(orderData);
                setItems(itemsData || []);
            }
            setLoading(false);
        };
        fetchOrder();
    }, [id, user]);

    const stepIndex = order ? STATUS_STEPS.indexOf(order.order_status) : -1;
    const progress =
        order?.order_status === "Cancelled"
            ? 100
            : stepIndex >= 0
            ? ((stepIndex + 1) / STATUS_STEPS.length) * 100
            : 20;

    return (
        <AccountLayout>
            <div className="mb-3">
                <Link href="/account/orders" className="text-decoration-none text-muted small">
                    ← Back to My Orders
                </Link>
            </div>

            {loading ? (
                <div className="text-center py-5">
                    <Spinner animation="border" />
                </div>
            ) : !order ? (
                <Alert variant="danger">Order not found or you do not have access to it.</Alert>
            ) : (
                <>
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
                        <div>
                            <h3 className="fw-bold mb-1">Order {order.order_number}</h3>
                            <div className="small text-muted">
                                Placed on {new Date(order.created_at).toLocaleString()}
                            </div>
                        </div>
                        {(order.payment_status === "pending" || order.payment_status === "failed") && (
                            <Link href={`/payment/${order.id}`} className="btn btn-warning fw-semibold">
                                Complete Payment
                            </Link>
                        )}
                    </div>

                    <div className="mb-4 p-3 border rounded bg-light">
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="fw-semibold">Order Progress</span>
                            <Badge bg={order.order_status === "Cancelled" ? "danger" : "dark"}>
                                {order.order_status}
                            </Badge>
                        </div>
                        <ProgressBar
                            now={progress}
                            variant={order.order_status === "Cancelled" ? "danger" : "success"}
                            style={{ height: "8px" }}
                        />
                        {order.order_status !== "Cancelled" && (
                            <div className="d-flex justify-content-between mt-2 small text-muted">
                                {STATUS_STEPS.map((s) => (
                                    <span
                                        key={s}
                                        className={s === order.order_status ? "fw-bold text-dark" : ""}
                                    >
                                        {s}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    <h5 className="fw-bold mb-3">Purchased Products</h5>
                    <Table responsive className="align-middle mb-4">
                        <thead className="table-light">
                            <tr>
                                <th>Product</th>
                                <th>Variant</th>
                                <th>Price</th>
                                <th>Qty</th>
                                <th>Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((item) => (
                                <tr key={item.id}>
                                    <td>
                                        <div className="d-flex align-items-center gap-2">
                                            {item.product_image && (
                                                <Image
                                                    src={item.product_image}
                                                    alt={item.product_name}
                                                    width={44}
                                                    height={44}
                                                    rounded
                                                    style={{ objectFit: "cover" }}
                                                />
                                            )}
                                            <span className="fw-semibold">{item.product_name}</span>
                                        </div>
                                    </td>
                                    <td>{item.variant_label}</td>
                                    <td>
                                        {item.original_unit_price && Number(item.original_unit_price) > Number(item.unit_price) && (
                                            <span className="text-muted text-decoration-line-through me-1 small">
                                                ₹{item.original_unit_price}
                                            </span>
                                        )}
                                        <span>₹{item.unit_price}</span>
                                    </td>
                                    <td>{item.quantity}</td>
                                    <td className="fw-semibold">₹{item.total_price}</td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>

                    <Row className="g-4">
                        <Col md={6}>
                            <div className="p-3 border rounded h-100">
                                <h6 className="fw-bold mb-2">Delivery Address</h6>
                                {order.addresses ? (
                                    <div className="small text-muted">
                                        <div className="fw-semibold text-dark">
                                            {order.addresses.full_name}
                                        </div>
                                        <div>{order.addresses.phone}</div>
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
                                        <div>{order.addresses.country}</div>
                                    </div>
                                ) : (
                                    <div className="small text-muted">No address recorded.</div>
                                )}
                            </div>
                        </Col>

                        <Col md={6}>
                            <div className="p-3 border rounded h-100">
                                <h6 className="fw-bold mb-2">Payment & Totals</h6>
                                <div className="d-flex justify-content-between small mb-1">
                                    <span>Payment Method</span>
                                    <span className="text-uppercase">{order.payment_method}</span>
                                </div>
                                <div className="d-flex justify-content-between small mb-2">
                                    <span>Payment Status</span>
                                    <Badge
                                        bg={
                                            order.payment_status === "paid"
                                                ? "success"
                                                : order.payment_status === "failed"
                                                ? "danger"
                                                : "warning"
                                        }
                                    >
                                        {order.payment_status}
                                    </Badge>
                                </div>
                                {order.razorpay_order_id && (
                                    <div className="d-flex justify-content-between small mb-1 text-muted">
                                        <span>Razorpay Order ID</span>
                                        <span>{order.razorpay_order_id}</span>
                                    </div>
                                )}
                                {order.razorpay_payment_id && (
                                    <div className="d-flex justify-content-between small mb-2 text-muted">
                                        <span>Razorpay Payment ID</span>
                                        <span>{order.razorpay_payment_id}</span>
                                    </div>
                                )}
                                <hr className="my-2" />
                                <div className="d-flex justify-content-between small mb-1">
                                    <span>Subtotal</span>
                                    <span>₹{order.subtotal}</span>
                                </div>
                                {order.coupon_code && (
                                    <div className="d-flex justify-content-between small mb-1 text-success fw-semibold">
                                        <span>Discount ({order.coupon_code})</span>
                                        <span>−₹{Number(order.discount_amount || 0)}</span>
                                    </div>
                                )}
                                <div className="d-flex justify-content-between small mb-2">
                                    <span>Shipping</span>
                                    <span>
                                        {order.shipping_charge === 0 ? "Free" : `₹${order.shipping_charge}`}
                                    </span>
                                </div>
                                <div className="d-flex justify-content-between fw-bold">
                                    <span>Total</span>
                                    <span>₹{order.total_amount}</span>
                                </div>
                            </div>
                        </Col>
                    </Row>
                </>
            )}
        </AccountLayout>
    );
}
