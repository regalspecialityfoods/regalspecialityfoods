import React, { useState, useEffect } from "react";
import { Container, Form, Alert, Card } from "react-bootstrap";
import { useRouter } from "next/router";
import { toast } from "react-toastify";
import { useAuth } from "@/context/AuthContext";
import CustomButton from "@/components/ui/CustomButton/CustomButton";

export default function LoginPage() {
    const router = useRouter();
    const { user, signIn, signUp } = useAuth();
    const redirectPath = typeof router.query.redirect === "string" ? router.query.redirect : "/account";

    const [mode, setMode] = useState("login"); // 'login' | 'signup'
    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (user) {
            router.replace(redirectPath);
        }
    }, [user, redirectPath, router]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);
        try {
            if (mode === "login") {
                await signIn(email, password);
            } else {
                await signUp({ name, email, phone, password });
            }
            toast.success(mode === "login" ? "Signed in successfully" : "Account created successfully");
            router.replace(redirectPath);
        } catch (err) {
            setError(err.message || "Authentication failed");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div
            style={{
                padding: "40px 16px",
                backgroundColor: "#faf9f6",
                minHeight: "calc(100vh - 80px)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
            }}
        >
            <Container style={{ maxWidth: "480px" }}>
                <Card className="border-0 shadow-sm p-4" style={{ borderRadius: "12px" }}>
                    <h2 className="fw-bold mb-2">
                        {mode === "login" ? "Sign In" : "Create Account"}
                    </h2>
                    <p className="text-muted small mb-2">
                        {mode === "login"
                            ? "Access your Regal Specialty Foods account."
                            : "Create an account to manage your orders and addresses."}
                    </p>

                    <div className="mb-3">
                        <button
                            type="button"
                            className="btn btn-link p-0 small"
                            onClick={() => {
                                setError("");
                                setMode(mode === "login" ? "signup" : "login");
                            }}
                        >
                            {mode === "login"
                                ? "New customer? Create an account"
                                : "Already have an account? Sign in"}
                        </button>
                    </div>

                    {error && (
                        <Alert variant="danger" className="small">
                            <div>{error}</div>
                            {mode === "login" && (
                                <button
                                    type="button"
                                    className="btn btn-link p-0 small fw-semibold text-danger text-decoration-underline mt-1"
                                    onClick={() => {
                                        setError("");
                                        setMode("signup");
                                    }}
                                >
                                    New customer? Create new account
                                </button>
                            )}
                        </Alert>
                    )}

                    <Form onSubmit={handleSubmit}>
                        {mode === "signup" && (
                            <>
                                <Form.Group className="mb-3">
                                    <Form.Label>Full Name</Form.Label>
                                    <Form.Control
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        required
                                    />
                                </Form.Group>
                                <Form.Group className="mb-3">
                                    <Form.Label>Phone Number</Form.Label>
                                    <Form.Control
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        required
                                    />
                                </Form.Group>
                            </>
                        )}

                        <Form.Group className="mb-3">
                            <Form.Label>Email</Form.Label>
                            <Form.Control
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                            />
                        </Form.Group>

                        <Form.Group className="mb-4">
                            <Form.Label>Password</Form.Label>
                            <Form.Control
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                minLength={6}
                                required
                            />
                        </Form.Group>

                        <CustomButton type="submit" variant={1} fullWidth disabled={loading}>
                            {loading ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
                        </CustomButton>
                    </Form>
                </Card>
            </Container>
        </div>
    );
}
