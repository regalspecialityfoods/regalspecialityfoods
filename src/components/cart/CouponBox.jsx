import React, { useState } from "react";
import { Tag, X } from "react-bootstrap-icons";
import { useCart } from "@/context/CartContext";
import styles from "./CouponBox.module.scss";

const CouponBox = ({ compact = false }) => {
    const {
        appliedCoupon,
        discountAmount,
        couponLoading,
        couponError,
        applyCoupon,
        removeCoupon,
    } = useCart();

    const [codeInput, setCodeInput] = useState("");

    const handleApply = async (e) => {
        e.preventDefault();
        const res = await applyCoupon(codeInput);
        if (res.success) {
            setCodeInput("");
        }
    };

    return (
        <div className={styles.couponBox}>
            {appliedCoupon ? (
                <div className={styles.appliedBanner}>
                    <div className={styles.appliedInfo}>
                        <Tag size={16} />
                        <div>
                            <div>
                                Coupon <strong>{appliedCoupon.code}</strong> applied
                            </div>
                            <div className={styles.appliedSub}>
                                You save ₹{discountAmount}
                                {appliedCoupon.description ? ` • ${appliedCoupon.description}` : ""}
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        className={styles.removeBtn}
                        onClick={removeCoupon}
                        aria-label="Remove coupon"
                    >
                        <X size={16} className="me-1" />
                        Remove
                    </button>
                </div>
            ) : (
                <form onSubmit={handleApply} className={styles.inputGroup}>
                    <input
                        type="text"
                        placeholder={compact ? "Coupon code" : "Enter coupon code"}
                        value={codeInput}
                        onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                        disabled={couponLoading}
                        aria-label="Coupon code"
                    />
                    <button
                        type="submit"
                        className={styles.applyBtn}
                        disabled={couponLoading || !codeInput.trim()}
                    >
                        {couponLoading ? "Applying..." : "Apply"}
                    </button>
                </form>
            )}

            {couponError && <div className={styles.errorMsg}>{couponError}</div>}
        </div>
    );
};

export default CouponBox;
