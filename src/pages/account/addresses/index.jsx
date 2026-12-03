import React, { useEffect, useState, useCallback } from "react";
import { Row, Col, Card, Button, Modal, Form, Badge, Spinner } from "react-bootstrap";
import { toast } from "react-toastify";
import AccountLayout from "@/components/account/AccountLayout";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";

const EMPTY_FORM = {
    full_name: "",
    phone: "",
    address_line1: "",
    address_line2: "",
    city: "",
    state: "",
    postal_code: "",
    country: "India",
    is_default: false,
};

export default function MyAddressesPage() {
    const { user } = useAuth();
    const [addresses, setAddresses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [formData, setFormData] = useState(EMPTY_FORM);
    const [saving, setSaving] = useState(false);

    const fetchAddresses = useCallback(async () => {
        if (!user) return;
        setLoading(true);
        const { data } = await supabase
            .from("addresses")
            .select("*")
            .eq("user_id", user.id)
            .order("is_default", { ascending: false })
            .order("created_at", { ascending: false });
        setAddresses(data || []);
        setLoading(false);
    }, [user]);

    useEffect(() => {
        fetchAddresses();
    }, [fetchAddresses]);

    const openAddModal = () => {
        setEditingId(null);
        setFormData({ ...EMPTY_FORM, is_default: addresses.length === 0 });
        setShowModal(true);
    };

    const openEditModal = (addr) => {
        setEditingId(addr.id);
        setFormData({
            full_name: addr.full_name,
            phone: addr.phone,
            address_line1: addr.address_line1,
            address_line2: addr.address_line2 || "",
            city: addr.city,
            state: addr.state,
            postal_code: addr.postal_code,
            country: addr.country || "India",
            is_default: addr.is_default,
        });
        setShowModal(true);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            if (formData.is_default) {
                await supabase
                    .from("addresses")
                    .update({ is_default: false })
                    .eq("user_id", user.id);
            }

            if (editingId) {
                const { error } = await supabase
                    .from("addresses")
                    .update({ ...formData, updated_at: new Date().toISOString() })
                    .eq("id", editingId)
                    .eq("user_id", user.id);
                if (error) throw error;
                toast.success("Address updated");
            } else {
                const { error } = await supabase
                    .from("addresses")
                    .insert({ ...formData, user_id: user.id });
                if (error) throw error;
                toast.success("Address added");
            }

            setShowModal(false);
            fetchAddresses();
        } catch (err) {
            toast.error(err.message || "Failed to save address");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id) => {
        const { error } = await supabase
            .from("addresses")
            .delete()
            .eq("id", id)
            .eq("user_id", user.id);
        if (error) {
            toast.error("Cannot delete an address linked to an existing order");
            return;
        }
        toast.success("Address deleted");
        fetchAddresses();
    };

    const handleSetDefault = async (id) => {
        await supabase.from("addresses").update({ is_default: false }).eq("user_id", user.id);
        await supabase
            .from("addresses")
            .update({ is_default: true })
            .eq("id", id)
            .eq("user_id", user.id);
        toast.success("Default address updated");
        fetchAddresses();
    };

    return (
        <AccountLayout>
            <div className="d-flex justify-content-between align-items-center mb-4">
                <h3 className="fw-bold mb-0">My Addresses</h3>
                <Button variant="dark" onClick={openAddModal}>
                    + Add New Address
                </Button>
            </div>

            {loading ? (
                <div className="text-center py-5">
                    <Spinner animation="border" />
                </div>
            ) : addresses.length === 0 ? (
                <div className="text-center py-5 text-muted">No saved addresses yet.</div>
            ) : (
                <Row className="g-3">
                    {addresses.map((addr) => (
                        <Col md={6} key={addr.id}>
                            <Card className="p-3 h-100 border">
                                <div className="d-flex justify-content-between align-items-start mb-2">
                                    <div className="fw-bold">{addr.full_name}</div>
                                    {addr.is_default && <Badge bg="dark">Default</Badge>}
                                </div>
                                <div className="small text-muted mb-3">
                                    <div>{addr.phone}</div>
                                    <div>
                                        {addr.address_line1}
                                        {addr.address_line2 ? `, ${addr.address_line2}` : ""}
                                    </div>
                                    <div>
                                        {addr.city}, {addr.state} - {addr.postal_code}
                                    </div>
                                    <div>{addr.country}</div>
                                </div>
                                <div className="mt-auto d-flex gap-2 flex-wrap">
                                    <Button
                                        size="sm"
                                        variant="outline-dark"
                                        onClick={() => openEditModal(addr)}
                                    >
                                        Edit
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outline-danger"
                                        onClick={() => handleDelete(addr.id)}
                                    >
                                        Delete
                                    </Button>
                                    {!addr.is_default && (
                                        <Button
                                            size="sm"
                                            variant="link"
                                            className="p-0 ms-auto"
                                            onClick={() => handleSetDefault(addr.id)}
                                        >
                                            Set as Default
                                        </Button>
                                    )}
                                </div>
                            </Card>
                        </Col>
                    ))}
                </Row>
            )}

            <Modal show={showModal} onHide={() => setShowModal(false)} centered>
                <Modal.Header closeButton>
                    <Modal.Title>{editingId ? "Edit Address" : "Add New Address"}</Modal.Title>
                </Modal.Header>
                <Form onSubmit={handleSave}>
                    <Modal.Body>
                        <Row>
                            <Col md={6} className="mb-3">
                                <Form.Label>Full Name</Form.Label>
                                <Form.Control
                                    value={formData.full_name}
                                    onChange={(e) =>
                                        setFormData({ ...formData, full_name: e.target.value })
                                    }
                                    required
                                />
                            </Col>
                            <Col md={6} className="mb-3">
                                <Form.Label>Phone</Form.Label>
                                <Form.Control
                                    value={formData.phone}
                                    onChange={(e) =>
                                        setFormData({ ...formData, phone: e.target.value })
                                    }
                                    required
                                />
                            </Col>
                        </Row>
                        <Form.Group className="mb-3">
                            <Form.Label>Address Line 1</Form.Label>
                            <Form.Control
                                value={formData.address_line1}
                                onChange={(e) =>
                                    setFormData({ ...formData, address_line1: e.target.value })
                                }
                                required
                            />
                        </Form.Group>
                        <Form.Group className="mb-3">
                            <Form.Label>Address Line 2 (Optional)</Form.Label>
                            <Form.Control
                                value={formData.address_line2}
                                onChange={(e) =>
                                    setFormData({ ...formData, address_line2: e.target.value })
                                }
                            />
                        </Form.Group>
                        <Row>
                            <Col md={4} className="mb-3">
                                <Form.Label>City</Form.Label>
                                <Form.Control
                                    value={formData.city}
                                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                                    required
                                />
                            </Col>
                            <Col md={4} className="mb-3">
                                <Form.Label>State</Form.Label>
                                <Form.Control
                                    value={formData.state}
                                    onChange={(e) =>
                                        setFormData({ ...formData, state: e.target.value })
                                    }
                                    required
                                />
                            </Col>
                            <Col md={4} className="mb-3">
                                <Form.Label>Postal Code</Form.Label>
                                <Form.Control
                                    value={formData.postal_code}
                                    onChange={(e) =>
                                        setFormData({ ...formData, postal_code: e.target.value })
                                    }
                                    required
                                />
                            </Col>
                        </Row>
                        <Form.Check
                            type="checkbox"
                            label="Set as default address"
                            checked={formData.is_default}
                            onChange={(e) =>
                                setFormData({ ...formData, is_default: e.target.checked })
                            }
                        />
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" onClick={() => setShowModal(false)}>
                            Cancel
                        </Button>
                        <Button variant="dark" type="submit" disabled={saving}>
                            {saving ? "Saving..." : "Save Address"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AccountLayout>
    );
}
