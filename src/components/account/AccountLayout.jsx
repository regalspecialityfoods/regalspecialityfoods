import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { Container, Row, Col, Spinner } from "react-bootstrap";
import { Grid, BagCheck, GeoAlt, Person, BoxArrowRight } from "react-bootstrap-icons";
import { useAuth } from "@/context/AuthContext";
import styles from "./AccountLayout.module.scss";

const NAV_ITEMS = [
    { label: "Overview", href: "/account", icon: <Grid size={18} /> },
    { label: "My Orders", href: "/account/orders", icon: <BagCheck size={18} /> },
    { label: "My Addresses", href: "/account/addresses", icon: <GeoAlt size={18} /> },
    { label: "My Profile", href: "/account/profile", icon: <Person size={18} /> },
];

export default function AccountLayout({ children }) {
    const router = useRouter();
    const { user, profile, loading, signOut } = useAuth();

    useEffect(() => {
        if (!loading && !user) {
            router.replace(`/login?redirect=${encodeURIComponent(router.asPath)}`);
        }
    }, [loading, user, router]);

    const handleLogout = async () => {
        await signOut();
        router.push("/");
    };

    if (loading || !user) {
        return (
            <div className={styles.accountWrapper}>
                <Container className="text-center py-5">
                    <Spinner animation="border" />
                </Container>
            </div>
        );
    }

    const isActive = (href) => {
        if (href === "/account") return router.pathname === "/account";
        return router.pathname.startsWith(href);
    };

    return (
        <div className={styles.accountWrapper}>
            <Container>
                <Row className="g-4">
                    <Col lg={3}>
                        <aside className={styles.sidebar}>
                            <div className={styles.userSummary}>
                                <div className="fw-bold text-dark">
                                    {profile?.name || "Customer"}
                                </div>
                                <div className="small text-muted text-truncate">{user.email}</div>
                            </div>

                            <nav className={styles.navList}>
                                {NAV_ITEMS.map((item) => (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        className={`${styles.navItem} ${
                                            isActive(item.href) ? styles.active : ""
                                        }`}
                                    >
                                        {item.icon}
                                        <span>{item.label}</span>
                                    </Link>
                                ))}

                                <button
                                    type="button"
                                    onClick={handleLogout}
                                    className={`${styles.navItem} ${styles.logoutBtn}`}
                                >
                                    <BoxArrowRight size={18} />
                                    <span>Logout</span>
                                </button>
                            </nav>
                        </aside>
                    </Col>

                    <Col lg={9}>
                        <div className={styles.contentCard}>{children}</div>
                    </Col>
                </Row>
            </Container>
        </div>
    );
}
