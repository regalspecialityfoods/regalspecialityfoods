/**
 * Modular Payment Service
 * Designed so the mock gateway can be swapped with Razorpay (or another provider)
 * without changing the checkout UI or order creation flow.
 */

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Process a payment using the configured gateway.
 * @param {Object} params
 * @param {number} params.amount - Total amount in INR
 * @param {Object} params.customer - { name, email, phone }
 * @param {string} [params.gateway='mock'] - 'mock' | 'razorpay'
 * @param {string} [params.simulateOutcome='success'] - For mock: 'success' | 'failure'
 * @returns {Promise<{success: boolean, paymentReference?: string, method: string, error?: string}>}
 */
export async function processPayment({
    amount,
    customer,
    gateway = "mock",
    simulateOutcome = "success",
}) {
    if (gateway === "mock") {
        await delay(1500);

        if (simulateOutcome === "failure") {
            return {
                success: false,
                method: "mock",
                error: "Payment was declined by the mock gateway. Please try again.",
            };
        }

        const mockRef = `MOCK_PAY_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
        return {
            success: true,
            paymentReference: mockRef,
            method: "mock",
        };
    }

    // Future Razorpay integration hook:
    // if (gateway === "razorpay") { ... }

    throw new Error(`Unsupported payment gateway: ${gateway}`);
}
