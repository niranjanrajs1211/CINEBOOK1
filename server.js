const express = require("express");
const path = require("path");
const crypto = require("crypto");
const Razorpay = require("razorpay");

require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;

function hasRazorpayTestCredentials() {
    return Boolean(
        process.env.RAZORPAY_KEY_ID &&
        process.env.RAZORPAY_KEY_ID.startsWith("rzp_test_") &&
        process.env.RAZORPAY_KEY_SECRET
    );
}

function razorpayTestConfigurationError() {
    return "Razorpay test credentials are required. Set an rzp_test_ key ID and its test secret in .env.";
}

app.use(express.json({ limit: "10kb" }));
app.use(express.static(path.join(__dirname, "CINEBOOK")));
app.use(express.static(__dirname));

app.get("/api/config", (req, res) => {
    if (!hasRazorpayTestCredentials()) {
        return res.status(500).json({ error: razorpayTestConfigurationError() });
    }
    res.json({ key_id: process.env.RAZORPAY_KEY_ID });
});

app.post("/api/create-order", async (req, res) => {
    const amount = Number(req.body && req.body.amount);
    if (!Number.isSafeInteger(amount) || amount < 100) {
        return res.status(400).json({ error: "Amount must be an integer of at least 100 paise." });
    }
    if (!hasRazorpayTestCredentials()) {
        return res.status(500).json({ error: razorpayTestConfigurationError() });
    }

    try {
        const razorpay = new Razorpay({
            key_id: process.env.RAZORPAY_KEY_ID,
            key_secret: process.env.RAZORPAY_KEY_SECRET
        });
        const order = await razorpay.orders.create({
            amount,
            currency: "INR",
            receipt: `cinebook_${crypto.randomBytes(8).toString("hex")}`
        });
        res.json({
            order_id: order.id,
            amount: order.amount,
            currency: order.currency
        });
    } catch (error) {
        console.error("Razorpay order creation failed:", error.message);
        const isAuthenticationError = error.statusCode === 401 ||
            (error.error && error.error.code === "AUTHENTICATION_ERROR");
        res.status(isAuthenticationError ? 401 : 500).json({
            error: isAuthenticationError
                ? "Razorpay authentication failed."
                : "Unable to create a payment order."
        });
    }
});

app.post("/api/verify-payment", (req, res) => {
    const body = req.body || {};
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;
    if (![razorpay_order_id, razorpay_payment_id, razorpay_signature].every(
        (value) => typeof value === "string" && value.length > 0
    )) {
        return res.status(400).json({ error: "Payment verification fields are required." });
    }
    if (!hasRazorpayTestCredentials()) {
        return res.status(500).json({ error: razorpayTestConfigurationError() });
    }

    const expectedSignature = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest("hex");
    const expected = Buffer.from(expectedSignature, "hex");
    const received = /^[a-f0-9]{64}$/i.test(razorpay_signature)
        ? Buffer.from(razorpay_signature, "hex")
        : Buffer.alloc(0);
    if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) {
        return res.status(400).json({ error: "Payment signature verification failed." });
    }

    res.json({ verified: true });
});

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "CINEBOOK", "index.html"));
});

app.listen(PORT, () => {
    console.log(`CineBook running on port ${PORT}`);
});