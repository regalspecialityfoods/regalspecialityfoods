import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const ALLOWED_ENQUIRY_TYPES = [
    "Partnership",
    "Distribution",
    "Career/Internship",
    "Institutional/B2B",
    "Support/Other",
];

export default async function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({ error: "Method not allowed" });
    }

    try {
        const body = req.body || {};
        const name = String(body.name || "").trim();
        const email = String(body.email || "").trim();
        const enquiryType = String(body.enquiryType || body.enquiry_type || "").trim();
        const message = String(body.message || "").trim();

        if (!name) {
            return res.status(400).json({ error: "Full Name is required" });
        }
        if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
            return res.status(400).json({ error: "Please enter a valid Email Address" });
        }
        if (!ALLOWED_ENQUIRY_TYPES.includes(enquiryType)) {
            return res.status(400).json({ error: "Please select a valid Type of Enquiry" });
        }
        if (!message) {
            return res.status(400).json({ error: "Message is required" });
        }

        const supabase = createClient(supabaseUrl, supabaseAnonKey);
        const { data, error } = await supabase.rpc("submit_contact_enquiry", {
            p_name: name,
            p_email: email,
            p_enquiry_type: enquiryType,
            p_message: message,
        });

        if (error) {
            return res.status(400).json({ error: error.message || "Failed to submit enquiry" });
        }

        return res.status(201).json({
            success: true,
            enquiry: data,
            message: "Thank you for reaching out! We will get back to you soon.",
        });
    } catch (err) {
        console.error("POST /api/contact error:", err);
        return res.status(500).json({ error: "Failed to submit enquiry. Please try again." });
    }
}
