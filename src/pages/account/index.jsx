import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Row, Col, Card, Table, Badge, Spinner } from "react-bootstrap";
import AccountLayout from "@/components/account/AccountLayout";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import CustomButton from "@/components/ui/CustomButton/CustomButton";

export default function AccountOverviewPage() {
    const { user, profile } = useAuth();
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

    const totalOrders = orders.length;
    const pendingPayments = orders.filter(
        (o) => o.payment_status === "pending" || o.payment_status === "failed"
    ).length;
    const completedOrders = orders.filter((o) => o.order_status === "Delivered").length;
    const recentOrders = orders.slice(0, 5);

    return (
        <AccountLayout>
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                <div>
                    <h2 className="fw-bold mb-1">
                        Welcome back, {profile?.name || user?.email?.split("@")[0]}!
                    </h2>
                    <p className="text-muted mb-0">
                        Manage your orders, delivery addresses, and account details.
                    </p>
                </div>
                <div className="d-flex gap-2">
                    <Link href="/shop">
                        <CustomButton variant={1}>Browse Products</CustomButton>
                    </Link>
                </div>
            </div>

            <Row className="g-3 mb-4">
                <Col sm={4}>
                    <Card className="border bg-light p-3">
                        <div className="small text-muted">Total Orders</div>
                        <div className="fs-3 fw-bold">{totalOrders}</div>
                    </Card>
                </Col>
                <Col sm={4}>
                    <Card className="border bg-light p-3">
                        <div className="small text-muted">Pending Payments</div>
                        <div className="fs-3 fw-bold text-warning">{pendingPayments}</div>
                    </Card>
                </Col>
                <Col sm={4}>
                    <Card className="border bg-light p-3">
                        <div className="small text-muted">Completed Orders</div>
                        <div className="fs-3 fw-bold text-success">{completedOrders}</div>
                    </Card>
                </Col>
            </Row>

            <div className="d-flex justify-content-between align-items-center mb-3">
                <h4 className="fw-bold mb-0">Recent Orders</h4>
                <Link href="/account/orders" className="small fw-semibold text-decoration-none">
                    View All Orders →
                </Link>
            </div>

            {loading ? (
                <div className="text-center py-4">
                    <Spinner animation="border" />
                </div>
            ) : recentOrders.length === 0 ? (
                <div className="text-center py-4 text-muted">
                    You haven&apos;t placed any orders yet.
                </div>
            ) : (
                <Table responsive hover className="align-middle mb-0">
                    <thead className="table-light">
                        <tr>
                            <th>Order #</th>
                            <th>Date</th>
                            <th>Amount</th>
                            <th>Payment</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {recentOrders.map((order) => (
                            <tr key={order.id}>
                                <td className="fw-semibold">
                                    <Link href={`/account/orders/${order.id}`} className="text-dark">
                                        {order.order_number}
                                    </Link>
                                </td>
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
                            </tr>
                        ))}
                    </tbody>
                </Table>
            )}
        </AccountLayout>
    );
}
