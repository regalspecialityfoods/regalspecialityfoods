import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Table, Badge, Spinner, Alert } from "react-bootstrap";
import AccountLayout from "@/components/account/AccountLayout";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";

export default function MyOrdersPage() {
    const { user } = useAuth();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user) return;
        const fetchOrders = async () => {
            setLoading(true);
            const { data } = await supabase
                .from("orders")
                .select("*")
                .eq("user_id", user.id)
                .order("created_at", { ascending: false });
            setOrders(data || []);
            setLoading(false);
        };
        fetchOrders();
    }, [user]);

    const hasUnpaid = orders.some(
        (o) => o.payment_status === "pending" || o.payment_status === "failed"
    );

    return (
        <AccountLayout>
            <h3 className="fw-bold mb-3">My Orders</h3>

            {hasUnpaid && (
                <Alert variant="warning" className="small">
                    You have orders with pending or failed payments. Click <strong>Retry Payment</strong> to
                    complete your purchase.
                </Alert>
            )}

            {loading ? (
                <div className="text-center py-5">
                    <Spinner animation="border" />
                </div>
            ) : orders.length === 0 ? (
                <div className="text-center py-5 text-muted">
                    No orders found. <Link href="/shop">Start shopping</Link>
                </div>
            ) : (
                <Table responsive hover className="align-middle mb-0">
                    <thead className="table-light">
                        <tr>
                            <th>Order #</th>
                            <th>Date</th>
                            <th>Total</th>
                            <th>Payment</th>
                            <th>Order Status</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {orders.map((order) => (
                            <tr key={order.id}>
                                <td className="fw-semibold">{order.order_number}</td>
                                <td className="small text-muted">
                                    {new Date(order.created_at).toLocaleDateString()}
                                </td>
                                <td className="fw-semibold">₹{order.total_amount}</td>
                                <td>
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
                                </td>
                                <td>
                                    <Badge bg="secondary">{order.order_status}</Badge>
                                </td>
                                <td>
                                    <div className="d-flex gap-2 flex-wrap">
                                        <Link
                                            href={`/account/orders/${order.id}`}
                                            className="btn btn-sm btn-outline-dark"
                                        >
                                            View Details
                                        </Link>
                                        {(order.payment_status === "pending" ||
                                            order.payment_status === "failed") && (
                                            <Link
                                                href={`/payment/${order.id}`}
                                                className="btn btn-sm btn-warning fw-semibold"
                                            >
                                                Retry Payment
                                            </Link>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </Table>
            )}
        </AccountLayout>
    );
}
