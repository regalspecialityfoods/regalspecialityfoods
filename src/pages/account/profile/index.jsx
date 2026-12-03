import React, { useState, useEffect } from "react";
import { Form, Button, Alert } from "react-bootstrap";
import { toast } from "react-toastify";
import AccountLayout from "@/components/account/AccountLayout";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";

export default function MyProfilePage() {
    const { user, profile } = useAuth();
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    useEffect(() => {
        if (profile) {
            setName(profile.name || "");
            setEmail(profile.email || user?.email || "");
            setPhone(profile.phone || "");
        } else if (user) {
            setEmail(user.email || "");
        }
    }, [profile, user]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setSuccess("");
        setSaving(true);

        try {
            const emailChanged = email.trim() !== user.email;
            if (emailChanged) {
                const { error: authError } = await supabase.auth.updateUser({
                    email: email.trim(),
                });
                if (authError) throw authError;
            }

            const { error: profileError } = await supabase
                .from("users")
                .update({
                    name: name.trim(),
                    phone: phone.trim(),
                    email: email.trim(),
                    updated_at: new Date().toISOString(),
                })
                .eq("id", user.id);

            if (profileError) throw profileError;

            const msg = emailChanged
                ? "Profile updated. Please check your new email to confirm the address change."
                : "Profile updated successfully.";
            setSuccess(msg);
            toast.success("Profile updated");
        } catch (err) {
            setError(err.message || "Failed to update profile");
        } finally {
            setSaving(false);
        }
    };

    return (
        <AccountLayout>
            <h3 className="fw-bold mb-4">My Profile</h3>

            {error && <Alert variant="danger">{error}</Alert>}
            {success && <Alert variant="success">{success}</Alert>}

            <Form onSubmit={handleSubmit} style={{ maxWidth: "480px" }}>
                <Form.Group className="mb-3">
                    <Form.Label>Full Name</Form.Label>
                    <Form.Control
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                    />
                </Form.Group>

                <Form.Group className="mb-3">
                    <Form.Label>Email Address</Form.Label>
                    <Form.Control
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                    />
                </Form.Group>

                <Form.Group className="mb-4">
                    <Form.Label>Phone Number</Form.Label>
                    <Form.Control
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        required
                    />
                </Form.Group>

                <Button variant="dark" type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save Changes"}
                </Button>
            </Form>
        </AccountLayout>
    );
}
